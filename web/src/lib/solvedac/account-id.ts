const ACCOUNT_ID_RE = /^[A-Za-z0-9_]{1,64}$/;

export function candidateAccountId(username: string): string | null {
	if (!ACCOUNT_ID_RE.test(username)) return null;
	if (username.toLowerCase().startsWith("google_")) return null;
	return username;
}

export function fallbackAccountId(userId: number): string {
	return `aoj-${userId}`;
}
