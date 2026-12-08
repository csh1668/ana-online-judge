"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { retryFailedOutboxAction, type SolvedacStatus } from "@/actions/admin/solvedac";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";

export function FailedOutboxTable({ rows }: { rows: SolvedacStatus["failedRows"] }) {
	const router = useRouter();
	const [selected, setSelected] = useState<Set<number>>(new Set());
	const [busy, setBusy] = useState(false);
	const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

	const toggle = (id: number, on: boolean) =>
		setSelected((prev) => {
			const next = new Set(prev);
			if (on) next.add(id);
			else next.delete(id);
			return next;
		});

	const retry = async () => {
		if (busy || selected.size === 0) return;
		setBusy(true);
		try {
			await retryFailedOutboxAction([...selected]);
			toast.success(`${selected.size}건을 다시 전송 대기열에 넣었습니다.`);
			setSelected(new Set());
			router.refresh();
		} catch {
			toast.error("재시도 요청에 실패했습니다.");
		} finally {
			setBusy(false);
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>전송 실패 목록</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				{rows.length === 0 ? (
					<EmptyState>실패한 전송이 없습니다.</EmptyState>
				) : (
					<>
						<div className="flex items-center justify-between gap-2">
							<span className="text-sm text-muted-foreground">{selected.size}건 선택됨</span>
							<Button size="sm" onClick={retry} disabled={busy || selected.size === 0}>
								{busy ? "처리 중..." : "선택 재시도"}
							</Button>
						</div>
						<Table className="min-w-[900px]">
							<TableHeader>
								<TableRow>
									<TableHead className="w-[40px]">
										<Checkbox
											checked={allSelected}
											onCheckedChange={(v) =>
												setSelected(v === true ? new Set(rows.map((r) => r.id)) : new Set())
											}
										/>
									</TableHead>
									<TableHead className="w-[80px]">#</TableHead>
									<TableHead className="w-[160px]">종류</TableHead>
									<TableHead className="w-[200px]">대상</TableHead>
									<TableHead className="w-[80px] text-right">시도</TableHead>
									<TableHead>마지막 오류</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{rows.map((r) => (
									<TableRow key={r.id}>
										<TableCell>
											<Checkbox
												checked={selected.has(r.id)}
												onCheckedChange={(v) => toggle(r.id, v === true)}
											/>
										</TableCell>
										<TableCell className="font-mono">{r.id}</TableCell>
										<TableCell className="font-mono text-xs">{r.kind}</TableCell>
										<TableCell className="font-mono text-xs">
											<div className="block truncate" title={r.dedupKey}>
												{r.dedupKey}
											</div>
										</TableCell>
										<TableCell className="text-right font-mono tabular-nums">
											{r.attempts}
										</TableCell>
										<TableCell className="text-xs text-muted-foreground">
											<div className="block truncate" title={r.lastError ?? ""}>
												{r.lastError ?? "-"}
											</div>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</>
				)}
			</CardContent>
		</Card>
	);
}
