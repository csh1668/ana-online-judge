import "server-only";
import { and, asc, eq, inArray, like, sql } from "drizzle-orm";
import { db } from "@/db";
import { type SolvedacOutboxKind, solvedacOutbox } from "@/db/schema";

export type OutboxKind = SolvedacOutboxKind;

const ALL_KINDS: OutboxKind[] = ["problem_upsert", "problem_remove", "standing", "account_remove"];

export async function enqueueOutbox(
	kind: OutboxKind,
	dedupKey: string,
	payload: unknown
): Promise<void> {
	await db
		.insert(solvedacOutbox)
		.values({ kind, dedupKey, payload })
		.onConflictDoUpdate({
			target: [solvedacOutbox.kind, solvedacOutbox.dedupKey],
			set: {
				payload,
				attempts: 0,
				nextAttemptAt: sql`now()`,
				lastError: null,
				failedPermanently: false,
			},
		});
}

export async function deleteOutbox(kind: OutboxKind, dedupKeyLike: string): Promise<void> {
	await db
		.delete(solvedacOutbox)
		.where(and(eq(solvedacOutbox.kind, kind), like(solvedacOutbox.dedupKey, dedupKeyLike)));
}

export async function getOutboxStats(): Promise<{
	pending: number;
	failed: number;
	byKind: Record<OutboxKind, number>;
}> {
	const rows = await db
		.select({
			kind: solvedacOutbox.kind,
			failed: solvedacOutbox.failedPermanently,
			count: sql<number>`count(*)::int`,
		})
		.from(solvedacOutbox)
		.groupBy(solvedacOutbox.kind, solvedacOutbox.failedPermanently);
	const byKind = Object.fromEntries(ALL_KINDS.map((k) => [k, 0])) as Record<OutboxKind, number>;
	let pending = 0;
	let failed = 0;
	for (const r of rows) {
		if (r.failed) {
			failed += r.count;
		} else {
			pending += r.count;
			byKind[r.kind] += r.count;
		}
	}
	return { pending, failed, byKind };
}

export async function listFailedOutbox(
	limit: number
): Promise<
	{ id: number; kind: OutboxKind; dedupKey: string; lastError: string | null; attempts: number }[]
> {
	return db
		.select({
			id: solvedacOutbox.id,
			kind: solvedacOutbox.kind,
			dedupKey: solvedacOutbox.dedupKey,
			lastError: solvedacOutbox.lastError,
			attempts: solvedacOutbox.attempts,
		})
		.from(solvedacOutbox)
		.where(eq(solvedacOutbox.failedPermanently, true))
		.orderBy(asc(solvedacOutbox.id))
		.limit(limit);
}

export async function retryFailedOutbox(ids: number[]): Promise<void> {
	if (ids.length === 0) return;
	await db
		.update(solvedacOutbox)
		.set({ failedPermanently: false, attempts: 0, nextAttemptAt: sql`now()`, lastError: null })
		.where(and(inArray(solvedacOutbox.id, ids), eq(solvedacOutbox.failedPermanently, true)));
}
