import { aliasedTable, and, eq, sql } from "drizzle-orm";
import { solvedacLinks, userExternalHandles, users } from "@/db/schema";

/**
 * 메인 핸들만 LEFT JOIN하기 위한 alias.
 * 호출자: `.leftJoin(userDisplayJoin.table, userDisplayJoin.on)`와
 * `.leftJoin(userDisplaySolvedacJoin.table, userDisplaySolvedacJoin.on)` 둘 다 필요하다.
 */
export const userDisplayHandle = aliasedTable(userExternalHandles, "main_handle");

export const userDisplayJoin = {
	table: userDisplayHandle,
	on: and(
		eq(userDisplayHandle.userId, users.id),
		eq(userDisplayHandle.provider, users.mainExternalSite)
	),
};

export const userDisplaySolvedacJoin = {
	table: solvedacLinks,
	on: eq(solvedacLinks.userId, users.id),
};

/** AOJ 레이팅. 대회 전용 계정은 NULL이라 티어 아이콘이 표시되지 않는다. */
export const userDisplayAojRating = sql<
	number | null
>`CASE WHEN ${users.contestId} IS NULL THEN COALESCE(${users.rating}, 0) END`;
