import "server-only";

import { and, asc, count, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
	playgroundSessions,
	workshopDrafts,
	workshopGroupMembers,
	workshopProblemMembers,
	workshopProblems,
} from "@/db/schema";
import { removeGroupMember } from "@/lib/services/workshop-groups";
import { deleteWorkshopProblem } from "@/lib/services/workshop-problems";
import { deleteAllPlaygroundFiles, deleteAllWithPrefix } from "@/lib/storage/operations";
import { workshopDraftBase } from "@/lib/workshop/paths";

/**
 * 탈퇴 정리의 한 단계를 실행한다. 실패는 기록만 하고 넘어가 다음 단계가 계속 돌게 한다.
 * 각 단계는 다시 실행해도 안전하므로, 남은 작업은 재실행으로 마저 정리할 수 있다.
 */
export async function runWithdrawalStep(
	label: string,
	context: Record<string, unknown>,
	fn: () => Promise<unknown>
): Promise<void> {
	try {
		await fn();
	} catch (err) {
		console.error(`[withdrawal] ${label} failed`, { ...context, err });
	}
}

/**
 * 본인만 남은 그룹이면 본인 멤버십(그룹 + 그룹 문제)만 지우고 true를 반환한다.
 * 그룹 문제의 created_by는 그대로 둔다(사용자 행이 남으므로 FK 문제 없음).
 * 다른 멤버가 있으면 아무것도 하지 않고 false를 반환한다.
 */
async function leaveGroupIfSolo(groupId: number, userId: number): Promise<boolean> {
	return db.transaction(async (tx) => {
		const [{ others }] = await tx
			.select({ others: count() })
			.from(workshopGroupMembers)
			.where(
				and(eq(workshopGroupMembers.groupId, groupId), ne(workshopGroupMembers.userId, userId))
			);
		if (others > 0) return false;

		const groupProblemIds = tx
			.select({ id: workshopProblems.id })
			.from(workshopProblems)
			.where(eq(workshopProblems.groupId, groupId));
		await tx
			.delete(workshopProblemMembers)
			.where(
				and(
					eq(workshopProblemMembers.userId, userId),
					inArray(workshopProblemMembers.workshopProblemId, groupProblemIds)
				)
			);
		await tx
			.delete(workshopGroupMembers)
			.where(
				and(eq(workshopGroupMembers.groupId, groupId), eq(workshopGroupMembers.userId, userId))
			);
		return true;
	});
}

