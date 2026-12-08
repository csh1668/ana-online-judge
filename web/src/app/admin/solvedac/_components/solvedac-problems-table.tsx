"use client";

import Link from "next/link";
import { useSelection } from "@/components/admin/selection-context";
import { TierBadge } from "@/components/tier/tier-badge";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import type { ProblemType } from "@/db/schema";
import { formatDate } from "@/lib/format-date";
import type { SolvedacAdminRow } from "@/lib/services/solvedac-admin-list";
import { solvedacProblemUrl } from "@/lib/solvedac/problem-url";

const PROBLEM_TYPE_LABEL: Record<ProblemType, string> = {
	icpc: "ICPC",
	special_judge: "Special",
	anigma: "Anigma",
	interactive: "Interactive",
	two_step: "Two Step",
};

function StateBadge({ row }: { row: SolvedacAdminRow }) {
	if (row.refusedCode) {
		return (
			<Badge
				variant="outline"
				className="bg-(--verdict-wrong-bg) text-(--verdict-wrong) border-(--verdict-wrong)"
				title={row.refusedCode}
			>
				{row.refusedCode}
			</Badge>
		);
	}
	if (row.state === "active") return <Badge variant="default">연동됨</Badge>;
	if (row.state === "paused") return <Badge variant="secondary">일시 중단</Badge>;
	return <Badge variant="outline">미연동</Badge>;
}

export function SolvedacProblemsTable({ rows }: { rows: SolvedacAdminRow[] }) {
	const sel = useSelection();
	const pageIds = rows.map((r) => r.id);
	const allSelectedOnPage =
		sel.mode === "rows" && pageIds.length > 0 && pageIds.every((id) => sel.rowIds.has(id));
	const filterMode = sel.mode === "filter";

	return (
		<Table className="min-w-[1100px]">
			<TableHeader>
				<TableRow>
					<TableHead className="w-[40px]">
						<Checkbox
							checked={allSelectedOnPage}
							onCheckedChange={(v) => sel.togglePage(pageIds, v === true)}
							disabled={filterMode}
						/>
					</TableHead>
					<TableHead className="w-[80px]">#</TableHead>
					<TableHead>제목</TableHead>
					<TableHead className="w-[100px]">유형</TableHead>
					<TableHead className="w-[80px] text-right">출처</TableHead>
					<TableHead className="w-[130px]">연동 상태</TableHead>
					<TableHead className="w-[120px]">solved.ac 번호</TableHead>
					<TableHead className="w-[80px]">레벨</TableHead>
					<TableHead className="w-[120px]">연동일</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{rows.map((r) => (
					<TableRow key={r.id} data-selected={sel.rowIds.has(r.id) ? "true" : undefined}>
						<TableCell>
							<Checkbox
								checked={sel.rowIds.has(r.id)}
								onCheckedChange={(v) => sel.toggleRow(r.id, v === true)}
								disabled={filterMode}
							/>
						</TableCell>
						<TableCell className="font-mono">{r.id}</TableCell>
						<TableCell className="font-medium">
							<Link
								href={`/problems/${r.id}`}
								className="block truncate hover:underline"
								title={r.title}
							>
								{r.title}
							</Link>
						</TableCell>
						<TableCell>
							<Badge variant="outline">{PROBLEM_TYPE_LABEL[r.problemType]}</Badge>
						</TableCell>
						<TableCell className="text-right font-mono text-sm tabular-nums">
							{r.sourceCount}
						</TableCell>
						<TableCell>
							<StateBadge row={r} />
						</TableCell>
						<TableCell className="font-mono text-xs">
							{r.state === "active" || r.state === "paused" ? (
								<a
									href={solvedacProblemUrl(r.id, r.solvedacProblemId)}
									target="_blank"
									rel="noopener noreferrer"
									className="hover:underline"
								>
									{r.solvedacProblemId ?? "-"}
								</a>
							) : (
								"-"
							)}
						</TableCell>
						<TableCell>
							{r.level != null ? (
								<TierBadge tier={r.level} kind="problem" noRating={r.givesNoRating === true} />
							) : (
								"-"
							)}
						</TableCell>
						<TableCell className="text-muted-foreground text-xs">
							{r.linkedAt && r.state && r.state !== "removed" ? formatDate(r.linkedAt) : "-"}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}
