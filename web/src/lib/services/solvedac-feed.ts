import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { problems, siteSettings, solvedacProblems } from "@/db/schema";
import { enqueue } from "@/lib/queue/rating-queue";
import { getRedisClient } from "@/lib/redis";
import { acquireRedisLock, releaseRedisLock } from "@/lib/redis-lock";
import { SolvedacError, solvedacClient } from "@/lib/solvedac/client";
import { backoffMs } from "@/lib/solvedac/response";
import type { ChangeItem } from "@/lib/solvedac/types";
import {
	deleteSolvedacLink,
	findUserIdByAccountId,
	upsertSolvedacLinkFromFeed,
} from "./solvedac-accounts";
import { applyMappedTags } from "./solvedac-tags";
import { getProblemSolvers } from "./user-rating";

export const FEED_CURSOR_KEY = "solvedac.changes_cursor";
export const FEED_REQUEST_KEY = "solvedac:feed_requested";
const FEED_LOCK_KEY = "solvedac:feed";
const FEED_LOCK_TTL_SEC = 120;
const POLL_INTERVAL_MS = 5 * 60 * 1000;
const PAGE_LIMIT = 1000;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ProblemChange = Extract<ChangeItem, { type: "problem" }>;
type AccountChange = Extract<ChangeItem, { type: "account" }>;

const RUN_BUDGET_MS = 60_000;

let lastRunAt = 0;
let feedRunning = false;
/** 연속 실패 횟수와 다음 시도 시각. 실패가 이어지면 5초 틱마다 다시 부르지 않도록 물러선다. */
let feedFailures = 0;
let feedRetryAt = 0;

function scheduleFeedRetry(e: unknown): void {
	feedFailures++;
	const retryAfterMs =
		e instanceof SolvedacError && e.retryAfterSec !== null ? e.retryAfterSec * 1000 : 0;
	const delay = Math.max(retryAfterMs, Math.min(backoffMs(feedFailures - 1), POLL_INTERVAL_MS));
	feedRetryAt = Date.now() + delay;
}

export async function requestFeedSync(): Promise<void> {
	const redis = await getRedisClient();
	await redis.set(FEED_REQUEST_KEY, "1", "EX", 3600);
}

/**
 * 연동 직후처럼 사용자가 결과를 바로 봐야 할 때 피드를 한 번 즉시 읽는다.
 * 다른 곳에서 읽는 중이면 다음 실행을 요청만 해 둔다. timeoutMs가 지나면 기다리지 않고 돌아가며,
 * 읽기는 뒤에서 마저 끝난다.
 */
export async function syncFeedNow(timeoutMs: number): Promise<void> {
	const lock = await acquireRedisLock(FEED_LOCK_KEY, FEED_LOCK_TTL_SEC);
	if (!lock) {
		await requestFeedSync();
		return;
	}
	const run = (async () => {
		try {
			const r = await runFeedSync();
			if (r.hasMore) await requestFeedSync();
		} catch (e) {
			await requestFeedSync().catch(() => {});
			throw e;
		} finally {
			await releaseRedisLock(lock).catch(() => {});
		}
	})().catch((e) => console.error("[solvedac] immediate feed sync failed:", e));
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<void>((resolve) => {
		timer = setTimeout(resolve, timeoutMs);
	});
	await Promise.race([run, timeout]);
	clearTimeout(timer);
}

export async function maybeRunFeedSync(): Promise<void> {
	if (feedRunning) return;
	feedRunning = true;
	try {
		await maybeRunFeedSyncInner();
	} finally {
		feedRunning = false;
	}
}

async function maybeRunFeedSyncInner(): Promise<void> {
	if (Date.now() < feedRetryAt) return;
	const redis = await getRedisClient();
	const requested = (await redis.exists(FEED_REQUEST_KEY)) === 1;
	if (!requested && Date.now() - lastRunAt < POLL_INTERVAL_MS) return;
	const lock = await acquireRedisLock(FEED_LOCK_KEY, FEED_LOCK_TTL_SEC);
	if (!lock) return;
	try {
		// 표시를 먼저 지워야 읽는 도중 도착한 새 요청이 사라지지 않는다.
		await redis.del(FEED_REQUEST_KEY);
		lastRunAt = Date.now();
		let r: Awaited<ReturnType<typeof runFeedSync>>;
		try {
			r = await runFeedSync();
			feedFailures = 0;
			feedRetryAt = 0;
		} catch (e) {
			scheduleFeedRetry(e);
			await requestFeedSync().catch(() => {});
			throw e;
		}
		// 시간 예산으로 끊겼으면 바로 이어서 읽도록 표시를 다시 남긴다.
		if (r.hasMore) await requestFeedSync();
	} finally {
		await releaseRedisLock(lock).catch(() => {});
	}
}