async function leaveWorkshopGroups(userId: number): Promise<void> {
	const memberships = await db
		.select({ groupId: workshopGroupMembers.groupId })
		.from(workshopGroupMembers)
		.where(eq(workshopGroupMembers.userId, userId));

	for (const { groupId } of memberships) {
		await runWithdrawalStep("leave workshop group", { userId, groupId }, async () => {
			const left = await leaveGroupIfSolo(groupId, userId);
			// 다른 멤버가 있으면 기존 로직대로 탈퇴(본인이 만든 그룹 문제는 다른 owner에게 이전).
			if (!left) await removeGroupMember(groupId, userId);
		});
	}
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** 본인 외 멤버 중 후계자. 기존 owner가 있으면 그 사람을, 없으면 가장 먼저 합류한 멤버를 고른다. */
async function pickSuccessor(tx: Tx, problemId: number, userId: number) {
	const [successor] = await tx
		.select({ userId: workshopProblemMembers.userId, role: workshopProblemMembers.role })
		.from(workshopProblemMembers)
		.where(
			and(
				eq(workshopProblemMembers.workshopProblemId, problemId),
				ne(workshopProblemMembers.userId, userId)
			)
		)
		.orderBy(
			desc(sql`${workshopProblemMembers.role} = 'owner'`),
			asc(workshopProblemMembers.createdAt),
			asc(workshopProblemMembers.id)
		)
		.limit(1);
	return successor;
}

/**
 * 다른 멤버가 있는 개인 문제에서 빠진다. 본인이 owner면 후계자(`pickSuccessor`)에게 owner와
 * created_by를 넘긴다. 다른 멤버가 없으면 아무것도 하지 않고 false를 반환한다.
 */
async function handOverPersonalProblem(problemId: number, userId: number): Promise<boolean> {
	return db.transaction(async (tx) => {
		const successor = await pickSuccessor(tx, problemId, userId);
		if (!successor) return false;

		const selfMembership = and(
			eq(workshopProblemMembers.workshopProblemId, problemId),
			eq(workshopProblemMembers.userId, userId)
		);
		const [self] = await tx
			.select({ role: workshopProblemMembers.role })
			.from(workshopProblemMembers)
			.where(selfMembership)
			.limit(1);

		if (self?.role === "owner") {
			if (successor.role !== "owner") {
				await tx
					.update(workshopProblemMembers)
					.set({ role: "owner" })
					.where(
						and(
							eq(workshopProblemMembers.workshopProblemId, problemId),
							eq(workshopProblemMembers.userId, successor.userId)
						)
					);
			}
			await tx
				.update(workshopProblems)
				.set({ createdBy: successor.userId, updatedAt: new Date() })
				.where(eq(workshopProblems.id, problemId));
		}

		await tx.delete(workshopProblemMembers).where(selfMembership);
		return true;
	});
}

/**
 * 혼자 쓰던 개인 문제를 MinIO 파일까지 지운다. deleteWorkshopProblem은 MinIO 실패를 삼키고
 * 행을 지우므로, 먼저 직접 지워 실패 시 throw → 행이 남아 재실행 때 다시 시도되게 한다.
 */
async function deleteSoloPersonalProblem(problemId: number, userId: number): Promise<void> {
	await deleteAllWithPrefix(`workshop/${problemId}/`);
	await deleteAllWithPrefix(`images/workshopProblems/${problemId}/`);
	await deleteWorkshopProblem(problemId, userId, true);
}

async function cleanupPersonalProblems(userId: number): Promise<void> {
	const rows = await db
		.select({ problemId: workshopProblemMembers.workshopProblemId })
		.from(workshopProblemMembers)
		.innerJoin(workshopProblems, eq(workshopProblems.id, workshopProblemMembers.workshopProblemId))
		.where(and(eq(workshopProblemMembers.userId, userId), isNull(workshopProblems.groupId)));

	for (const { problemId } of rows) {
		await runWithdrawalStep(
			"cleanup personal workshop problem",
			{ userId, problemId },
			async () => {
				const handedOver = await handOverPersonalProblem(problemId, userId);
				if (!handedOver) await deleteSoloPersonalProblem(problemId, userId);
			}
		);
	}
}

async function deleteOwnDrafts(userId: number): Promise<void> {
	const drafts = await db
		.select({ id: workshopDrafts.id, problemId: workshopDrafts.workshopProblemId })
		.from(workshopDrafts)
		.where(eq(workshopDrafts.userId, userId));

	for (const draft of drafts) {
		await runWithdrawalStep("delete workshop draft", { userId, draftId: draft.id }, async () => {
			// 객체를 먼저 지운다. 실패하면 행이 남아 재실행 때 다시 시도된다.
			await deleteAllWithPrefix(`${workshopDraftBase(draft.problemId, userId)}/`);
			// 하위 테이블(테스트케이스·리소스 등)은 cascade로 함께 지워진다.
			await db.delete(workshopDrafts).where(eq(workshopDrafts.id, draft.id));
		});
	}
}

export async function cleanupWorkshopForWithdrawnUser(userId: number): Promise<void> {
	await runWithdrawalStep("leave workshop groups", { userId }, () => leaveWorkshopGroups(userId));
	await runWithdrawalStep("cleanup personal workshop problems", { userId }, () =>
		cleanupPersonalProblems(userId)
	);
	await runWithdrawalStep("delete workshop drafts", { userId }, () => deleteOwnDrafts(userId));
}

export async function cleanupPlaygroundForWithdrawnUser(userId: number): Promise<void> {
	const sessions = await db
		.select({ id: playgroundSessions.id })
		.from(playgroundSessions)
		.where(eq(playgroundSessions.userId, userId));

	for (const session of sessions) {
		await runWithdrawalStep(
			"delete playground session",
			{ userId, sessionId: session.id },
			async () => {
				// 객체를 먼저 지운다. 실패하면 행이 남아 재실행 때 다시 시도된다.
				await deleteAllPlaygroundFiles(session.id);
				// playground_files는 cascade로 함께 지워진다.
				await db.delete(playgroundSessions).where(eq(playgroundSessions.id, session.id));
			}
		);
	}
}
