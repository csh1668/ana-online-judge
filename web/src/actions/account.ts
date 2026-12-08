"use server";

import { revalidatePath } from "next/cache";
import {
	isWithdrawalConfirmTextValid,
	type WithdrawalBlocker,
} from "@/lib/account/withdrawal-rules";
import { requireAuth } from "@/lib/auth-utils";
import { getWithdrawalBlockers, withdrawUser } from "@/lib/services/account-withdrawal";

export async function getMyWithdrawalBlockersAction(): Promise<WithdrawalBlocker[]> {
	const { userId } = await requireAuth();
	return getWithdrawalBlockers(userId);
}

export async function withdrawAccountAction(input: {
	confirmText: string;
}): Promise<{ success: true } | { success: false; error: string }> {
	const { session, userId } = await requireAuth();
	if (session.user.impersonator) {
		return { success: false, error: "대리 로그인 중에는 탈퇴할 수 없습니다." };
	}
	if (!isWithdrawalConfirmTextValid(input.confirmText)) {
		return { success: false, error: "확인 문구가 일치하지 않습니다." };
	}
	try {
		await withdrawUser(userId);
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "탈퇴에 실패했습니다.",
		};
	}
	revalidatePath("/");
	return { success: true };
}
