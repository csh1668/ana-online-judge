const ACCOUNT_ID_RE = /^[1-9][0-9]{0,9}$/;

/** solved.ac accountId는 AOJ 사용자 번호의 십진 문자열이다. */
export function solvedacAccountIdFor(userId: number): string {
	return String(userId);
}

export function parseSolvedacAccountId(accountId: string): number | null {
	if (!ACCOUNT_ID_RE.test(accountId)) return null;
	const n = Number(accountId);
	return Number.isSafeInteger(n) && n > 0 ? n : null;
}
