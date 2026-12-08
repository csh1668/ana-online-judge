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

export function withdrawalBlockerMessage(blocker: WithdrawalBlocker): string {
	switch (blocker.kind) {
		case "admin":
			return "관리자 권한을 내려놓은 뒤 탈퇴할 수 있습니다.";
		case "contest_account":
			return "대회 전용 계정은 탈퇴할 수 없습니다. 대회 운영자에게 문의하세요.";
		case "sole_group_owner":
			return `다음 창작마당 그룹의 유일한 소유자입니다: ${blocker.groupNames.join(", ")}. 다른 소유자를 먼저 지정하세요.`;
	}
}

/** LIKE 패턴 안의 와일드카드(`%`, `_`)와 이스케이프 문자(`\`)를 문자 그대로 맞도록 이스케이프한다. */
export function escapeLikePattern(value: string): string {
	return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * 다른 사용자의 `submission_viewed` 알림 본문에서 열람자 프로필 링크를 찾는 LIKE 패턴.
 * 본문 형식: `[이름](/profile/<username>)님이 …`. 이름은 바뀔 수 있으므로 아이디로 맞춘다.
 */
export function viewerProfileLinkLikePattern(username: string): string {
	return `%](/profile/${escapeLikePattern(username)})%`;
}
