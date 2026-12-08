import { and, asc, count, desc, eq, gt, gte, lte, type SQL, sql } from "drizzle-orm";
import { db } from "@/db";
import {
	type ContestVisibility,
	contestParticipants,
	contestProblems,
	contests,
	type PostContestVisibility,
	problems,
	type ScoreboardType,
	solvedacProblems,
	submissions,
} from "@/db/schema";
import { col } from "@/lib/db-helpers";
import { solvedacLinkedSelect, solvedacUnratedSelect } from "@/lib/services/solvedac-problems";

type AdminContestsSort = "id" | "startTime";

export async function getContests(options?: {
	page?: number;
	limit?: number;
	search?: string;
	status?: "upcoming" | "running" | "finished";
	visibility?: ContestVisibility;
	sort?: AdminContestsSort;
	order?: "asc" | "desc";
}) {
	const page = options?.page ?? 1;
	const limit = options?.limit ?? 20;
	const offset = (page - 1) * limit;
	const sort = options?.sort ?? "startTime";
	const order = options?.order ?? "desc";

	const whereConditions: SQL[] = [];

	if (options?.search) {
		whereConditions.push(sql`${contests.title} ILIKE ${`%${options.search.trim()}%`}`);
	}
	if (options?.visibility) {
		whereConditions.push(eq(contests.visibility, options.visibility));
	}

	const now = new Date();
	if (options?.status === "upcoming") {
		whereConditions.push(gte(contests.startTime, now));
	} else if (options?.status === "running") {
		whereConditions.push(lte(contests.startTime, now));
		whereConditions.push(gte(contests.endTime, now));
	} else if (options?.status === "finished") {
		whereConditions.push(lte(contests.endTime, now));
	}

	const whereClause = whereConditions.length > 0 ? and(...whereConditions) : undefined;

	// 외부 ${contests.id} 는 col()로 감싸 prefix-stripping을 막는다.
	const participantCountSql = sql<number>`(
		SELECT COUNT(*)::int FROM contest_participants
		WHERE contest_participants.contest_id = ${col(contests, contests.id)}
	)`;
	const problemCountSql = sql<number>`(
		SELECT COUNT(*)::int FROM contest_problems
		WHERE contest_problems.contest_id = ${col(contests, contests.id)}
	)`;

	let orderBy: SQL;
	switch (sort) {
		case "id":
			orderBy = order === "asc" ? asc(contests.id) : desc(contests.id);
			break;
		default:
			orderBy = order === "asc" ? asc(contests.startTime) : desc(contests.startTime);
			break;
	}

	const [contestsList, totalResult] = await Promise.all([
		db
			.select({
				id: contests.id,
				title: contests.title,
				visibility: contests.visibility,
				scoreboardType: contests.scoreboardType,
				startTime: contests.startTime,
				endTime: contests.endTime,
				participantCount: participantCountSql.as("participant_count"),
				problemCount: problemCountSql.as("problem_count"),
			})
			.from(contests)
			.where(whereClause)
			.orderBy(orderBy)
			.limit(limit)
			.offset(offset),
		db.select({ count: count() }).from(contests).where(whereClause),
	]);

	return {
		contests: contestsList,
		total: totalResult[0].count,
	};
}

export async function getContestById(id: number) {
	const [contest] = await db.select().from(contests).where(eq(contests.id, id)).limit(1);
	if (!contest) {
		return null;
	}

	const contestProblemsList = await db
		.select({
			id: contestProblems.id,
			label: contestProblems.label,
			order: contestProblems.order,
			problem: {
				id: problems.id,
				title: problems.displayTitle,
				maxScore: problems.maxScore,
				problemType: problems.problemType,
				judgeAvailable: problems.judgeAvailable,
				languageRestricted: sql<boolean>`${problems.allowedLanguages} IS NOT NULL`,
				hasSubtasks: problems.hasSubtasks,
				useFullJudge: problems.useFullJudge,
				tier: problems.tier,
				solvedacLinked: solvedacLinkedSelect(),
				solvedacUnrated: solvedacUnratedSelect(),
			},
		})
		.from(contestProblems)
		.innerJoin(problems, eq(contestProblems.problemId, problems.id))
		.where(eq(contestProblems.contestId, id))
		.orderBy(contestProblems.order);

	return { ...contest, problems: contestProblemsList };
}

