import "server-only";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
	contestProblems,
	contests,
	problems,
	type SolvedacProblemState,
	solvedacProblems,
} from "@/db/schema";
import { runNow } from "@/lib/queue/rating-queue";
import { isSolvedacEnabled } from "@/lib/solvedac/config";
import { problemPayloadHash } from "@/lib/solvedac/payloads";
import { deleteOutbox, enqueueOutbox } from "./solvedac-outbox";
import { loadProblemPayload } from "./solvedac-problem-payload";
import { enqueueAllStandingsForProblem } from "./solvedac-standings";

export { loadProblemPayload };

/** 목록 쿼리용 "solved.ac 연동 문제" 식. 자격 증명이 없으면 false 리터럴이다. */
export function solvedacLinkedSelect() {
	if (!isSolvedacEnabled()) return sql<boolean>`false`;
	return sql<boolean>`EXISTS (SELECT 1 FROM ${solvedacProblems} sp WHERE sp.problem_id = ${problems.id} AND sp.state = 'active')`;
}

/** 목록 쿼리용 "solved.ac가 레이팅을 주지 않는 연동 문제" 식. 자격 증명이 없으면 false 리터럴이다. */
export function solvedacUnratedSelect() {
	if (!isSolvedacEnabled()) return sql<boolean>`false`;
	return sql<boolean>`EXISTS (SELECT 1 FROM ${solvedacProblems} sp WHERE sp.problem_id = ${problems.id} AND sp.state = 'active' AND sp.gives_no_rating)`;
}

export type EligibilityResult = { ok: true } | { ok: false; reason: string };
export type BulkLinkResult = { linked: number[]; skipped: { problemId: number; reason: string }[] };

function ineligibleReason(
	p: { isPublic: boolean; judgeAvailable: boolean; problemType: string },
	contestTitle: string | undefined,
	alreadyActive: boolean
): string | null {
	if (alreadyActive) return "이미 연동된 문제입니다.";
	if (!p.isPublic) return "비공개 문제는 연동할 수 없습니다.";
	if (!p.judgeAvailable) return "채점 준비중인 문제는 연동할 수 없습니다.";
	if (p.problemType === "anigma") return "Anigma 문제는 연동할 수 없습니다.";
	if (contestTitle !== undefined) return `대회 "${contestTitle}"이 끝난 뒤에 연동할 수 있습니다.`;
	return null;
}

export async function checkLinkEligibility(
	problemIds: number[]
): Promise<Map<number, EligibilityResult>> {
	const result = new Map<number, EligibilityResult>();
	if (problemIds.length === 0) return result;
	const [rows, contestRows, activeRows] = await Promise.all([
		db
			.select({
				id: problems.id,
				isPublic: problems.isPublic,
				judgeAvailable: problems.judgeAvailable,
				problemType: problems.problemType,
			})
			.from(problems)
			.where(inArray(problems.id, problemIds)),
		db
			.select({ problemId: contestProblems.problemId, title: contests.title })
			.from(contestProblems)
			.innerJoin(contests, eq(contests.id, contestProblems.contestId))
			.where(and(inArray(contestProblems.problemId, problemIds), gt(contests.endTime, sql`now()`)))
			.orderBy(contests.id),
		db
			.select({ problemId: solvedacProblems.problemId })
			.from(solvedacProblems)
			.where(
				and(inArray(solvedacProblems.problemId, problemIds), eq(solvedacProblems.state, "active"))
			),
	]);
	const byId = new Map(rows.map((r) => [r.id, r]));
	const firstContest = new Map<number, string>();
	for (const c of contestRows)
		if (!firstContest.has(c.problemId)) firstContest.set(c.problemId, c.title);
	const active = new Set(activeRows.map((r) => r.problemId));
	for (const id of problemIds) {
		const p = byId.get(id);
		if (!p) {
			result.set(id, { ok: false, reason: "문제를 찾을 수 없습니다." });
			continue;
		}
		const reason = ineligibleReason(p, firstContest.get(id), active.has(id));
		result.set(id, reason === null ? { ok: true } : { ok: false, reason });
	}
	return result;
}

export async function enqueueProblemUpsert(
	problemId: number,
	opts?: { withStats?: boolean }
): Promise<void> {
	await deleteOutbox("problem_remove", `problem:${problemId}`);
	const payload = await loadProblemPayload(problemId, opts?.withStats ?? false);
	if (!payload) return;
	await enqueueOutbox("problem_upsert", `problem:${problemId}`, payload);
}

export async function enqueueProblemRemove(problemId: number): Promise<void> {
	await enqueueOutbox("problem_remove", `problem:${problemId}`, String(problemId));
}

