import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyWebhookSignature(
	rawBody: string,
	header: string | null,
	secret: string,
	nowSec: number
): boolean {
	if (!header) return false;
	let t: string | undefined;
	let v1: string | undefined;
	for (const part of header.split(",")) {
		const i = part.indexOf("=");
		if (i < 0) continue;
		const k = part.slice(0, i).trim();
		const v = part.slice(i + 1).trim();
		if (k === "t") t = v;
		else if (k === "v1") v1 = v;
	}
	if (!t || !v1 || !/^\d+$/.test(t)) return false;
	if (Math.abs(nowSec - Number(t)) > 300) return false;
	const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
	const a = Buffer.from(expected);
	const b = Buffer.from(v1);
	if (a.length !== b.length) return false;
	return timingSafeEqual(a, b);
}