export async function createContest(data: {
	title: string;
	description?: string;
	startTime: Date;
	endTime: Date;
	freezeMinutes?: number | null;
	visibility?: ContestVisibility;
	scoreboardType?: ScoreboardType;
	postContestVisibility?: PostContestVisibility;
	penaltyMinutes?: number;
}) {
	if (!data.title || data.title.trim().length === 0) {
		throw new Error("대회 제목은 필수입니다");
	}
	if (data.title.length > 200) {
		throw new Error("대회 제목은 200자를 초과할 수 없습니다");
	}
	if (data.endTime <= data.startTime) {
		throw new Error("종료 시간은 시작 시간보다 이후여야 합니다");
	}
	if (data.freezeMinutes !== null && data.freezeMinutes !== undefined) {
		if (data.freezeMinutes < 0) {
			throw new Error("프리즈 시간은 0 이상이어야 합니다");
		}
		const durationMinutes = (data.endTime.getTime() - data.startTime.getTime()) / 60000;
		if (data.freezeMinutes > durationMinutes) {
			throw new Error("프리즈 시간은 대회 전체 시간을 초과할 수 없습니다");
		}
	}
	if (data.penaltyMinutes !== undefined && data.penaltyMinutes < 0) {
		throw new Error("패널티는 0 이상이어야 합니다");
	}

	const [contest] = await db
		.insert(contests)
		.values({
			title: data.title.trim(),
			description: data.description?.trim(),
			startTime: data.startTime,
			endTime: data.endTime,
			freezeMinutes: data.freezeMinutes ?? 60,
			visibility: data.visibility ?? "public",
			scoreboardType: data.scoreboardType ?? "basic",
			postContestVisibility: data.postContestVisibility ?? "public",
			penaltyMinutes: data.penaltyMinutes ?? 20,
		})
		.returning();

	return contest;
}

export async function updateContest(
	id: number,
	data: {
		title?: string;
		description?: string;
		startTime?: Date;
		endTime?: Date;
		freezeMinutes?: number | null;
		visibility?: ContestVisibility;
		scoreboardType?: ScoreboardType;
		postContestVisibility?: PostContestVisibility;
		penaltyMinutes?: number;
	}
) {
	if (data.title !== undefined) {
		if (data.title.trim().length === 0) {
			throw new Error("대회 제목은 비어있을 수 없습니다");
		}
		if (data.title.length > 200) {
			throw new Error("대회 제목은 200자를 초과할 수 없습니다");
		}
	}

	if (data.startTime && data.endTime) {
		if (data.endTime <= data.startTime) {
			throw new Error("종료 시간은 시작 시간보다 이후여야 합니다");
		}
	} else if (data.startTime || data.endTime) {
		const [existing] = await db.select().from(contests).where(eq(contests.id, id)).limit(1);
		if (!existing) {
			throw new Error("대회를 찾을 수 없습니다");
		}
		const startTime = data.startTime || existing.startTime;
		const endTime = data.endTime || existing.endTime;
		if (endTime <= startTime) {
			throw new Error("종료 시간은 시작 시간보다 이후여야 합니다");
		}
	}

	if (data.freezeMinutes !== null && data.freezeMinutes !== undefined && data.freezeMinutes < 0) {
		throw new Error("프리즈 시간은 0 이상이어야 합니다");
	}
	if (data.penaltyMinutes !== undefined && data.penaltyMinutes < 0) {
		throw new Error("패널티는 0 이상이어야 합니다");
	}

	if (data.endTime && data.endTime > new Date()) {
		const [linked] = await db
			.select({ problemId: solvedacProblems.problemId })
			.from(contestProblems)
			.innerJoin(solvedacProblems, eq(solvedacProblems.problemId, contestProblems.problemId))
			.where(and(eq(contestProblems.contestId, id), eq(solvedacProblems.state, "active")))
			.limit(1);
		if (linked) {
			throw new Error(
				"solved.ac 연동 문제는 끝나지 않은 대회에 넣을 수 없습니다. 먼저 연동을 해제해 주세요."
			);
		}
	}

	const updateData: typeof data = { ...data };
	if (updateData.title) {
		updateData.title = updateData.title.trim();
	}
	if (updateData.description) {
		updateData.description = updateData.description.trim();
	}

	const [updatedContest] = await db
		.update(contests)
		.set({ ...updateData, updatedAt: new Date() })
		.where(eq(contests.id, id))
		.returning();

	return updatedContest;
}

export async function deleteContest(id: number) {
	await db.delete(submissions).where(eq(submissions.contestId, id));
	await db.delete(contests).where(eq(contests.id, id));
	return { success: true };
}

export async function listActiveContestsForUser(userId: number) {
	const now = new Date();
	const rows = await db
		.select({ contest: contests })
		.from(contests)
		.innerJoin(
			contestParticipants,
			and(eq(contestParticipants.contestId, contests.id), eq(contestParticipants.userId, userId))
		)
		.where(gt(contests.endTime, now));

	const result: Array<{
		id: number;
		title: string;
		startTime: Date;
		endTime: Date;
		status: "upcoming" | "running";
		problems: Array<{ id: number; title: string; label: string }>;
	}> = [];

	for (const { contest } of rows) {
		const status = contest.startTime > now ? "upcoming" : "running";
		const problemRows =
			status === "upcoming"
				? []
				: await db
						.select({
							id: problems.id,
							title: problems.displayTitle,
							label: contestProblems.label,
						})
						.from(contestProblems)
						.innerJoin(problems, eq(problems.id, contestProblems.problemId))
						.where(eq(contestProblems.contestId, contest.id))
						.orderBy(asc(contestProblems.order));
		result.push({
			id: contest.id,
			title: contest.title,
			startTime: contest.startTime,
			endTime: contest.endTime,
			status,
			problems: problemRows,
		});
	}
	return { contests: result };
}
