import "server-only";

import { and, asc, eq, exists, isNull, like, ne, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
	notifications,
	problemFavorites,
	solvedacLinks,
	submissions,
	submissionViews,
	userApiTokens,
	userExternalHandles,
	users,
	workshopGroupMembers,
	workshopGroups,
} from "@/db/schema";
import {
	computeWithdrawalBlockers,
	viewerProfileLinkLikePattern,
	WITHDRAWN_USER_NAME,
	type WithdrawalBlocker,
	withdrawalBlockerMessage,
	withdrawnUsername,
} from "@/lib/account/withdrawal-rules";
import {
	cleanupPlaygroundForWithdrawnUser,
	cleanupWorkshopForWithdrawnUser,
	runWithdrawalStep,
} from "@/lib/services/account-withdrawal-workshop";
import { deleteUserAvatarObjects } from "@/lib/services/avatars";
import { enqueueAccountRemoval } from "@/lib/services/solvedac-accounts";
import { deleteOutbox } from "@/lib/services/solvedac-outbox";
import { solvedacAccountIdFor } from "@/lib/solvedac/account-id";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** 사용자에게 그대로 보여 줘도 되는, 의도적으로 던지는 탈퇴 오류. */
export class WithdrawalError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "WithdrawalError";
	}
}

const ALREADY_WITHDRAWN = "이미 탈퇴한 계정입니다.";
const USER_NOT_FOUND = "사용자를 찾을 수 없습니다.";

/**
 * 본인이 owner이고, 다른 owner가 없고, 다른 멤버가 1명 이상인 그룹의 이름.
 * (소유권 기준은 workshop_group_members.role이며 workshop_groups.created_by가 아니다.)
 */
async function findSoleOwnerGroupNames(userId: number): Promise<string[]> {
	const others = alias(workshopGroupMembers, "others");
	const otherMembers = (ownersOnly: boolean) =>
		db
			.select({ one: sql`1` })
			.from(others)
			.where(
				and(
					eq(others.groupId, workshopGroupMembers.groupId),
					ne(others.userId, userId),
					ownersOnly ? eq(others.role, "owner") : undefined
				)
			);

	const rows = await db
		.select({ name: workshopGroups.name })
		.from(workshopGroupMembers)
		.innerJoin(workshopGroups, eq(workshopGroups.id, workshopGroupMembers.groupId))
		.where(
			and(
				eq(workshopGroupMembers.userId, userId),
				eq(workshopGroupMembers.role, "owner"),
				notExists(otherMembers(true)),
				exists(otherMembers(false))
			)
		)
		.orderBy(asc(workshopGroups.name));
	return rows.map((r) => r.name);
}

export async function getWithdrawalBlockers(userId: number): Promise<WithdrawalBlocker[]> {
	const [user] = await db
		.select({ role: users.role, contestId: users.contestId })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1);
	if (!user) throw new WithdrawalError(USER_NOT_FOUND);

	const soleOwnerGroupNames = await findSoleOwnerGroupNames(userId);
	return computeWithdrawalBlockers({
		role: user.role,
		contestId: user.contestId,
		soleOwnerGroupNames,
	});
}

/** 아바타 정리. 지금은 외부 URL만 저장하므로 값만 비운다. */
async function clearAvatar(tx: Tx, userId: number): Promise<void> {
	// 아바타 파일 업로드가 생기면 여기서 MinIO 객체 삭제를 더한다.
	await tx.update(users).set({ avatarUrl: null }).where(eq(users.id, userId));
}

