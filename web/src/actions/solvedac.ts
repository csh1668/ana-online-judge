"use server";

import { getSolvedacProblemInfo, isSolvedacManaged } from "@/lib/services/solvedac-problems";

export type SolvedacProblemInfoResult = { managed: boolean; solvedacProblemId: number | null };

/** 문제 상세용 공개 조회. 연동되지 않았거나 solved.ac 연동이 꺼져 있으면 managed=false. */
export async function getSolvedacProblemInfoAction(
	problemId: number
): Promise<SolvedacProblemInfoResult> {
	if (!(await isSolvedacManaged(problemId))) return { managed: false, solvedacProblemId: null };
	const info = await getSolvedacProblemInfo(problemId);
	if (!info) return { managed: false, solvedacProblemId: null };
	return { managed: true, solvedacProblemId: info.solvedacProblemId };
}
