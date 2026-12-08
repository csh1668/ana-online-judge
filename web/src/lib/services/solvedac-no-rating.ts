import "server-only";
import { and, asc, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { solvedacProblems } from "@/db/schema";
import { acquireRedisLock, releaseRedisLock } from "@/lib/redis-lock";
import { SolvedacError, solvedacClient } from "@/lib/solvedac/client";
import { backoffMs } from "@/lib/solvedac/response";

/**
 * solved.ac가 레이팅을 주지 않는 문제(givesNoRating)인지 연동 문제마다 받아 둔다.
 * 파트너 피드에는 이 값이 없어 공개 문제 상세 API를 문제마다 한 번씩 부른다.
 * 앱의 요청 한도(초당 2회 충전)를 다른 전송과 나눠 쓰므로 틱마다 몇 개씩만 읽는다.
 */

const LOCK_KEY = "solvedac:no_rating";
const LOCK_TTL_SEC = 60;
const BATCH_SIZE = 2;
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

let running = false;
let failures = 0;
let retryAt = 0;

/** 아직 읽지 않았거나 하루가 지난 active 연동 문제를 몇 개씩 갱신한다. */
export async function maybeRefreshNoRating(): Promise<void> {
	if (running || Date.now() < retryAt) return;
	running = true;
	const lock = await acquireRedisLock(LOCK_KEY, LOCK_TTL_SEC).catch(() => null);
	try {
		if (!lock) return;
		await refreshBatch();
		failures = 0;
	} catch (e) {
		failures++;
		const retryAfterMs =
			e instanceof SolvedacError && e.retryAfterSec !== null ? e.retryAfterSec * 1000 : 0;
		retryAt = Date.now() + Math.max(retryAfterMs, backoffMs(failures - 1));
		throw e;
	} finally {
		if (lock) await releaseRedisLock(lock).catch(() => {});
		running = false;
	}
}

async function refreshBatch(): Promise<void> {
	const staleBefore = new Date(Date.now() - STALE_AFTER_MS);
	const rows = await db
		.select({
			problemId: solvedacProblems.problemId,
			solvedacProblemId: solvedacProblems.solvedacProblemId,
		})
		.from(solvedacProblems)
		.where(
			and(
				eq(solvedacProblems.state, "active"),
				isNotNull(solvedacProblems.solvedacProblemId),
				or(
					isNull(solvedacProblems.noRatingCheckedAt),
					lt(solvedacProblems.noRatingCheckedAt, staleBefore)
				)
			)
		)
		.orderBy(
			sql`${solvedacProblems.noRatingCheckedAt} ASC NULLS FIRST`,
			asc(solvedacProblems.problemId)
		)
		.limit(BATCH_SIZE);

	for (const row of rows) {
		if (row.solvedacProblemId === null) continue;
		let givesNoRating: boolean | null;
		try {
			givesNoRating = await solvedacClient.getProblemNoRating(row.solvedacProblemId);
		} catch (e) {
			// 한도·일시 오류는 물러섰다가 다시 시도한다. 그 밖의 거절은 값을 두고 하루 뒤에 다시 본다.
			if (e instanceof SolvedacError && (e.kind === "rate_limited" || e.kind === "transient")) {
				throw e;
			}
			console.warn("[solvedac] no-rating lookup refused for problem", row.problemId, e);
			givesNoRating = null;
		}
		await db
			.update(solvedacProblems)
			.set(
				givesNoRating === null
					? { noRatingCheckedAt: new Date() }
					: { givesNoRating, noRatingCheckedAt: new Date() }
			)
			.where(eq(solvedacProblems.problemId, row.problemId));
	}
}
