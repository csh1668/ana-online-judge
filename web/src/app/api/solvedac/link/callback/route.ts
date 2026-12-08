import { timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { parseSessionUserId } from "@/lib/auth-utils";
import { ensureSolvedacAccountId, saveSolvedacLink } from "@/lib/services/solvedac-accounts";
import { requestFeedSync } from "@/lib/services/solvedac-feed";
import { SolvedacError, solvedacClient } from "@/lib/solvedac/client";
import { getSolvedacConfig } from "@/lib/solvedac/config";

export const dynamic = "force-dynamic";

const COOKIE = "solvedac_oauth";

type OAuthCookie = { state: string; verifier: string; userId: number };

function parseCookie(raw: string | undefined): OAuthCookie | null {
	if (!raw) return null;
	try {
		const v = JSON.parse(raw) as Partial<OAuthCookie>;
		if (
			typeof v.state === "string" &&
			typeof v.verifier === "string" &&
			typeof v.userId === "number"
		) {
			return { state: v.state, verifier: v.verifier, userId: v.userId };
		}
	} catch {
		// fallthrough
	}
	return null;
}

function safeEqual(a: string, b: string): boolean {
	const ab = Buffer.from(a);
	const bb = Buffer.from(b);
	return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function finish(request: NextRequest, query: string): NextResponse {
	const res = NextResponse.redirect(new URL(`/settings?${query}`, request.url));
	res.cookies.delete({ name: COOKIE, path: "/api/solvedac/link" });
	return res;
}

const fail = (request: NextRequest, code: string) =>
	finish(request, `solvedac_error=${encodeURIComponent(code)}`);

async function completeLink(userId: number, code: string, verifier: string, redirectUri: string) {
	const accountId = await ensureSolvedacAccountId(userId);
	if (!accountId) return "NOT_ALLOWED";
	const { accessToken } = await solvedacClient.exchangeCode({
		code,
		codeVerifier: verifier,
		redirectUri,
	});
	let result: Awaited<ReturnType<typeof solvedacClient.linkAccount>>;
	try {
		result = await solvedacClient.linkAccount(accountId, accessToken);
	} finally {
		await solvedacClient.revokeToken(accessToken).catch(() => {});
	}
	if (!result.linkedUser) return "UNKNOWN";
	await saveSolvedacLink(userId, result.linkedUser.handle);
	await requestFeedSync().catch(() => {});
	return null;
}

export async function GET(request: NextRequest) {
	const config = getSolvedacConfig();
	if (!config) return new NextResponse(null, { status: 404 });

	const stored = parseCookie(request.cookies.get(COOKIE)?.value);
	const params = request.nextUrl.searchParams;
	const session = await auth();
	const userId = parseSessionUserId(session);
	const state = params.get("state");
	const code = params.get("code");
	if (
		!stored ||
		userId === null ||
		stored.userId !== userId ||
		!state ||
		!safeEqual(stored.state, state)
	) {
		return fail(request, "STATE_MISMATCH");
	}
	if (params.get("error")) return fail(request, "DENIED");
	if (!code) return fail(request, "STATE_MISMATCH");
	if (session?.user?.impersonator || session?.user?.contestId) return fail(request, "NOT_ALLOWED");

	try {
		const err = await completeLink(userId, code, stored.verifier, config.redirectUri);
		if (err) return fail(request, err);
		return finish(request, "solvedac=linked");
	} catch (e) {
		if (e instanceof SolvedacError && e.kind === "conflict") return fail(request, e.code);
		console.error("solved.ac link failed", e instanceof SolvedacError ? e.code : "unexpected");
		return fail(request, "UNKNOWN");
	}
}
