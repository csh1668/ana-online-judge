"use server";

import { revalidatePath } from "next/cache";
import {
	isWithdrawalConfirmTextValid,
	type WithdrawalBlocker,
} from "@/lib/account/withdrawal-rules";
import { requireAuth } from "@/lib/auth-utils";
import {
	getWithdrawalBlockers,
	WithdrawalError,
	withdrawUser,
} from "@/lib/services/account-withdrawal";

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
		// 서비스가 의도적으로 던진 오류만 그대로 보여 주고, 나머지(DB 오류 등)는 기록만 한다.
		if (error instanceof WithdrawalError) return { success: false, error: error.message };
		console.error("[withdrawal] withdraw failed", { userId, error });
		return {
			success: false,
			error: "탈퇴 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
		};
	}
	revalidatePath("/");
	return { success: true };
}
