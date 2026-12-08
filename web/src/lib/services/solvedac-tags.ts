import "server-only";
import { and, eq, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { algorithmTags, problemConfirmedTags, solvedacProblems } from "@/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const MAX_TAG_DEPTH = 5;

/** active 연동 문제의 tag_keys 중 algorithm_tags.solvedac_key에 없는 키와 문제 수. */
export async function listUnmappedSolvedacTagKeys(): Promise<
	{ key: string; problemCount: number }[]
> {
	const rows = await db.execute<{ key: string; problemCount: number }>(sql`
		SELECT k.key AS key, COUNT(*)::int AS "problemCount"
		FROM solvedac_problems sp, unnest(sp.tag_keys) AS k(key)
		WHERE sp.state = 'active'
		  AND NOT EXISTS (SELECT 1 FROM algorithm_tags t WHERE t.solvedac_key = k.key)
		GROUP BY k.key
		ORDER BY COUNT(*) DESC, k.key
	`);
	return rows as unknown as { key: string; problemCount: number }[];
}

export async function listMappedSolvedacTags(): Promise<
	{ tagId: number; key: string; name: string }[]
> {
	const rows = await db
		.select({ tagId: algorithmTags.id, key: algorithmTags.solvedacKey, name: algorithmTags.name })
		.from(algorithmTags)
		.where(isNotNull(algorithmTags.solvedacKey))
		.orderBy(algorithmTags.solvedacKey);
	return rows.map((r) => ({ tagId: r.tagId, key: r.key as string, name: r.name }));
}

/**
 * 문제의 확정 태그를 tagKeys에 대응되는 AOJ 태그와 그 조상으로 교체한다. 대응이 없으면 비운다.
 * getAncestorChain은 전역 db를 쓰므로 트랜잭션 안에서 같은 재귀 쿼리를 tx로 실행한다.
 */
export async function applyMappedTags(tx: Tx, problemId: number, tagKeys: string[]): Promise<void> {
	await tx.delete(problemConfirmedTags).where(eq(problemConfirmedTags.problemId, problemId));
	if (tagKeys.length === 0) return;
	const keyList = sql.join(
		tagKeys.map((k) => sql`${k}`),
		sql`, `
	);
	const rows = await tx.execute<{ id: number }>(sql`
		WITH RECURSIVE ancestors AS (
			SELECT id, parent_id, 0 AS depth
			FROM algorithm_tags
			WHERE solvedac_key IN (${keyList})
			UNION ALL
			SELECT t.id, t.parent_id, a.depth + 1
			FROM algorithm_tags t
			JOIN ancestors a ON t.id = a.parent_id
			WHERE a.depth < ${MAX_TAG_DEPTH}
		)
		SELECT DISTINCT id FROM ancestors
	`);
	const ids = (rows as unknown as { id: number }[]).map((r) => r.id);
	if (ids.length === 0) return;
	await tx.insert(problemConfirmedTags).values(ids.map((tagId) => ({ problemId, tagId })));
}

/** tag_keys에 key를 가진 active 문제들의 확정 태그를 다시 계산한다. 반영한 문제 수를 돌려준다. */
export async function reapplyTagsForActiveProblems(key: string): Promise<number> {
	const rows = await db
		.select({ problemId: solvedacProblems.problemId })
		.from(solvedacProblems)
		.where(
			and(eq(solvedacProblems.state, "active"), sql`${key} = ANY(${solvedacProblems.tagKeys})`)
		);
	let applied = 0;
	for (const r of rows) {
		await db.transaction(async (tx) => {
			const [locked] = await tx
				.select({ state: solvedacProblems.state, tagKeys: solvedacProblems.tagKeys })
				.from(solvedacProblems)
				.where(eq(solvedacProblems.problemId, r.problemId))
				.for("update")
				.limit(1);
			if (!locked || locked.state !== "active") return;
			await applyMappedTags(tx, r.problemId, locked.tagKeys);
			applied++;
		});
	}
	return applied;
}

export async function mapSolvedacTagKey(key: string, tagId: number): Promise<void> {
	await db.transaction(async (tx) => {
		const [target] = await tx
			.select({ id: algorithmTags.id })
			.from(algorithmTags)
			.where(eq(algorithmTags.id, tagId))
			.for("update")
			.limit(1);
		if (!target) throw new Error("대상 태그를 찾을 수 없습니다.");
		await tx
			.update(algorithmTags)
			.set({ solvedacKey: null })
			.where(and(eq(algorithmTags.solvedacKey, key), ne(algorithmTags.id, tagId)));
		await tx.update(algorithmTags).set({ solvedacKey: key }).where(eq(algorithmTags.id, tagId));
	});
	await reapplyTagsForActiveProblems(key);
}

export async function unmapSolvedacTag(tagId: number): Promise<void> {
	const [row] = await db
		.select({ key: algorithmTags.solvedacKey })
		.from(algorithmTags)
		.where(eq(algorithmTags.id, tagId))
		.limit(1);
	if (!row?.key) return;
	await db.update(algorithmTags).set({ solvedacKey: null }).where(eq(algorithmTags.id, tagId));
	await reapplyTagsForActiveProblems(row.key);
}
