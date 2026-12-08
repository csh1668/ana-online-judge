export const WITHDRAWAL_CONFIRM_TEXT = "탈퇴합니다";
export const WITHDRAWN_USER_NAME = "(탈퇴한 사용자)";
export const WITHDRAWN_USERNAME_PREFIX = "deleted_";
export const SESSION_RECHECK_INTERVAL_MS = 300_000;

export function withdrawnUsername(userId: number): string {
	return `${WITHDRAWN_USERNAME_PREFIX}${userId}`;
}

export function isReservedUsername(username: string): boolean {
	return username.toLowerCase().startsWith(WITHDRAWN_USERNAME_PREFIX);
}

export function isWithdrawalConfirmTextValid(input: string): boolean {
	return input.trim() === WITHDRAWAL_CONFIRM_TEXT;
}

export function shouldRecheckSession(lastCheckedAt: number | undefined, now: number): boolean {
	return lastCheckedAt === undefined || now - lastCheckedAt >= SESSION_RECHECK_INTERVAL_MS;
}

export type WithdrawalBlocker =
	| { kind: "admin" }
	| { kind: "contest_account" }
	| { kind: "sole_group_owner"; groupNames: string[] };

export function computeWithdrawalBlockers(input: {
	role: "user" | "admin";
	contestId: number | null;
	soleOwnerGroupNames: string[];
}): WithdrawalBlocker[] {
	const blockers: WithdrawalBlocker[] = [];
	if (input.role === "admin") blockers.push({ kind: "admin" });
	if (input.contestId !== null) blockers.push({ kind: "contest_account" });
	if (input.soleOwnerGroupNames.length > 0) {
		blockers.push({ kind: "sole_group_owner", groupNames: input.soleOwnerGroupNames });
	}
	return blockers;
}
