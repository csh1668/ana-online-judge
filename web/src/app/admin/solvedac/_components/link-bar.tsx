"use client";

import { useSelection } from "@/components/admin/selection-context";
import { Button } from "@/components/ui/button";

export function LinkBar({
	pageRowsCount,
	totalCount,
	onLinkSelected,
	onLinkFilter,
	onUnlinkSelected,
}: {
	pageRowsCount: number;
	totalCount: number;
	onLinkSelected: () => void;
	onLinkFilter: () => void;
	onUnlinkSelected: () => void;
}) {
	const sel = useSelection();
	const rowsMode = sel.mode === "rows" && sel.rowIds.size > 0;
	const filterMode = sel.mode === "filter";

	return (
		<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
			<div className="text-sm text-muted-foreground">
				{filterMode
					? `필터에 일치하는 전체 ${totalCount}건이 선택됨.`
					: rowsMode
						? `${sel.rowIds.size}건 선택됨.`
						: `이 페이지: ${pageRowsCount}건`}
				{rowsMode && (
					<>
						{" · "}
						<button
							type="button"
							className="text-primary hover:underline"
							onClick={() => sel.switchToFilterMode()}
						>
							필터에 일치하는 전체 {totalCount}건 선택
						</button>
					</>
				)}
				{filterMode && (
					<>
						{" · "}
						<button
							type="button"
							className="text-muted-foreground hover:underline"
							onClick={() => sel.clear()}
						>
							선택 해제
						</button>
					</>
				)}
			</div>
			<div className="flex items-center gap-2">
				<Button variant="default" size="sm" disabled={!rowsMode} onClick={onLinkSelected}>
					선택 항목 연동 ({sel.rowIds.size})
				</Button>
				<Button variant="outline" size="sm" disabled={totalCount === 0} onClick={onLinkFilter}>
					필터 결과 전체 연동 ({totalCount})
				</Button>
				<Button variant="destructive" size="sm" disabled={!rowsMode} onClick={onUnlinkSelected}>
					선택 항목 연동 해제 ({sel.rowIds.size})
				</Button>
			</div>
		</div>
	);
}