async function anonymizeUser(userId: number): Promise<void> {
	await db.transaction(async (tx) => {
		const now = new Date();
		// 덮어쓰기 전에 원래 아이디를 읽는다(다른 사용자 알림 본문 정리용). 행을 잠가 동시 요청을 줄 세운다.
		const [current] = await tx
			.select({ username: users.username })
			.from(users)
			.where(and(eq(users.id, userId), isNull(users.deletedAt)))
			.for("update");
		if (!current) throw new WithdrawalError(ALREADY_WITHDRAWN);

		// deleted_at IS NULL 조건으로 동시 요청이 두 번 익명화하지 않게 한다.
		const updated = await tx
			.update(users)
			.set({
				username: withdrawnUsername(userId),
				name: WITHDRAWN_USER_NAME,
				email: null,
				password: null,
				authId: null,
				authProvider: null,
				bio: null,
				mainExternalSite: null,
				isActive: false,
				deletedAt: now,
				defaultSubmissionVisibility: "private",
				updatedAt: now,
			})
			.where(and(eq(users.id, userId), isNull(users.deletedAt)))
			.returning({ id: users.id });
		if (updated.length === 0) throw new WithdrawalError(ALREADY_WITHDRAWN);

		await clearAvatar(tx, userId);
		await tx
			.update(submissions)
			.set({ visibility: "private" })
			.where(eq(submissions.userId, userId));

		await tx.delete(userExternalHandles).where(eq(userExternalHandles.userId, userId));
		await tx.delete(userApiTokens).where(eq(userApiTokens.userId, userId));
		await tx.delete(notifications).where(eq(notifications.userId, userId));
		// 다른 사용자가 받은 "제출 열람" 알림 본문에는 탈퇴자의 이름·아이디가 들어 있다.
		// 이름은 바뀔 수 있으므로 바뀌지 않는 아이디(프로필 링크)로 찾아 지운다.
		await tx
			.delete(notifications)
			.where(
				and(
					eq(notifications.type, "submission_viewed"),
					like(notifications.body, viewerProfileLinkLikePattern(current.username))
				)
			);
		await tx.delete(solvedacLinks).where(eq(solvedacLinks.userId, userId));
		await tx.delete(problemFavorites).where(eq(problemFavorites.userId, userId));
		await tx.delete(submissionViews).where(eq(submissionViews.viewerId, userId));
	});
}

/**
 * 탈퇴자의 외부 전송 기록·창작마당·플레이그라운드·프로필 사진 파일을 정리한다. 다시 실행해도 안전하다.
 * 각 단계의 실패는 기록만 하고 다음 단계로 넘어간다(탈퇴 자체는 이미 성립).
 * 활성 계정의 작업물을 실수로 지우지 않도록 탈퇴 처리된 계정에서만 동작한다.
 */
export async function cleanupWithdrawnUserData(userId: number): Promise<void> {
	const [user] = await db
		.select({ deletedAt: users.deletedAt })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1);
	if (!user?.deletedAt) {
		throw new Error("탈퇴 처리되지 않은 계정은 정리할 수 없습니다.");
	}

	await runWithdrawalStep("solved.ac account removal", { userId }, async () => {
		// 기존 deleteUser와 같은 순서: 삭제 표시를 먼저 남기고 남은 standing 기록을 지운다.
		await enqueueAccountRemoval(solvedacAccountIdFor(userId), userId);
		await deleteOutbox("standing", `standing:${userId}:%`);
	});
	await runWithdrawalStep("workshop cleanup", { userId }, () =>
		cleanupWorkshopForWithdrawnUser(userId)
	);
	await runWithdrawalStep("playground cleanup", { userId }, () =>
		cleanupPlaygroundForWithdrawnUser(userId)
	);
	await runWithdrawalStep("avatar cleanup", { userId }, () => deleteUserAvatarObjects(userId));
}

export async function withdrawUser(userId: number): Promise<void> {
	const blockers = await getWithdrawalBlockers(userId);
	if (blockers.length > 0) throw new WithdrawalError(withdrawalBlockerMessage(blockers[0]));

	const [user] = await db
		.select({ deletedAt: users.deletedAt })
		.from(users)
		.where(eq(users.id, userId))
		.limit(1);
	if (!user) throw new WithdrawalError(USER_NOT_FOUND);
	if (user.deletedAt) throw new WithdrawalError(ALREADY_WITHDRAWN);

	await anonymizeUser(userId);
	// 익명화가 커밋되면 탈퇴는 성립한다. 정리 실패는 기록만 하고 호출자에게 알리지 않는다.
	try {
		await cleanupWithdrawnUserData(userId);
	} catch (err) {
		console.error("[withdrawal] cleanup failed", { userId, err });
	}
}
