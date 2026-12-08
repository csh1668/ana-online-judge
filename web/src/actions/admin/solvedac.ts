"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth-utils";
import * as listSvc from "@/lib/services/solvedac-admin-list";
import * as linkSvc from "@/lib/services/solvedac-problems";
import { isSolvedacEnabled } from "@/lib/solvedac/config";

export type SolvedacAdminFilter = listSvc.SolvedacAdminFilter;
export type SolvedacAdminRow = listSvc.SolvedacAdminRow;
export type BulkLinkResult = linkSvc.BulkLinkResult;

export async function parseSolvedacAdminFilter(
	...args: Parameters<typeof listSvc.parseSolvedacAdminFilter>
) {
	return listSvc.parseSolvedacAdminFilter(...args);
}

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
