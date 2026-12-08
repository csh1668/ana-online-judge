import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { parseSessionUserId } from "@/lib/auth-utils";
import { getSolvedacConfig, SOLVEDAC_AUTHORIZE_URL } from "@/lib/solvedac/config";
import { createOAuthState, createPkcePair } from "@/lib/solvedac/pkce";

export const dynamic = "force-dynamic";

const COOKIE = "solvedac_oauth";

export async function GET(request: NextRequest) {
	const config = getSolvedacConfig();
	if (!config) return new NextResponse(null, { status: 404 });

	const session = await auth();
	const userId = parseSessionUserId(session);
	if (userId === null) return NextResponse.redirect(new URL("/login", request.url));
	if (session?.user?.impersonator || session?.user?.contestId) {
		return NextResponse.redirect(new URL("/settings?solvedac_error=NOT_ALLOWED", request.url));
	}

	const state = createOAuthState();
	const { verifier, challenge } = createPkcePair();

	const authorize = new URL(SOLVEDAC_AUTHORIZE_URL);
	authorize.search = new URLSearchParams({
		response_type: "code",
		client_id: config.clientId,
		redirect_uri: config.redirectUri,
		scope: "judge.link",
		state,
		code_challenge: challenge,
		code_challenge_method: "S256",
	}).toString();

	const res = NextResponse.redirect(authorize);
	res.cookies.set(COOKIE, JSON.stringify({ state, verifier, userId }), {
		httpOnly: true,
		secure: process.env.NODE_ENV === "production",
		sameSite: "lax",
		path: "/api/solvedac/link",
		maxAge: 600,
	});
	return res;
}
