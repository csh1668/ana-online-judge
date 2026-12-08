import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { problemAuthors, problemReviewers, problems, users } from "@/db/schema";
import { buildProblemPayload } from "@/lib/solvedac/payloads";
import type { SolvedacAuthorCredit, SolvedacProblemInput } from "@/lib/solvedac/types";
import { ensureSolvedacAccountId } from "./solvedac-accounts";

type Stats = { acceptedUserCount: number; averageTries: number | null };

/** 만점자 수와, 만점자별 "처음 만점 제출까지(포함)의 제출 수" 평균. pending/judging은 뺀다. */
async function computeProblemStats(problemId: number, maxScore: number): Promise<Stats> {
	const res = await db.execute<{ accepted: number; avg_tries: string | null }>(sql`
		WITH s AS (
			SELECT s.user_id, s.score, s.created_at, s.id
			FROM submissions s
			JOIN users u ON u.id = s.user_id
			WHERE s.problem_id = ${problemId}
				AND u.contest_id IS NULL
				AND s.verdict NOT IN ('pending', 'judging')
		),
		first_full AS (
			SELECT DISTINCT ON (user_id) user_id, created_at AS at, id
			FROM s
			WHERE COALESCE(score, 0) >= ${maxScore}
			ORDER BY user_id, created_at, id
		)
		SELECT
			count(*)::int AS accepted,
			round(avg((SELECT count(*) FROM s WHERE s.user_id = f.user_id AND (s.created_at, s.id) <= (f.at, f.id))), 2)::text AS avg_tries
		FROM first_full f
	`);
	const row = res[0];
	return {
		acceptedUserCount: Number(row?.accepted ?? 0),
		averageTries: row?.avg_tries == null ? null : Number(row.avg_tries),
	};
}

async function loadCredits(
	role: SolvedacAuthorCredit["role"],
	problemId: number
): Promise<SolvedacAuthorCredit[]> {
	const table = role === "author" ? problemAuthors : problemReviewers;
	const rows = await db
		.select({
			userId: table.userId,
			externalName: table.externalName,
			userName: users.name,
			contestId: users.contestId,
		})
		.from(table)
		.leftJoin(users, eq(users.id, table.userId))
		.where(eq(table.problemId, problemId))
		.orderBy(table.id);
	const credits: SolvedacAuthorCredit[] = [];
	for (const r of rows) {
		const name = r.userName ?? r.externalName;
		if (!name) continue;
		const accountId =
			r.userId !== null && r.contestId === null ? await ensureSolvedacAccountId(r.userId) : null;
		credits.push({ role, name, accountId });
	}
	return credits;
}

export async function loadProblemPayload(
	problemId: number,
	withStats: boolean
): Promise<SolvedacProblemInput | null> {
	const [p] = await db
		.select({
			id: problems.id,
			translations: problems.translations,
			maxScore: problems.maxScore,
			judgeAvailable: problems.judgeAvailable,
			hasSubtasks: problems.hasSubtasks,
		})
		.from(problems)
		.where(eq(problems.id, problemId))
		.limit(1);
	if (!p) return null;
	const [authors, reviewers, stats] = await Promise.all([
		loadCredits("author", problemId),
		loadCredits("reviewer", problemId),
		withStats ? computeProblemStats(problemId, p.maxScore) : Promise.resolve(null),
	]);
	return buildProblemPayload({
		id: p.id,
		translations: p.translations,
		maxScore: p.maxScore,
		judgeAvailable: p.judgeAvailable,
		hasSubtasks: p.hasSubtasks,
		credits: [...authors, ...reviewers],
		stats,
	});
}
