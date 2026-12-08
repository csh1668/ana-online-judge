import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { languages, problems, solvedacProblems, submissions, users } from "@/db/schema";
import { computeStanding } from "@/lib/solvedac/standing";
import type { SolvedacStandingInput } from "@/lib/solvedac/types";
import { ensureSolvedacAccountId } from "./solvedac-accounts";
import { enqueueOutbox } from "./solvedac-outbox";

export async function computeCurrentStanding(
	userId: number,
	problemId: number
): Promise<SolvedacStandingInput | null> {
	const [link] = await db
		.select({ state: solvedacProblems.state, maxScore: problems.maxScore })
		.from(solvedacProblems)
		.innerJoin(problems, eq(problems.id, solvedacProblems.problemId))
		.where(eq(solvedacProblems.problemId, problemId))
		.limit(1);
	if (link?.state !== "active") return null;

	const accountId = await ensureSolvedacAccountId(userId);
	if (!accountId) return null;

	// 제출을 읽기 전에 정해야, 나중 시각의 계산이 항상 더 최신 제출을 본다.
	const asOf = new Date().toISOString();
	const rows = await db
		.select({
			score: submissions.score,
			verdict: submissions.verdict,
			createdAt: submissions.createdAt,
			languageFamily: languages.solvedacFamily,
			languageLabel: languages.label,
		})
		.from(submissions)
		.innerJoin(languages, eq(languages.id, submissions.language))
		.where(and(eq(submissions.userId, userId), eq(submissions.problemId, problemId)))
		.orderBy(desc(submissions.createdAt));

	return {
		accountId,
		problemId: String(problemId),
		...computeStanding(rows, link.maxScore),
		asOf,
	};
}

async function enqueueStanding(userId: number, problemId: number): Promise<boolean> {
	const standing = await computeCurrentStanding(userId, problemId);
	if (!standing) return false;
	await enqueueOutbox("standing", `standing:${userId}:${problemId}`, standing);
	return true;
}

export async function markStandingDirty(userId: number, problemId: number): Promise<void> {
	try {
		const [active] = await db
			.select({ problemId: solvedacProblems.problemId })
			.from(solvedacProblems)
			.where(and(eq(solvedacProblems.problemId, problemId), eq(solvedacProblems.state, "active")))
			.limit(1);
		if (!active) return;
		await enqueueStanding(userId, problemId);
	} catch (err) {
		console.error("[solvedac] markStandingDirty failed", { userId, problemId, err });
	}
}

export async function markStandingsDirty(
	pairs: { userId: number; problemId: number }[]
): Promise<void> {
	const seen = new Set<string>();
	for (const p of pairs) {
		const key = `${p.userId}:${p.problemId}`;
		if (seen.has(key)) continue;
		seen.add(key);
		await markStandingDirty(p.userId, p.problemId);
	}
}

export async function enqueueAllStandingsForProblem(problemId: number): Promise<number> {
	const rows = await db
		.selectDistinct({ userId: submissions.userId })
		.from(submissions)
		.innerJoin(users, eq(users.id, submissions.userId))
		.where(
			and(eq(submissions.problemId, problemId), isNull(users.contestId), isNull(users.deletedAt))
		);
	let count = 0;
	for (const r of rows) {
		if (await enqueueStanding(r.userId, problemId)) count++;
	}
	return count;
}
