import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
	getSolvedacStatusAction,
	isSolvedacEnabledAction,
	listSolvedacAdminProblemsAction,
	listSolvedacTagCatalogAction,
	listSolvedacTagMappingAction,
} from "@/actions/admin/solvedac";
import { SelectionProvider } from "@/components/admin/selection-context";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PaginationLinks } from "@/components/ui/pagination-links";
import { parseSolvedacAdminFilter } from "@/lib/solvedac/admin-filter";
import { cn } from "@/lib/utils";
import { FailedOutboxTable } from "./_components/failed-outbox-table";
import { LinkShell } from "./_components/link-shell";
import { SnapshotForm } from "./_components/snapshot-form";
import { SolvedacProblemsTable } from "./_components/solvedac-problems-table";
import { SolvedacToolbar } from "./_components/solvedac-toolbar";
import { StatusSummary } from "./_components/status-summary";
import { TagCatalogSection } from "./_components/tag-catalog-section";
import { TagMappingTable } from "./_components/tag-mapping-table";

export const metadata: Metadata = {
	title: "solved.ac 연동",
};

const PAGE_SIZE = 50;
const TABS = [
	{ key: "problems", label: "연동 문제" },
	{ key: "tags", label: "태그" },
	{ key: "status", label: "상태" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

type SearchParams = {
	tab?: string;
	page?: string;
	q?: string;
	state?: string;
	problemType?: string;
	isPublic?: string;
	hasSource?: string;
};

const tabLinkClass = (active: boolean) =>
	cn(
		"inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium -mb-px border-b-[3px] transition-colors",
		active
			? "border-primary text-foreground font-semibold"
			: "border-transparent text-muted-foreground hover:text-foreground"
	);

async function ProblemsTab({ params }: { params: SearchParams }) {
	const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
	const filter = parseSolvedacAdminFilter(params);
	const { rows, total } = await listSolvedacAdminProblemsAction(filter, {
		page,
		limit: PAGE_SIZE,
	});

	const buildPageHref = (target: number) => {
		const sp = new URLSearchParams();
		sp.set("page", String(target));
		for (const k of ["q", "state", "problemType", "isPublic", "hasSource"] as const) {
			if (params[k]) sp.set(k, params[k]);
		}
		return `/admin/solvedac?${sp.toString()}`;
	};

	return (
		<>
			<Suspense>
				<SolvedacToolbar />
			</Suspense>
			<SelectionProvider>
				<LinkShell pageRowsCount={rows.length} totalCount={total} filter={filter} />
				<Card>
					<CardContent>
						{rows.length === 0 ? (
							<EmptyState>조건에 맞는 문제가 없습니다.</EmptyState>
						) : (
							<SolvedacProblemsTable rows={rows} />
						)}
					</CardContent>
				</Card>
			</SelectionProvider>
			<PaginationLinks
				currentPage={page}
				totalPages={Math.ceil(total / PAGE_SIZE)}
				buildHref={buildPageHref}
			/>
		</>
	);
}

async function TagsTab() {
	const [{ unmapped, mapped }, catalog] = await Promise.all([
		listSolvedacTagMappingAction(),
		listSolvedacTagCatalogAction(),
	]);
	return (
		<>
			<TagMappingTable unmapped={unmapped} mapped={mapped} />
			<TagCatalogSection catalog={catalog} />
		</>
	);
}

async function StatusTab() {
	const status = await getSolvedacStatusAction();
	return (
		<>
			<StatusSummary status={status} />
			<FailedOutboxTable rows={status.failedRows} />
			<SnapshotForm configured={status.configured} />
		</>
	);
}

export default async function AdminSolvedacPage({
	searchParams,
}: {
	searchParams: Promise<SearchParams>;
}) {
	const params = await searchParams;
	const tab: TabKey = TABS.some((t) => t.key === params.tab) ? (params.tab as TabKey) : "problems";
	const enabled = await isSolvedacEnabledAction();

	return (
		<PageShell
			width="fluid"
			breadcrumb={[{ label: "관리자", href: "/admin" }, { label: "solved.ac 연동" }]}
		>
			<Card>
				<PageHeader title="solved.ac 연동" description="solved.ac에 공개할 문제를 관리합니다." />
			</Card>

			{!enabled && (
				<Alert>
					<AlertDescription>
						solved.ac 자격 증명이 설정되지 않아 전송은 대기 중입니다.
					</AlertDescription>
				</Alert>
			)}

			<div className="flex items-stretch w-full border-b border-border">
				{TABS.map((t) => (
					<Link
						key={t.key}
						href={t.key === "problems" ? "/admin/solvedac" : `/admin/solvedac?tab=${t.key}`}
						className={tabLinkClass(tab === t.key)}
					>
						{t.label}
					</Link>
				))}
			</div>

			{tab === "problems" && <ProblemsTab params={params} />}
			{tab === "tags" && <TagsTab />}
			{tab === "status" && <StatusTab />}
		</PageShell>
	);
}
