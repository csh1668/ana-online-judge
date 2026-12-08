import "server-only";
import { db } from "@/db";
import { algorithmTags } from "@/db/schema";
import { getRedisClient } from "@/lib/redis";
import { type SolvedacRawTag, solvedacClient } from "@/lib/solvedac/client";

export const TAG_CATALOG_CACHE_KEY = "solvedac:tags_catalog";
const CACHE_TTL_SEC = 24 * 60 * 60;

export type SolvedacCatalogTag = {
	key: string;
	nameKo: string;
	isMeta: boolean;
	parents: string[];
	problemCount: number;
	aliases: string[];
	mappedTag: { id: number; name: string } | null;
	suggestedTag: { id: number; name: string } | null;
};

const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();

async function loadRawTags(): Promise<SolvedacRawTag[]> {
	const redis = await getRedisClient();
	try {
		const cached = await redis.get(TAG_CATALOG_CACHE_KEY);
		if (cached) return JSON.parse(cached) as SolvedacRawTag[];
	} catch {
		// 캐시 오류는 무시하고 solved.ac에서 다시 가져온다.
	}
	const tags = await solvedacClient.getTags();
	const slim = tags.map((t) => ({
		key: t.key,
		isMeta: Boolean(t.isMeta),
		parents: Array.isArray(t.parents) ? t.parents : [],
		names: t.names ?? {},
		aliases: Array.isArray(t.aliases) ? t.aliases : [],
		problemCount: Number(t.problemCount) || 0,
	}));
	try {
		await redis.set(TAG_CATALOG_CACHE_KEY, JSON.stringify(slim), "EX", CACHE_TTL_SEC);
	} catch {
		// 캐시 저장 실패는 무시한다.
	}
	return slim;
}

function suggest(
	raw: SolvedacRawTag,
	unmappedByName: Map<string, { id: number; name: string }[]>
): { id: number; name: string } | null {
	const candidates = new Map<number, { id: number; name: string }>();
	const names = [raw.names?.ko, raw.names?.en, ...(raw.aliases ?? [])];
	for (const n of names) {
		if (!n) continue;
		for (const t of unmappedByName.get(norm(n)) ?? []) candidates.set(t.id, t);
	}
	return candidates.size === 1 ? ([...candidates.values()][0] ?? null) : null;
}

export async function listSolvedacTagCatalog(): Promise<SolvedacCatalogTag[]> {
	const [raws, aojTags] = await Promise.all([
		loadRawTags(),
		db
			.select({ id: algorithmTags.id, name: algorithmTags.name, key: algorithmTags.solvedacKey })
			.from(algorithmTags),
	]);
	const mappedByKey = new Map<string, { id: number; name: string }>();
	const unmappedByName = new Map<string, { id: number; name: string }[]>();
	for (const t of aojTags) {
		if (t.key) {
			mappedByKey.set(t.key, { id: t.id, name: t.name });
			continue;
		}
		const k = norm(t.name);
		unmappedByName.set(k, [...(unmappedByName.get(k) ?? []), { id: t.id, name: t.name }]);
	}
	const rows: SolvedacCatalogTag[] = raws.map((raw) => {
		const mappedTag = mappedByKey.get(raw.key) ?? null;
		return {
			key: raw.key,
			nameKo: raw.names?.ko ?? raw.names?.en ?? raw.key,
			isMeta: raw.isMeta,
			parents: raw.parents,
			problemCount: raw.problemCount,
			aliases: raw.aliases ?? [],
			mappedTag,
			suggestedTag: mappedTag ? null : suggest(raw, unmappedByName),
		};
	});
	return rows.sort(
		(a, b) =>
			Number(b.suggestedTag !== null) - Number(a.suggestedTag !== null) ||
			b.problemCount - a.problemCount ||
			a.key.localeCompare(b.key)
	);
}

export async function refreshSolvedacTagCatalog(): Promise<void> {
	const redis = await getRedisClient();
	await redis.del(TAG_CATALOG_CACHE_KEY);
}
