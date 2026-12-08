"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth-utils";
import { getRedisClient } from "@/lib/redis";
import { getSiteSetting } from "@/lib/services/settings";
import * as listSvc from "@/lib/services/solvedac-admin-list";
import { FEED_CURSOR_KEY } from "@/lib/services/solvedac-feed";
import * as statsSvc from "@/lib/services/solvedac-outbox";
import * as linkSvc from "@/lib/services/solvedac-problems";
import { snapshotAccount } from "@/lib/services/solvedac-reconcile";
import * as catalogSvc from "@/lib/services/solvedac-tag-catalog";
import * as tagSvc from "@/lib/services/solvedac-tags";
import { getLastRateLimitRemaining, RATE_REMAINING_KEY } from "@/lib/solvedac/client";
import { getSolvedacConfig, isSolvedacEnabled } from "@/lib/solvedac/config";

export type SolvedacAdminFilter = listSvc.SolvedacAdminFilter;
export type SolvedacAdminRow = listSvc.SolvedacAdminRow;
export type BulkLinkResult = linkSvc.BulkLinkResult;

export async function listSolvedacAdminProblemsAction(
	...args: Parameters<typeof listSvc.listSolvedacAdminProblems>
) {
	await requireAdmin();
	const [filter, paging] = args;
	return listSvc.listSolvedacAdminProblems(listSvc.sanitizeSolvedacAdminFilter(filter), paging);
}

export async function isSolvedacEnabledAction() {
	await requireAdmin();
	return isSolvedacEnabled();
}

export async function linkProblemsByIdsAction(ids: number[]) {
	const admin = await requireAdmin();
	const result = await linkSvc.linkProblems(ids, Number.parseInt(admin.id, 10));
	revalidatePath("/admin/solvedac");
	revalidatePath("/admin/problems");
	return result;
}

export async function linkProblemsByFilterAction(filter: SolvedacAdminFilter) {
	const admin = await requireAdmin();
	const ids = await listSvc.listSolvedacAdminProblemIds(
		listSvc.sanitizeSolvedacAdminFilter(filter)
	);
	const result = await linkSvc.linkProblems(ids, Number.parseInt(admin.id, 10));
	revalidatePath("/admin/solvedac");
	revalidatePath("/admin/problems");
	return result;
}

export async function unlinkProblemsByIdsAction(ids: number[]) {
	await requireAdmin();
	const result = await linkSvc.unlinkProblems(ids);
	revalidatePath("/admin/solvedac");
	revalidatePath("/admin/problems");
	return result;
}

export async function countSourcesForLinkAction(target: number[] | SolvedacAdminFilter) {
	await requireAdmin();
	const ids = Array.isArray(target)
		? target
		: await listSvc.listSolvedacAdminProblemIds(listSvc.sanitizeSolvedacAdminFilter(target));
	return listSvc.countProblemsWithSources(ids);
}

export type SolvedacStatus = {
	configured: boolean;
	webhookConfigured: boolean;
	pending: number;
	failed: number;
	byKind: Awaited<ReturnType<typeof statsSvc.getOutboxStats>>["byKind"];
	feedCursor: string | null;
	lastReconciledAt: string | null;
	rateRemaining: number | null;
	failedRows: Awaited<ReturnType<typeof statsSvc.listFailedOutbox>>;
};

const FAILED_LIST_LIMIT = 100;
const LAST_RECONCILED_KEY = "solvedac.last_reconciled_at";

async function readRateRemaining(): Promise<number | null> {
	try {
		const redis = await getRedisClient();
		const raw = await redis.get(RATE_REMAINING_KEY);
		const n = raw === null ? Number.NaN : Number(raw);
		return Number.isFinite(n) ? n : getLastRateLimitRemaining();
	} catch {
		return getLastRateLimitRemaining();
	}
}

export async function getSolvedacStatusAction(): Promise<SolvedacStatus> {
	await requireAdmin();
	const config = getSolvedacConfig();
	const [stats, failedRows, feedCursor, lastReconciledAt, rateRemaining] = await Promise.all([
		statsSvc.getOutboxStats(),
		statsSvc.listFailedOutbox(FAILED_LIST_LIMIT),
		getSiteSetting(FEED_CURSOR_KEY),
		getSiteSetting(LAST_RECONCILED_KEY),
		config ? readRateRemaining() : Promise.resolve(null),
	]);
	return {
		configured: config !== null,
		webhookConfigured: Boolean(config?.webhookSecret),
		pending: stats.pending,
		failed: stats.failed,
		byKind: stats.byKind,
		feedCursor,
		lastReconciledAt,
		rateRemaining,
		failedRows,
	};
}

export async function retryFailedOutboxAction(ids: number[]) {
	await requireAdmin();
	await statsSvc.retryFailedOutbox(ids.filter((id) => Number.isInteger(id)));
	revalidatePath("/admin/solvedac");
}

export async function listSolvedacTagMappingAction() {
	await requireAdmin();
	const [unmapped, mapped] = await Promise.all([
		tagSvc.listUnmappedSolvedacTagKeys(),
		tagSvc.listMappedSolvedacTags(),
	]);
	return { unmapped, mapped };
}

export async function mapSolvedacTagKeyAction(key: string, tagId: number) {
	await requireAdmin();
	await tagSvc.mapSolvedacTagKey(key, tagId);
	revalidatePath("/admin/solvedac");
}

export async function unmapSolvedacTagAction(tagId: number) {
	await requireAdmin();
	await tagSvc.unmapSolvedacTag(tagId);
	revalidatePath("/admin/solvedac");
}

export async function snapshotSolvedacAccountAction(username: string) {
	await requireAdmin();
	if (!isSolvedacEnabled()) return { ok: false as const, code: "NOT_CONFIGURED" };
	const name = username.trim();
	if (!name) return { ok: false as const, code: "USER_NOT_FOUND" };
	return snapshotAccount(name);
}

export type SolvedacCatalogTag = catalogSvc.SolvedacCatalogTag;
export type SolvedacTagCatalogResult =
	| { ok: true; tags: SolvedacCatalogTag[] }
	| { ok: false; reason: "NOT_CONFIGURED" | "FETCH_FAILED" };

export async function listSolvedacTagCatalogAction(): Promise<SolvedacTagCatalogResult> {
	await requireAdmin();
	if (!isSolvedacEnabled()) return { ok: false, reason: "NOT_CONFIGURED" };
	try {
		return { ok: true, tags: await catalogSvc.listSolvedacTagCatalog() };
	} catch {
		return { ok: false, reason: "FETCH_FAILED" };
	}
}

export async function refreshSolvedacTagCatalogAction() {
	await requireAdmin();
	await catalogSvc.refreshSolvedacTagCatalog();
	revalidatePath("/admin/solvedac");
}

export async function mapSuggestedSolvedacTagsAction(): Promise<{ count: number }> {
	await requireAdmin();
	const tags = await catalogSvc.listSolvedacTagCatalog();
	let count = 0;
	const usedTagIds = new Set<number>();
	for (const t of tags) {
		if (!t.suggestedTag || t.mappedTag || usedTagIds.has(t.suggestedTag.id)) continue;
		usedTagIds.add(t.suggestedTag.id);
		await tagSvc.mapSolvedacTagKey(t.key, t.suggestedTag.id);
		count++;
	}
	revalidatePath("/admin/solvedac");
	return { count };
}
