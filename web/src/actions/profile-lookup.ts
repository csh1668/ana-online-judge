"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

/** 사용자 번호로 아이디를 찾는다. solved.ac처럼 번호로 프로필을 여는 외부 링크용. */
export async function getUsernameByIdAction(id: number): Promise<string | null> {
	if (!Number.isSafeInteger(id) || id <= 0) return null;
	const [row] = await db
		.select({ username: users.username })
		.from(users)
		.where(eq(users.id, id))
		.limit(1);
	return row?.username ?? null;
}
