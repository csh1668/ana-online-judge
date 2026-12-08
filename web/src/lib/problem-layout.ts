/** 문제 상세의 단일/분할 보기. 서버가 첫 HTML부터 같은 보기로 그리도록 쿠키에 저장한다. */
export type ProblemLayoutMode = "single" | "split";

export const PROBLEM_LAYOUT_COOKIE = "problem-layout-mode";

export function parseProblemLayoutMode(value: string | null | undefined): ProblemLayoutMode | null {
	return value === "single" || value === "split" ? value : null;
}
