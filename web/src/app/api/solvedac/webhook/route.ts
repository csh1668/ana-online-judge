import { NextResponse } from "next/server";
import { requestFeedSync } from "@/lib/services/solvedac-feed";
import { getSolvedacConfig, SOLVEDAC_OJ_ID } from "@/lib/solvedac/config";
import { verifyWebhookSignature } from "@/lib/solvedac/webhook-signature";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
	const secret = getSolvedacConfig()?.webhookSecret;
	if (!secret) return NextResponse.json({ error: "Not found" }, { status: 404 });

	const raw = await request.text();
	const signature = request.headers.get("solvedac-signature");
	if (!verifyWebhookSignature(raw, signature, secret, Math.floor(Date.now() / 1000))) {
		return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
	}

	let body: { ojId?: unknown; type?: unknown } | null = null;
	try {
		body = JSON.parse(raw);
	} catch {
		body = null;
	}
	if (!body || typeof body !== "object" || body.ojId !== SOLVEDAC_OJ_ID) {
		return NextResponse.json({ error: "Bad request" }, { status: 400 });
	}

	if (body.type === "changes") await requestFeedSync();
	return NextResponse.json({ ok: true });
}
