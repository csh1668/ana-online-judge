import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { solvedacLinks, solvedacProblems, users } from "@/db/schema";
import { acquireRedisLock, releaseRedisLock } from "@/lib/redis-lock";
import { SolvedacError, solvedacClient } from "@/lib/solvedac/client";
import { isSolvedacEnabled } from "@/lib/solvedac/config";
import { setSiteSetting } from "./settings";
import {
	deleteSolvedacLink,
	ensureSolvedacAccountId,
	findUserIdByAccountId,
	saveSolvedacLink,
} from "./solvedac-accounts";
import { requestFeedSync } from "./solvedac-feed";
import { enqueueProblemRemove, enqueueProblemUpsert } from "./solvedac-problems";
import {
	computeUserStandings,
	isRecord,
	loadActiveProblems,
	ReconcileAbort,
	readAllPages,
	reconcileStandings,
} from "./solvedac-reconcile-standings";

const LOCK_KEY = "solvedac:reconcile";
const LOCK_TTL_SEC = 3600;
const LAST_RECONCILED_KEY = "solvedac.last_reconciled_at";
const SNAPSHOT_LIMIT = 20_000;

export type ReconcileReport = {
	problemsRequeued: number;
	problemsRemoved: number;
	linksFixed: number;
	accountsChecked: number;
	standingsRequeued: number;
};

/** problemId -> removed 여부. */
async function readRemoteProblems(): Promise<Map<number, boolean>> {
	const items = await readAllPages((after) => solvedacClient.listProblems(after));
	const map = new Map<number, boolean>();
	for (const item of items) {
		if (!isRecord(item)) continue;
		const id = Number(item.problemId);
		if (Number.isInteger(id)) map.set(id, item.removed === true);
	}
	return map;
}

async function reconcileProblems(report: ReconcileReport): Promise<void> {
	const remote = await readRemoteProblems();
	const rows = await db
		.select({ id: solvedacProblems.problemId, state: solvedacProblems.state })
		.from(solvedacProblems);
	const activeIds = new Set(rows.filter((r) => r.state === "active").map((r) => r.id));
	for (const [id, removed] of remote) {
		if (removed || activeIds.has(id)) continue;
		await enqueueProblemRemove(id);
		report.problemsRemoved++;
	}
	for (const id of activeIds) {
		if (remote.get(id) !== false) report.problemsRequeued++;
		await enqueueProblemUpsert(id, { withStats: true });
	}
}

/** solved.ac 계정 목록에서 소문자 accountId -> 연동 handle(없으면 null). */
async function readRemoteLinks(): Promise<Map<string, string | null>> {
	const items = await readAllPages((after) => solvedacClient.listAccounts(after));
	const map = new Map<string, string | null>();
	for (const item of items) {
		if (!isRecord(item) || typeof item.accountId !== "string") continue;
		const linked = isRecord(item.linkedUser) ? item.linkedUser : null;
		map.set(
			item.accountId.toLowerCase(),
			typeof linked?.handle === "string" ? linked.handle : null
		);
	}
	return map;
}

async function reconcileLinks(report: ReconcileReport): Promise<void> {
	// 로컬 연동을 먼저 읽어 두면, 읽는 사이 새로 생긴 연동을 잘못 지우지 않는다.
	const localRows = await db
		.select({ userId: solvedacLinks.userId, accountId: users.solvedacAccountId })
		.from(solvedacLinks)
		.innerJoin(users, eq(users.id, solvedacLinks.userId));
	const remote = await readRemoteLinks();
	const localIds = new Set(localRows.map((r) => r.userId));
	for (const [accountId, handle] of remote) {
		if (!handle) continue;
		const userId = await findUserIdByAccountId(accountId);
		if (userId === null || localIds.has(userId)) continue;
		await saveSolvedacLink(userId, handle);
		report.linksFixed++;
	}
	for (const r of localRows) {
		if (!r.accountId || remote.get(r.accountId.toLowerCase())) continue;
		await deleteSolvedacLink(r.userId);
		report.linksFixed++;
	}
	if (report.linksFixed > 0) await requestFeedSync();
}

/** 한 단계를 실행한다. 한도 문제면 false(남은 단계 중단)를 돌려준다. */
async function runPhase(name: string, fn: () => Promise<void>): Promise<boolean> {
	try {
		await fn();
		return true;
	} catch (e) {
		if (e instanceof ReconcileAbort) {
			console.warn(`[solvedac] reconcile ${name} stopped: ${e.message}`);
			return false;
		}
		if (e instanceof SolvedacError && e.kind === "rate_limited") {
			console.warn(`[solvedac] reconcile ${name} rate limited (retry after ${e.retryAfterSec}s)`);
			return false;
		}
		console.error(`[solvedac] reconcile ${name} failed:`, e);
		return true;
	}
}

export async function runDailyReconcile(): Promise<ReconcileReport> {
	const report: ReconcileReport = {
		problemsRequeued: 0,
		problemsRemoved: 0,
		linksFixed: 0,
		accountsChecked: 0,
		standingsRequeued: 0,
	};
	if (!isSolvedacEnabled()) return report;
	const lock = await acquireRedisLock(LOCK_KEY, LOCK_TTL_SEC);
	if (!lock) return report;
	try {
		const phases: [string, () => Promise<void>][] = [
			["problems", () => reconcileProblems(report)],
			["links", () => reconcileLinks(report)],
			["standings", () => reconcileStandings(report)],
		];
		for (const [name, fn] of phases) {
			if (!(await runPhase(name, fn))) break;
		}
		await setSiteSetting(LAST_RECONCILED_KEY, new Date().toISOString());
		return report;
	} finally {
		await releaseRedisLock(lock).catch(() => {});
	}
}

export async function snapshotAccount(
	username: string
): Promise<{ ok: true; count: number } | { ok: false; code: string }> {
	const [user] = await db
		.select({ id: users.id })
		.from(users)
		.where(eq(users.username, username))
		.limit(1);
	if (!user) return { ok: false, code: "USER_NOT_FOUND" };
	const accountId = await ensureSolvedacAccountId(user.id);
	if (!accountId) return { ok: false, code: "NO_ACCOUNT" };
	const standings = [...(await computeUserStandings(user.id, await loadActiveProblems()))]
		.slice(0, SNAPSHOT_LIMIT)
		.map(([problemId, s]) => ({ problemId: String(problemId), ...s }));
	try {
		await solvedacClient.postSnapshot(accountId, {
			asOf: new Date().toISOString(),
			standings,
		});
	} catch (e) {
		if (e instanceof SolvedacError) return { ok: false, code: e.code };
		throw e;
	}
	return { ok: true, count: standings.length };
}
