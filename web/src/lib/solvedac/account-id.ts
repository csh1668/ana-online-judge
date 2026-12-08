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

const DISPLAY_NAME_MAX = 128;

/**
 * solved.ac에 보낼 표시 이름. 구글 가입 계정(`google_`로 시작하는 username)은 이름(name)을 쓴다.
 * 비어 있으면 null.
 */
export function solvedacDisplayName(username: string | null, name: string | null): string | null {
	const u = (username ?? "").trim();
	const raw = u.toLowerCase().startsWith("google_") ? (name ?? "").trim() : u;
	if (raw === "") return null;
	return Array.from(raw).slice(0, DISPLAY_NAME_MAX).join("").trim() || null;
}
