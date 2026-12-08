import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
	languages,
	problems,
	solvedacLinks,
	solvedacProblems,
	submissions,
	users,
} from "@/db/schema";
import { solvedacAccountIdFor } from "@/lib/solvedac/account-id";
import { getLastRateLimitRemaining, SolvedacError, solvedacClient } from "@/lib/solvedac/client";
import { computeStanding, type StandingRow } from "@/lib/solvedac/standing";
import type { ListPage, SolvedacStandingInput } from "@/lib/solvedac/types";
import { getSiteSetting, setSiteSetting } from "./settings";
import { enqueueOutbox } from "./solvedac-outbox";

export const ACCOUNT_OFFSET_KEY = "solvedac.reconcile_account_offset";
const DAILY_ACCOUNT_LIMIT = 200;
const RATE_LIMIT_FLOOR = 20;
const MAX_PAGES = 200;

type StandingResult = Omit<SolvedacStandingInput, "accountId" | "problemId" | "asOf">;

/** 남은 한도가 모자라 오늘 남은 비교를 멈춰야 할 때 던진다. */
export class ReconcileAbort extends Error {}

export function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null;
}

/** 목록 엔드포인트를 `next`를 따라 끝까지 읽는다. 한도가 모자라면 ReconcileAbort. */
export async function readAllPages(
	fetchPage: (after?: number) => Promise<ListPage<unknown>>
): Promise<unknown[]> {
	const out: unknown[] = [];
	let after: number | undefined;
	for (let i = 0; i < MAX_PAGES; i++) {
		const page = await fetchPage(after);
		if (!Array.isArray(page?.items)) {
			throw new SolvedacError("transient", "MALFORMED_RESPONSE", 200);
		}
		out.push(...page.items);
		const remaining = getLastRateLimitRemaining();
		if (remaining !== null && remaining < RATE_LIMIT_FLOOR) {
			throw new ReconcileAbort(`rate limit remaining ${remaining}`);
		}
		if (page.next === null) return out;
		after = page.next;
	}
	throw new SolvedacError("transient", "TOO_MANY_PAGES", 200);
}

export async function loadActiveProblems(): Promise<Map<number, number>> {
	const rows = await db
		.select({ id: problems.id, maxScore: problems.maxScore })
		.from(solvedacProblems)
		.innerJoin(problems, eq(problems.id, solvedacProblems.problemId))
		.where(eq(solvedacProblems.state, "active"));
	return new Map(rows.map((r) => [r.id, r.maxScore]));
}

/** 사용자의 active 문제별 기록을 한 번에 계산한다. 제출이 없는 문제는 빠진다. */
export async function computeUserStandings(
	userId: number,
	active: Map<number, number>
): Promise<Map<number, StandingResult>> {
	const result = new Map<number, StandingResult>();
	if (active.size === 0) return result;
	const rows = await db
		.select({
			problemId: submissions.problemId,
			score: submissions.score,
			verdict: submissions.verdict,
			createdAt: submissions.createdAt,
			languageFamily: languages.solvedacFamily,
			languageLabel: languages.label,
		})
		.from(submissions)
		.innerJoin(languages, eq(languages.id, submissions.language))
		.where(and(eq(submissions.userId, userId), inArray(submissions.problemId, [...active.keys()])));
	const byProblem = new Map<number, StandingRow[]>();
	for (const r of rows) {
		const list = byProblem.get(r.problemId) ?? [];
		list.push(r);
		byProblem.set(r.problemId, list);
	}
	for (const [problemId, list] of byProblem) {
		const standing = computeStanding(list, active.get(problemId) ?? 0);
		if (standing.score !== null) result.set(problemId, standing);
	}
	return result;
}

interface RemoteStanding {
	score: number | null;
	firstAcceptedAt: string | null;
	lastSubmittedAt: string | null;
}

function parseRemote(item: unknown): [number, RemoteStanding] | null {
	if (!isRecord(item)) return null;
	const problemId = Number(item.problemId);
	if (!Number.isInteger(problemId)) return null;
	const str = (v: unknown) => (typeof v === "string" ? v : null);
	return [
		problemId,
		{
			score: typeof item.score === "number" ? item.score : null,
			firstAcceptedAt: str(item.firstAcceptedAt),
			lastSubmittedAt: str(item.lastSubmittedAt),
		},
	];
}

function sameTime(a: string | null, b: string | null): boolean {
	if (a === null || b === null) return a === b;
	return new Date(a).getTime() === new Date(b).getTime();
}

