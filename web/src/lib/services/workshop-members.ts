import { and, asc, count, eq, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, workshopProblemMembers, workshopProblems } from "@/db/schema";

export type WorkshopMemberRow = {
	userId: number;
	username: string;
	name: string;
	role: "owner" | "member";
	createdAt: Date;
};

/**
 * List all members of a workshop problem, joined with user identity. Ordered
 * by creation time ASC so the original owner shows up first.
 */
export async function listMembers(workshopProblemId: number): Promise<WorkshopMemberRow[]> {
	const rows = await db
		.select({
			userId: workshopProblemMembers.userId,
			username: users.username,
			name: users.name,
			role: workshopProblemMembers.role,
			createdAt: workshopProblemMembers.createdAt,
		})
		.from(workshopProblemMembers)
		.innerJoin(users, eq(users.id, workshopProblemMembers.userId))
		.where(eq(workshopProblemMembers.workshopProblemId, workshopProblemId))
		.orderBy(asc(workshopProblemMembers.createdAt));
	return rows;
}

/**
 * If the workshop problem belongs to a group, direct manipulation of
 * `workshopProblemMembers` is not allowed — group membership is the source of
 * truth and member rows are sync'd via `workshop-groups.ts`.
 */
async function assertNotGroupProblem(workshopProblemId: number): Promise<void> {
	const [p] = await db
		.select({ groupId: workshopProblems.groupId })
		.from(workshopProblems)
		.where(eq(workshopProblems.id, workshopProblemId))
		.limit(1);
	if (!p) throw new Error("문제를 찾을 수 없습니다");
	if (p.groupId !== null) {
		throw new Error("그룹 문제의 멤버는 그룹에서 관리됩니다");
	}
}

/**
 * Add a new member to the workshop problem identified by username.
 *
 * Guards:
 * - Target user must exist.
 * - Target user must not already be a member of the problem.
 */
export async function addMember(
	workshopProblemId: number,
	username: string,
	role: "owner" | "member"
): Promise<void> {
	await assertNotGroupProblem(workshopProblemId);
	const trimmed = username.trim();
	if (!trimmed) throw new Error("사용자 아이디를 입력해주세요");

	const [target] = await db
		.select({ id: users.id })
		.from(users)
		.where(and(eq(users.username, trimmed), isNull(users.deletedAt)))
		.limit(1);
	if (!target) throw new Error("해당 사용자를 찾을 수 없습니다");

	const [existing] = await db
		.select({ id: workshopProblemMembers.id })
		.from(workshopProblemMembers)
		.where(
			and(
				eq(workshopProblemMembers.workshopProblemId, workshopProblemId),
				eq(workshopProblemMembers.userId, target.id)
			)
		)
		.limit(1);
	if (existing) throw new Error("이미 멤버입니다");

	await db.insert(workshopProblemMembers).values({ workshopProblemId, userId: target.id, role });
}

/**
 * Remove a member. If the target is currently an owner, ensure at least one
 * OTHER owner remains (last-owner protection).
 */
export async function removeMember(workshopProblemId: number, targetUserId: number): Promise<void> {
	await assertNotGroupProblem(workshopProblemId);

	await db.transaction(async (tx) => {
		await tx.execute(
			sql`SELECT id FROM workshop_problem_members WHERE workshop_problem_id = ${workshopProblemId} FOR UPDATE`
		);

		const [target] = await tx
			.select({ role: workshopProblemMembers.role })
			.from(workshopProblemMembers)
			.where(
				and(
					eq(workshopProblemMembers.workshopProblemId, workshopProblemId),
					eq(workshopProblemMembers.userId, targetUserId)
				)
			)
			.limit(1);
		if (!target) throw new Error("해당 멤버를 찾을 수 없습니다");

		if (target.role === "owner") {
			const [{ otherOwners }] = await tx
				.select({ otherOwners: count() })
				.from(workshopProblemMembers)
				.where(
					and(
						eq(workshopProblemMembers.workshopProblemId, workshopProblemId),
						eq(workshopProblemMembers.role, "owner"),
						ne(workshopProblemMembers.userId, targetUserId)
					)
				);
			if (otherOwners === 0) {
				throw new Error("마지막 소유자는 제거/강등할 수 없습니다");
			}
		}

		await tx
			.delete(workshopProblemMembers)
			.where(
				and(
					eq(workshopProblemMembers.workshopProblemId, workshopProblemId),
					eq(workshopProblemMembers.userId, targetUserId)
				)
			);
	});
}

/**
 * Change a member's role. If demoting an owner, ensure at least one OTHER
 * owner remains (last-owner protection).
 */
export async function changeMemberRole(
	workshopProblemId: number,
	targetUserId: number,
	newRole: "owner" | "member"
): Promise<void> {
	await assertNotGroupProblem(workshopProblemId);

	await db.transaction(async (tx) => {
		await tx.execute(
			sql`SELECT id FROM workshop_problem_members WHERE workshop_problem_id = ${workshopProblemId} FOR UPDATE`
		);

		const [target] = await tx
			.select({ role: workshopProblemMembers.role })
			.from(workshopProblemMembers)
			.where(
				and(
					eq(workshopProblemMembers.workshopProblemId, workshopProblemId),
					eq(workshopProblemMembers.userId, targetUserId)
				)
			)
			.limit(1);
		if (!target) throw new Error("해당 멤버를 찾을 수 없습니다");

		if (target.role === newRole) return; // no-op

		if (target.role === "owner" && newRole === "member") {
			const [{ otherOwners }] = await tx
				.select({ otherOwners: count() })
				.from(workshopProblemMembers)
				.where(
					and(
						eq(workshopProblemMembers.workshopProblemId, workshopProblemId),
						eq(workshopProblemMembers.role, "owner"),
						ne(workshopProblemMembers.userId, targetUserId)
					)
				);
			if (otherOwners === 0) {
				throw new Error("마지막 소유자는 제거/강등할 수 없습니다");
			}
		}

		await tx
			.update(workshopProblemMembers)
			.set({ role: newRole })
			.where(
				and(
					eq(workshopProblemMembers.workshopProblemId, workshopProblemId),
					eq(workshopProblemMembers.userId, targetUserId)
				)
			);
	});
}
