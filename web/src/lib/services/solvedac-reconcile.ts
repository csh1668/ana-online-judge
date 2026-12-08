import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { solvedacLinks, solvedacProblems, users } from "@/db/schema";
import { acquireRedisLock, releaseRedisLock } from "@/lib/redis-lock";
import { solvedacAccountIdFor, solvedacDisplayName } from "@/lib/solvedac/account-id";
import { SolvedacError, solvedacClient } from "@/lib/solvedac/client";
import { isSolvedacEnabled } from "@/lib/solvedac/config";
import { setSiteSetting } from "./settings";
import {
	deleteSolvedacLink,
	enqueueAccountUpsert,
	ensureSolvedacAccountId,
	findUserIdByAccountId,
	saveSolvedacLink,
	upsertSolvedacLinkFromFeed,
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
		.select({
			id: solvedacProblems.problemId,
			state: solvedacProblems.state,
			refusedCode: solvedacProblems.refusedCode,
		})
		.from(solvedacProblems);
	const activeRows = rows.filter((r) => r.state === "active");
	const activeIds = new Set(activeRows.map((r) => r.id));
	for (const [id, removed] of remote) {
		if (removed || activeIds.has(id)) continue;
		await enqueueProblemRemove(id);
		report.problemsRemoved++;
	}
	// 거절된 문제는 운영진 조치가 필요하므로 자동으로 다시 보내지 않는다(spec 4.4).
	for (const { id } of activeRows.filter((r) => r.refusedCode === null)) {
		if (remote.get(id) !== false) report.problemsRequeued++;
		await enqueueProblemUpsert(id, { withStats: true });
	}
}

type RemoteLink = {
	handle: string;
	tier: number | null;
	rating: number | null;
	displayName: string | null;
};

/** solved.ac 계정 목록에서 소문자 accountId -> 연동 정보(없으면 null). */
async function readRemoteLinks(): Promise<Map<string, RemoteLink | null>> {
	const items = await readAllPages((after) => solvedacClient.listAccounts(after));
	const map = new Map<string, RemoteLink | null>();
	for (const item of items) {
		if (!isRecord(item) || typeof item.accountId !== "string") continue;
		const l = isRecord(item.linkedUser) ? item.linkedUser : null;
		const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
		map.set(
			item.accountId.toLowerCase(),
			l && typeof l.handle === "string"
				? {
						handle: l.handle,
						tier: num(l.tier),
						rating: num(l.rating),
						displayName: typeof item.displayName === "string" ? item.displayName : null,
					}
				: null
		);
	}
	return map;
}

async function applyRemoteLink(userId: number, link: RemoteLink): Promise<void> {
	if (link.tier !== null && link.rating !== null) {
		await upsertSolvedacLinkFromFeed(userId, {
			handle: link.handle,
			tier: link.tier,
			rating: link.rating,
		});
	} else {
		await saveSolvedacLink(userId, link.handle);
	}
}

type LocalLink = {
	userId: number;
	accountId: string | null;
	handle: string;
	displayName: string | null;
};

/** 원격에 연동된 계정의 표시 이름이 기대값과 다르면 갱신을 적재한다. */
async function syncDisplayNames(
	localRows: LocalLink[],
	remote: Map<string, RemoteLink | null>
): Promise<void> {
	for (const r of localRows) {
		if (!r.accountId) continue;
		const link = remote.get(r.accountId.toLowerCase());
		if (!link || link.displayName === r.displayName) continue;
		try {
			await enqueueAccountUpsert(r.userId);
		} catch (e) {
			console.error("[solvedac] account upsert enqueue failed", { userId: r.userId, e });
		}
	}
}

/** 원격 목록이 비었거나 로컬 연동의 절반 넘게 지우려 하면 삭제를 건너뛴다. */
function deletionLooksSafe(total: number, toDelete: number, remoteSize: number): boolean {
	if (toDelete === 0) return true;
	if (remoteSize === 0) return false;
	return !(toDelete > 5 && toDelete * 2 > total);
}

async function reconcileLinks(report: ReconcileReport): Promise<void> {
	// 로컬 연동을 먼저 읽어 두면, 읽는 사이 새로 생긴 연동을 잘못 지우지 않는다.
	const localRows: LocalLink[] = (
		await db
			.select({
				userId: solvedacLinks.userId,
				contestId: users.contestId,
				handle: solvedacLinks.handle,
				username: users.username,
				name: users.name,
			})
			.from(solvedacLinks)
			.innerJoin(users, eq(users.id, solvedacLinks.userId))
	).map((r) => ({
		userId: r.userId,
		accountId: r.contestId == null ? solvedacAccountIdFor(r.userId) : null,
		handle: r.handle,
		displayName: solvedacDisplayName(r.username, r.name),
	}));
	const remote = await readRemoteLinks();
	const localById = new Map(localRows.map((r) => [r.userId, r]));
	for (const [accountId, link] of remote) {
		if (!link) continue;
		const userId = await findUserIdByAccountId(accountId);
		if (userId === null) continue;
		const local = localById.get(userId);
		if (local && local.handle === link.handle) continue;
		await applyRemoteLink(userId, link);
		report.linksFixed++;
	}
	await syncDisplayNames(localRows, remote);
	const stale = localRows.filter((r) => r.accountId && !remote.get(r.accountId.toLowerCase()));
	if (deletionLooksSafe(localRows.length, stale.length, remote.size)) {
		for (const r of stale) {
			await deleteSolvedacLink(r.userId);
			report.linksFixed++;
		}
	} else {
		console.error(
			`[solvedac] reconcile links: skipped deleting ${stale.length}/${localRows.length} local links (remote list ${remote.size})`
		);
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

/** 스냅샷은 solved.ac의 해당 계정 기록을 (active 문제 범위에서) 우리 계산 결과로 교체한다. */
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
	const computed = await computeUserStandings(user.id, await loadActiveProblems());
	if (computed.size > SNAPSHOT_LIMIT) return { ok: false, code: "SNAPSHOT_TOO_LARGE" };
	const standings = [...computed].map(([problemId, s]) => ({ problemId: String(problemId), ...s }));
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