function differs(local: StandingResult, remote: RemoteStanding | undefined): boolean {
	if (!remote) return true;
	return (
		local.score !== remote.score ||
		!sameTime(local.firstAcceptedAt, remote.firstAcceptedAt) ||
		!sameTime(local.lastSubmittedAt, remote.lastSubmittedAt)
	);
}

/** solved.ac가 모르는 계정(ACCOUNT_NOT_FOUND)은 기록이 없는 것으로 본다. */
async function readRemoteStandings(accountId: string): Promise<unknown[]> {
	try {
		return await readAllPages((after) => solvedacClient.listAccountStandings(accountId, after));
	} catch (e) {
		if (e instanceof SolvedacError && e.code === "ACCOUNT_NOT_FOUND") return [];
		throw e;
	}
}

async function reconcileOneAccount(
	userId: number,
	accountId: string,
	active: Map<number, number>
): Promise<number> {
	const items = await readRemoteStandings(accountId);
	const remote = new Map<number, RemoteStanding>();
	for (const item of items) {
		const parsed = parseRemote(item);
		if (parsed) remote.set(parsed[0], parsed[1]);
	}
	const asOf = new Date().toISOString();
	const local = await computeUserStandings(userId, active);
	let requeued = 0;
	for (const [problemId, standing] of local) {
		if (!differs(standing, remote.get(problemId))) continue;
		const payload: SolvedacStandingInput = {
			accountId,
			problemId: String(problemId),
			...standing,
			asOf,
		};
		await enqueueOutbox("standing", `standing:${userId}:${problemId}`, payload);
		requeued++;
	}
	return requeued;
}

type Candidate = { id: number; accountId: string };

/** 연동 계정(tier 0)을 먼저, 그다음 나머지(tier 1)를 (tier, id) 순으로 커서 뒤에서 가져온다. */
async function nextCandidates(cursorId: number): Promise<Candidate[]> {
	let cursorTier = 0;
	if (cursorId > 0) {
		const [link] = await db
			.select({ userId: solvedacLinks.userId })
			.from(solvedacLinks)
			.where(eq(solvedacLinks.userId, cursorId))
			.limit(1);
		cursorTier = link ? 0 : 1;
	}
	const tier = sql<number>`case when ${solvedacLinks.userId} is null then 1 else 0 end`;
	const rows = await db
		.select({ id: users.id })
		.from(users)
		.leftJoin(solvedacLinks, eq(solvedacLinks.userId, users.id))
		.where(
			sql`${users.contestId} is null
				and ${users.deletedAt} is null
				and (${tier} > ${cursorTier} or (${tier} = ${cursorTier} and ${users.id} > ${cursorId}))`
		)
		.orderBy(tier, users.id)
		.limit(DAILY_ACCOUNT_LIMIT);
	return rows.map((r) => ({ id: r.id, accountId: solvedacAccountIdFor(r.id) }));
}

/** 하루 분량의 계정 기록을 solved.ac와 비교한다. 중간에 멈춰도 진행한 곳까지 커서를 저장한다. */
export async function reconcileStandings(progress: {
	accountsChecked: number;
	standingsRequeued: number;
}): Promise<void> {
	const stored = Number(await getSiteSetting(ACCOUNT_OFFSET_KEY));
	let cursor = Number.isInteger(stored) && stored > 0 ? stored : 0;
	let batch = await nextCandidates(cursor);
	// 지난번이 딱 한 묶음이어서 이번 조회가 비면, 오늘 바로 처음부터 다시 시작한다.
	if (batch.length === 0 && cursor > 0) {
		cursor = 0;
		batch = await nextCandidates(0);
	}
	const active = await loadActiveProblems();
	let last = cursor;
	try {
		for (const c of batch) {
			try {
				progress.standingsRequeued += await reconcileOneAccount(c.id, c.accountId, active);
				progress.accountsChecked++;
			} catch (e) {
				if (e instanceof ReconcileAbort) throw e;
				if (e instanceof SolvedacError && e.kind === "rate_limited") throw e;
				// 한 계정의 오류가 이후 계정을 막지 않도록 기록하고 넘어간다.
				console.error(`[solvedac] reconcile standings failed for user ${c.id}:`, e);
			}
			last = c.id;
		}
		last = batch.length < DAILY_ACCOUNT_LIMIT ? 0 : last;
	} finally {
		await setSiteSetting(ACCOUNT_OFFSET_KEY, String(last));
	}
}