export async function linkProblems(
	problemIds: number[],
	adminUserId: number
): Promise<BulkLinkResult> {
	const ids = [...new Set(problemIds)];
	const eligibility = await checkLinkEligibility(ids);
	const out: BulkLinkResult = { linked: [], skipped: [] };
	for (const id of ids) {
		const e = eligibility.get(id);
		if (!e?.ok) {
			out.skipped.push({ problemId: id, reason: e ? e.reason : "문제를 찾을 수 없습니다." });
			continue;
		}
		await db
			.insert(solvedacProblems)
			.values({ problemId: id, state: "active", linkedBy: adminUserId })
			.onConflictDoUpdate({
				target: solvedacProblems.problemId,
				set: {
					state: "active",
					linkedBy: adminUserId,
					linkedAt: sql`now()`,
					refusedCode: null,
					noRatingCheckedAt: null,
					updatedAt: sql`now()`,
				},
			});
		await enqueueProblemUpsert(id);
		await enqueueAllStandingsForProblem(id);
		out.linked.push(id);
	}
	return out;
}

export async function unlinkProblems(problemIds: number[]): Promise<{ unlinked: number[] }> {
	if (problemIds.length === 0) return { unlinked: [] };
	const rows = await db
		.update(solvedacProblems)
		.set({ state: "removed", updatedAt: sql`now()` })
		.where(
			and(
				inArray(solvedacProblems.problemId, problemIds),
				inArray(solvedacProblems.state, ["active", "paused"])
			)
		)
		.returning({ problemId: solvedacProblems.problemId });
	const unlinked = rows.map((r) => r.problemId);
	for (const problemId of unlinked) {
		await deleteOutbox("problem_upsert", `problem:${problemId}`);
		// 보내지 않은 기록은 PROBLEM_NOT_FOUND로만 끝난다. 다시 연동하면 전부 새로 넣는다.
		await deleteOutbox("standing", `standing:%:${problemId}`);
		await enqueueProblemRemove(problemId);
	}
	for (const problemId of unlinked) {
		try {
			await runNow({ kind: "recomputeProblemTier", problemId });
			await runNow({ kind: "recomputeProblemTags", problemId });
		} catch (err) {
			console.error(`[solvedac] recompute after unlink failed for problem ${problemId}`, err);
		}
	}
	return { unlinked };
}

async function setState(problemId: number, state: SolvedacProblemState): Promise<void> {
	await db
		.update(solvedacProblems)
		.set({ state, updatedAt: sql`now()` })
		.where(eq(solvedacProblems.problemId, problemId));
}

export async function syncSolvedacProblem(problemId: number): Promise<void> {
	try {
		const [link] = await db
			.select({
				state: solvedacProblems.state,
				sentHash: solvedacProblems.sentHash,
				isPublic: problems.isPublic,
			})
			.from(solvedacProblems)
			.innerJoin(problems, eq(problems.id, solvedacProblems.problemId))
			.where(eq(solvedacProblems.problemId, problemId))
			.limit(1);
		if (!link || link.state === "removed") return;
		if (!link.isPublic) {
			if (link.state !== "active") return;
			await setState(problemId, "paused");
			await deleteOutbox("problem_upsert", `problem:${problemId}`);
			await enqueueProblemRemove(problemId);
			return;
		}
		if (link.state === "paused") {
			await setState(problemId, "active");
			await enqueueProblemUpsert(problemId);
			return;
		}
		const payload = await loadProblemPayload(problemId, false);
		if (payload && problemPayloadHash(payload) !== link.sentHash)
			await enqueueProblemUpsert(problemId);
	} catch (err) {
		console.error(`[solvedac] syncSolvedacProblem(${problemId}) failed`, err);
	}
}

export async function markProblemSent(
	problemId: number,
	hash: string,
	solvedacProblemId: number | null
): Promise<void> {
	await db
		.update(solvedacProblems)
		.set({
			sentHash: hash,
			refusedCode: null,
			updatedAt: sql`now()`,
			...(solvedacProblemId !== null ? { solvedacProblemId } : {}),
		})
		.where(eq(solvedacProblems.problemId, problemId));
}

export async function markProblemRefused(problemId: number, code: string): Promise<void> {
	await db
		.update(solvedacProblems)
		.set({ refusedCode: code, updatedAt: sql`now()` })
		.where(eq(solvedacProblems.problemId, problemId));
}

export async function getLinkState(problemId: number): Promise<SolvedacProblemState | null> {
	const [row] = await db
		.select({ state: solvedacProblems.state })
		.from(solvedacProblems)
		.where(eq(solvedacProblems.problemId, problemId))
		.limit(1);
	return row?.state ?? null;
}

export async function isSolvedacManaged(problemId: number): Promise<boolean> {
	return isSolvedacEnabled() && (await getLinkState(problemId)) === "active";
}

export async function getSolvedacProblemInfo(
	problemId: number
): Promise<{ solvedacProblemId: number | null; givesNoRating: boolean } | null> {
	const [row] = await db
		.select({
			state: solvedacProblems.state,
			solvedacProblemId: solvedacProblems.solvedacProblemId,
			givesNoRating: solvedacProblems.givesNoRating,
		})
		.from(solvedacProblems)
		.where(eq(solvedacProblems.problemId, problemId))
		.limit(1);
	return row?.state === "active"
		? { solvedacProblemId: row.solvedacProblemId, givesNoRating: row.givesNoRating }
		: null;
}
