import type { ListPage } from "./types.ts";

/** 목록 엔드포인트마다 항목 배열이 담기는 키. */
export type ListItemKey = "problems" | "accounts" | "standings";

/**
 * `{ <key>: [...], next: integer | null }` 응답을 읽는다. 형식이 맞지 않으면 null.
 */
export function parseListPage(body: unknown, key: ListItemKey): ListPage<unknown> | null {
	if (typeof body !== "object" || body === null) return null;
	const record = body as Record<string, unknown>;
	const items = record[key];
	if (!Array.isArray(items)) return null;
	const next = record.next;
	if (next === null || next === undefined) return { items, next: null };
	if (typeof next !== "number" || !Number.isInteger(next) || next < 0) return null;
	return { items, next };
}
