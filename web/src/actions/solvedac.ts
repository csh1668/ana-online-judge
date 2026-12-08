"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { parseSessionUserId, requireAuth } from "@/lib/auth-utils";
import { getSolvedacLink, unlinkSolvedacAccount } from "@/lib/services/solvedac-accounts";
import { getSolvedacProblemInfo, isSolvedacManaged } from "@/lib/services/solvedac-problems";
import { isSolvedacEnabled } from "@/lib/solvedac/config";

export type SolvedacProblemInfoResult = {
	managed: boolean;
	solvedacProblemId: number | null;
	givesNoRating: boolean;
};

const UNMANAGED: SolvedacProblemInfoResult = {
	managed: false,
	solvedacProblemId: null,
	givesNoRating: false,
};

/** 문제 상세용 공개 조회. 연동되지 않았거나 solved.ac 연동이 꺼져 있으면 managed=false. */
export async function getSolvedacProblemInfoAction(
	problemId: number
): Promise<SolvedacProblemInfoResult> {
	if (!(await isSolvedacManaged(problemId))) return UNMANAGED;
	const info = await getSolvedacProblemInfo(problemId);
	if (!info) return UNMANAGED;
	return { managed: true, ...info };
}

export type MySolvedacLink = { handle: string; tier: number };

export async function getMySolvedacLinkAction(): Promise<{
	enabled: boolean;
	link: MySolvedacLink | null;
}> {
	if (!isSolvedacEnabled()) return { enabled: false, link: null };
	const session = await auth();
	const userId = parseSessionUserId(session);
	if (userId === null) return { enabled: true, link: null };
	return { enabled: true, link: await getSolvedacLink(userId) };
}

export async function unlinkMySolvedacAction(): Promise<void> {
	const { session, userId } = await requireAuth();
	if (session.user.impersonator) throw new Error("가장 중에는 연동을 해제할 수 없습니다");
	await unlinkSolvedacAccount(userId);
	revalidatePath("/settings");
}

/** 문제 목록의 "solved.ac 연동" 필터 노출 여부. */
export async function isSolvedacEnabledAction(): Promise<boolean> {
	return isSolvedacEnabled();
}
