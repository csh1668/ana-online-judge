import { and, asc, count, eq, ilike, inArray, isNull, or, type SQL, sql } from "drizzle-orm";
import { db } from "@/db";
import {
	type ProblemType,
	problemSources,
	problems,
	type SolvedacProblemState,
	solvedacProblems,
} from "@/db/schema";
import { col } from "@/lib/db-helpers";

export type SolvedacAdminState = "active" | "paused" | "unlinked" | "refused";

export type SolvedacAdminFilter = {
	q?: string;
	state?: SolvedacAdminState;
	problemType?: ProblemType;
	isPublic?: boolean;
	hasSource?: boolean;
};

export type SolvedacAdminRow = {
	id: number;
	title: string;
	problemType: ProblemType;
	isPublic: boolean;
	sourceCount: number;
	state: SolvedacProblemState | null;
	refusedCode: string | null;
	solvedacProblemId: number | null;
	level: number | null;
	linkedAt: Date | null;
};

export const SOLVEDAC_ADMIN_ID_CAP = 5000;

const STATES = new Set(["active", "paused", "unlinked", "refused"]);
const PROBLEM_TYPES = new Set(["icpc", "special_judge", "anigma", "interactive", "two_step"]);

function boolParam(v: string | undefined): boolean | undefined {
	return v === "true" ? true : v === "false" ? false : undefined;
}

export function parseSolvedacAdminFilter(params: {
	q?: string;
	state?: string;
	problemType?: string;
	isPublic?: string;
	hasSource?: string;
}): SolvedacAdminFilter {
	return {
		q: params.q?.trim() || undefined,
		state:
			params.state && STATES.has(params.state) ? (params.state as SolvedacAdminState) : undefined,
		problemType:
			params.problemType && PROBLEM_TYPES.has(params.problemType)
				? (params.problemType as ProblemType)
				: undefined,
		isPublic: boolParam(params.isPublic),
		hasSource: boolParam(params.hasSource),
	};
}

/** 클라이언트가 보낸 필터를 화이트리스트로 다시 검증한다. */
export function sanitizeSolvedacAdminFilter(input: unknown): SolvedacAdminFilter {
	const f = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
	const str = (v: unknown) => (typeof v === "string" ? v : undefined);
	const bool = (v: unknown) => (typeof v === "boolean" ? String(v) : undefined);
	return parseSolvedacAdminFilter({
		q: str(f.q),
		state: str(f.state),
		problemType: str(f.problemType),
		isPublic: bool(f.isPublic),
		hasSource: bool(f.hasSource),
	});
}

function buildWhere(filter: SolvedacAdminFilter): SQL | undefined {
	const conds: SQL[] = [];
	if (filter.q) {
		const numeric = Number.parseInt(filter.q, 10);
		const titleMatch = ilike(problems.displayTitle, `%${filter.q}%`);
		const cond = Number.isFinite(numeric) ? or(eq(problems.id, numeric), titleMatch) : titleMatch;
		if (cond) conds.push(cond);
	}
	if (filter.problemType) conds.push(eq(problems.problemType, filter.problemType));
	if (filter.isPublic !== undefined) conds.push(eq(problems.isPublic, filter.isPublic));
	if (filter.hasSource !== undefined) {
		const has = sql`exists (select 1 from problem_sources where problem_sources.problem_id = ${col(problems, problems.id)})`;
		conds.push(filter.hasSource ? has : sql`not ${has}`);
	}
	switch (filter.state) {
		case "active":
		case "paused":
			conds.push(eq(solvedacProblems.state, filter.state));
			break;
		case "unlinked": {
			const c = or(isNull(solvedacProblems.problemId), eq(solvedacProblems.state, "removed"));
			if (c) conds.push(c);
			break;
		}
		case "refused":
			conds.push(sql`${solvedacProblems.refusedCode} IS NOT NULL`);
			break;
	}
	return conds.length > 0 ? and(...conds) : undefined;
}

export async function listSolvedacAdminProblems(
	filter: SolvedacAdminFilter,
	{ page, limit }: { page: number; limit: number }
): Promise<{ rows: SolvedacAdminRow[]; total: number }> {
	const where = buildWhere(filter);
	const sourceCountSql = sql<number>`(
		SELECT COUNT(*)::int FROM problem_sources
		WHERE problem_sources.problem_id = ${col(problems, problems.id)}
	)`;
	const [rows, totalRows] = await Promise.all([
		db
			.select({
				id: problems.id,
				title: problems.displayTitle,
				problemType: problems.problemType,
				isPublic: problems.isPublic,
				sourceCount: sourceCountSql.as("source_count"),
				state: solvedacProblems.state,
				refusedCode: solvedacProblems.refusedCode,
				solvedacProblemId: solvedacProblems.solvedacProblemId,
				level: solvedacProblems.level,
				linkedAt: solvedacProblems.linkedAt,
			})
			.from(problems)
			.leftJoin(solvedacProblems, eq(solvedacProblems.problemId, problems.id))
			.where(where)
			.orderBy(asc(problems.id))
			.limit(limit)
			.offset((page - 1) * limit),
		db
			.select({ count: count() })
			.from(problems)
			.leftJoin(solvedacProblems, eq(solvedacProblems.problemId, problems.id))
			.where(where),
	]);
	return { rows, total: totalRows[0].count };
}

export async function listSolvedacAdminProblemIds(filter: SolvedacAdminFilter): Promise<number[]> {
	const rows = await db
		.select({ id: problems.id })
		.from(problems)
		.leftJoin(solvedacProblems, eq(solvedacProblems.problemId, problems.id))
		.where(buildWhere(filter))
		.orderBy(asc(problems.id))
		.limit(SOLVEDAC_ADMIN_ID_CAP + 1);
	if (rows.length > SOLVEDAC_ADMIN_ID_CAP) {
		throw new Error(
			`필터 결과가 ${SOLVEDAC_ADMIN_ID_CAP}개를 넘어 한 번에 처리할 수 없습니다. 필터를 좁혀 주세요.`
		);
	}
	return rows.map((r) => r.id);
}

export async function countProblemsWithSources(ids: number[]): Promise<number> {
	if (ids.length === 0) return 0;
	const rows = await db
		.selectDistinct({ problemId: problemSources.problemId })
		.from(problemSources)
		.where(inArray(problemSources.problemId, ids));
	return rows.length;
}
