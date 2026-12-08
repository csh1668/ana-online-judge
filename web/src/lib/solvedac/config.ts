import "server-only";

import { serverEnv } from "@/lib/env/serverEnv";

export const SOLVEDAC_OJ_ID = "aoj";
export const SOLVEDAC_API_BASE = "https://solved.ac/api/v4";
export const SOLVEDAC_AUTHORIZE_URL = "https://solved.ac/oauth/authorize";

export type SolvedacConfig = {
	clientId: string;
	clientSecret: string;
	redirectUri: string;
	webhookSecret: string | null;
};

/** client id/secret/redirect URI 중 하나라도 비어 있으면 null (연동 비활성). */
export function getSolvedacConfig(): SolvedacConfig | null {
	const { SOLVEDAC_CLIENT_ID, SOLVEDAC_CLIENT_SECRET, SOLVEDAC_REDIRECT_URI } = serverEnv;
	if (!SOLVEDAC_CLIENT_ID || !SOLVEDAC_CLIENT_SECRET || !SOLVEDAC_REDIRECT_URI) return null;
	return {
		clientId: SOLVEDAC_CLIENT_ID,
		clientSecret: SOLVEDAC_CLIENT_SECRET,
		redirectUri: SOLVEDAC_REDIRECT_URI,
		webhookSecret: serverEnv.SOLVEDAC_WEBHOOK_SECRET || null,
	};
}

export function isSolvedacEnabled(): boolean {
	return getSolvedacConfig() !== null;
}
