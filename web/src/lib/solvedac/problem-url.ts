export const SOLVEDAC_PROBLEM_ID_OFFSET = 300000;

/** solved.ac 문제 페이지 주소. 저장된 solved.ac 번호가 있으면 우선하고, 없으면 AOJ 번호 + 300000을 쓴다. */
export function solvedacProblemUrl(aojProblemId: number, solvedacProblemId: number | null): string {
	const id = solvedacProblemId ?? aojProblemId + SOLVEDAC_PROBLEM_ID_OFFSET;
	return `https://solved.ac/p/${id}`;
}

/** solved.ac 문제의 난이도·태그 기여 페이지 주소. */
export function solvedacContributionsUrl(
	aojProblemId: number,
	solvedacProblemId: number | null
): string {
	return `${solvedacProblemUrl(aojProblemId, solvedacProblemId)}/contributions`;
}
