import type { ProblemType } from "@/db/schema";

export type SolvedacAdminState = "active" | "paused" | "unlinked" | "refused";

export type SolvedacAdminFilter = {
	q?: string;
	state?: SolvedacAdminState;
	problemType?: ProblemType;
	isPublic?: boolean;
	hasSource?: boolean;
};

const STATES = new Set(["active", "paused", "unlinked", "refused"]);
const PROBLEM_TYPES = new Set(["icpc", "special_judge", "anigma", "interactive", "two_step"]);

function boolParam(v: string | undefined): boolean | undefined {
	return v === "true" ? true : v === "false" ? false : undefined;
}

/** 관리자 연동 페이지의 검색 파라미터를 필터로 바꾼다. DB를 쓰지 않는 순수 함수다. */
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