async function readCursor(): Promise<number> {
	const [row] = await db
		.select({ value: siteSettings.value })
		.from(siteSettings)
		.where(eq(siteSettings.key, FEED_CURSOR_KEY))
		.limit(1);
	const n = row ? Number(row.value) : 0;
	return Number.isFinite(n) ? n : 0;
}

export async function runFeedSync(): Promise<{
	applied: number;
	cursor: number;
	hasMore: boolean;
}> {
	const startedAt = Date.now();
	let cursor = await readCursor();
	let applied = 0;
	for (;;) {
		const page = await solvedacClient.getChanges(cursor, PAGE_LIMIT);
		await applyChangesPage(page.changes, page.cursor);
		applied += page.changes.length;
		const stuck = page.hasMore && page.cursor <= cursor;
		cursor = Math.max(cursor, page.cursor);
		if (!page.hasMore) return { applied, cursor, hasMore: false };
		if (stuck) {
			console.error("[solvedac] feed cursor did not advance; stopping at", cursor);
			return { applied, cursor, hasMore: false };
		}
		if (Date.now() - startedAt >= RUN_BUDGET_MS) return { applied, cursor, hasMore: true };
	}
}

export async function applyChangesPage(changes: ChangeItem[], nextCursor: number): Promise<void> {
	const tierChanged: number[] = [];
	const unknownTypes = new Set<string>();
	await db.transaction(async (tx) => {
		for (const item of changes) {
			if (item.type === "problem") {
				const changedId = await applyProblemChange(tx, item);
				if (changedId !== null) tierChanged.push(changedId);
			} else if (item.type === "account") {
				await applyAccountChange(item);
			} else {
				// 대회·라운드 등 아직 다루지 않는 종류는 건너뛴다.
				unknownTypes.add(String((item as { type?: unknown }).type));
			}
		}
		await tx
			.insert(siteSettings)
			.values({ key: FEED_CURSOR_KEY, value: String(nextCursor) })
			.onConflictDoUpdate({
				target: siteSettings.key,
				set: { value: String(nextCursor), updatedAt: new Date() },
				// 커서는 앞으로만 움직인다.
				setWhere: sql`${siteSettings.value} !~ '^[0-9]+$' OR ${siteSettings.value}::bigint < ${nextCursor}`,
			});
	});
	if (unknownTypes.size > 0) {
		console.warn("[solvedac] feed: skipped unknown change types", [...unknownTypes]);
	}
	for (const problemId of new Set(tierChanged)) {
		try {
			await enqueueSolverRatings(problemId);
		} catch (e) {
			console.error("[solvedac] rating enqueue failed for problem", problemId, e);
		}
	}
}

async function enqueueSolverRatings(problemId: number): Promise<void> {
	const solvers = await getProblemSolvers(problemId);
	for (const userId of solvers) enqueue({ kind: "recomputeUserRating", userId });
}

/** 티어가 바뀐 active 문제면 problemId를 돌려준다. */
async function applyProblemChange(tx: Tx, item: ProblemChange): Promise<number | null> {
	const problemId = Number(item.problem.problemId);
	const first = item.problem.solvedacProblems[0];
	if (!Number.isInteger(problemId) || item.problem.removed || !first) return null;
	const [row] = await tx
		.select({ state: solvedacProblems.state, tier: problems.tier })
		.from(solvedacProblems)
		.innerJoin(problems, eq(problems.id, solvedacProblems.problemId))
		.where(eq(solvedacProblems.problemId, problemId))
		.for("update", { of: solvedacProblems })
		.limit(1);
	if (!row) return null;
	await tx
		.update(solvedacProblems)
		.set({
			solvedacProblemId: first.problemId,
			level: first.level,
			tagKeys: first.tags,
			// 레벨·태그가 바뀐 김에 레이팅 부여 여부도 곧 다시 읽도록 표시한다.
			noRatingCheckedAt: null,
			updatedAt: new Date(),
		})
		.where(eq(solvedacProblems.problemId, problemId));
	if (row.state !== "active") return null;
	await tx
		.update(problems)
		.set({ tier: first.level, tierUpdatedAt: new Date() })
		.where(eq(problems.id, problemId));
	await applyMappedTags(tx, problemId, first.tags);
	return row.tier !== first.level ? problemId : null;
}

async function applyAccountChange(item: AccountChange): Promise<void> {
	const userId = await findUserIdByAccountId(item.account.accountId);
	if (userId === null) return;
	if (item.account.linkedUser) await upsertSolvedacLinkFromFeed(userId, item.account.linkedUser);
	else await deleteSolvedacLink(userId);
}
