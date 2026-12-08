import "server-only";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { solvedacLinks, solvedacOutbox, users } from "@/db/schema";
import { candidateAccountId, fallbackAccountId } from "@/lib/solvedac/account-id";
import { SolvedacError, solvedacClient } from "@/lib/solvedac/client";
import { enqueueOutbox } from "./solvedac-outbox";

const UNIQUE_VIOLATION = "23505";

function isUniqueViolation(err: unknown): boolean {
	let cur: unknown = err;
	// drizzle may wrap the driver error in `cause`
	for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
		if ((cur as { code?: unknown }).code === UNIQUE_VIOLATION) return true;
		cur = (cur as { cause?: unknown }).cause;
	}
	return false;
}

async function readAccountId(userId: number): Promise<string | null> {
	const [row] = await db
		.select({ accountId: users.solvedacAccountId })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1);
	return row?.accountId ?? null;
}

/** 다른 사용자가 쓰고 있거나, 삭제된 사용자의 계정으로 solved.ac 삭제를 기다리는 accountId인지. */
async function isAccountIdTaken(accountId: string, userId: number): Promise<boolean> {
	const [byUser] = await db
		.select({ id: users.id })
		.from(users)
		.where(and(sql`lower(${users.solvedacAccountId}) = lower(${accountId})`, ne(users.id, userId)))
		.limit(1);
	if (byUser) return true;
	const [pendingRemoval] = await db
		.select({ id: solvedacOutbox.id })
		.from(solvedacOutbox)
		.where(
			and(
				eq(solvedacOutbox.kind, "account_remove"),
				sql`lower(${solvedacOutbox.payload} #>> '{}') = lower(${accountId})`
			)
		)
		.limit(1);
	return Boolean(pendingRemoval);
}

async function trySetAccountId(userId: number, accountId: string): Promise<void> {
	await db
		.update(users)
		.set({ solvedacAccountId: accountId })
		.where(and(eq(users.id, userId), isNull(users.solvedacAccountId)));
}

export async function ensureSolvedacAccountId(userId: number): Promise<string | null> {
	const [user] = await db
		.select({
			username: users.username,
			contestId: users.contestId,
			accountId: users.solvedacAccountId,
		})
		.from(users)
		.where(eq(users.id, userId))
		.limit(1);
	if (!user || user.contestId != null) return null;
	if (user.accountId) return user.accountId;

	const fallback = fallbackAccountId(userId);
	let chosen = candidateAccountId(user.username);
	if (chosen && (await isAccountIdTaken(chosen, userId))) chosen = null;

	try {
		await trySetAccountId(userId, chosen ?? fallback);
	} catch (err) {
		if (!isUniqueViolation(err) || !chosen) throw err;
		await trySetAccountId(userId, fallback);
	}
	return readAccountId(userId);
}

export async function findUserIdByAccountId(accountId: string): Promise<number | null> {
	const [row] = await db
		.select({ id: users.id })
		.from(users)
		.where(sql`lower(${users.solvedacAccountId}) = lower(${accountId})`)
		.limit(1);
	return row?.id ?? null;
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
	const accountId = await readAccountId(userId);
	if (accountId) {
		try {
			await solvedacClient.unlinkAccount(accountId);
		} catch (err) {
			if (!(err instanceof SolvedacError && err.code === "ACCOUNT_NOT_FOUND")) throw err;
		}
	}
	await deleteSolvedacLink(userId);
}
