import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { solvedacLinks, users } from "@/db/schema";
import { parseSolvedacAccountId, solvedacAccountIdFor } from "@/lib/solvedac/account-id";
import { SolvedacError, solvedacClient } from "@/lib/solvedac/client";
import { enqueueOutbox } from "./solvedac-outbox";

export async function ensureSolvedacAccountId(userId: number): Promise<string | null> {
	const [user] = await db
		.select({ contestId: users.contestId })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1);
	if (!user || user.contestId != null) return null;
	return solvedacAccountIdFor(userId);
}

export async function findUserIdByAccountId(accountId: string): Promise<number | null> {
	const userId = parseSolvedacAccountId(accountId);
	if (userId === null) return null;
	const [row] = await db
		.select({ id: users.id, contestId: users.contestId })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1);
	return row && row.contestId == null ? row.id : null;
}

export async function saveSolvedacLink(userId: number, handle: string): Promise<void> {
	await db
		.insert(solvedacLinks)
		.values({ userId, handle, tier: 0, rating: 0 })
		.onConflictDoUpdate({
			target: solvedacLinks.userId,
			set: { handle, updatedAt: new Date() },
		});
}

export async function upsertSolvedacLinkFromFeed(
	userId: number,
	link: { handle: string; tier: number; rating: number }
): Promise<void> {
	await db
		.insert(solvedacLinks)
		.values({ userId, ...link })
		.onConflictDoUpdate({
			target: solvedacLinks.userId,
			set: { handle: link.handle, tier: link.tier, rating: link.rating, updatedAt: new Date() },
		});
}

export async function deleteSolvedacLink(userId: number): Promise<void> {
	await db.delete(solvedacLinks).where(eq(solvedacLinks.userId, userId));
}

export async function enqueueAccountRemoval(accountId: string, userId: number): Promise<void> {
	await enqueueOutbox("account_remove", `account:${userId}`, accountId);
}

export async function getSolvedacLink(
	userId: number
): Promise<{ handle: string; tier: number } | null> {
	const [row] = await db
		.select({ handle: solvedacLinks.handle, tier: solvedacLinks.tier })
		.from(solvedacLinks)
		.where(eq(solvedacLinks.userId, userId))
		.limit(1);
	return row ?? null;
}

/** solved.ac 쪽 연동을 해제하고 로컬 행을 지운다. 404(ACCOUNT_NOT_FOUND)는 무시한다. */
export async function unlinkSolvedacAccount(userId: number): Promise<void> {
	const accountId = await ensureSolvedacAccountId(userId);
	if (accountId) {
		try {
			await solvedacClient.unlinkAccount(accountId);
		} catch (err) {
			if (!(err instanceof SolvedacError && err.code === "ACCOUNT_NOT_FOUND")) throw err;
		}
	}
	await deleteSolvedacLink(userId);
}
