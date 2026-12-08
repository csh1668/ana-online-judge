export type ResponseClass =
	| { kind: "ok"; json: unknown }
	| { kind: "rate_limited" }
	| { kind: "transient"; code: string }
	| { kind: "bad_request"; code: string }
	| { kind: "forbidden"; code: string }
	| { kind: "not_found"; code: string }
	| { kind: "conflict"; code: string }
	| { kind: "unauthorized"; code: string };

type ParsedBody = { ok: true; json: unknown } | { ok: false };

function parseJson(contentType: string | null, bodyText: string): ParsedBody {
	if (contentType !== null && !contentType.toLowerCase().includes("json")) return { ok: false };
	try {
		return { ok: true, json: JSON.parse(bodyText) };
	} catch {
		return { ok: false };
	}
}

function errorCode(json: unknown, status: number): string {
	const code = (json as { error?: { code?: unknown } } | null)?.error?.code;
	return typeof code === "string" && code !== "" ? code : `HTTP_${status}`;
}

export function classifyResponse(
	status: number,
	contentType: string | null,
	bodyText: string
): ResponseClass {
	if (status === 429) return { kind: "rate_limited" };
	if (status >= 500) return { kind: "transient", code: `HTTP_${status}` };
	const body = parseJson(contentType, bodyText);
	if (status >= 200 && status < 300) {
		return body.ok
			? { kind: "ok", json: body.json }
			: { kind: "transient", code: `NON_JSON_${status}` };
	}
	if (!body.ok) return { kind: "transient", code: `NON_JSON_${status}` };
	const code = errorCode(body.json, status);
	if (status === 401) return { kind: "unauthorized", code };
	if (status === 403) return { kind: "forbidden", code };
	if (status === 404) return { kind: "not_found", code };
	if (status === 409) return { kind: "conflict", code };
	return { kind: "bad_request", code };
}

export function backoffMs(attempts: number): number {
	return Math.min(10_000 * 2 ** attempts, 3_600_000);
}
