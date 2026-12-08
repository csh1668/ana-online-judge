"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buildHeatmapGrid, kstDateString } from "@/lib/heatmap-grid";
import type { HeatmapData } from "@/lib/services/user-stats";

const CELL_SIZE = 13;
const CELL_GAP = 3;
const WEEKS = 53;
const DAYS = 7;
// 마지막 열에서 시작하는 월 라벨("10월")이 SVG 오른쪽 경계에서 잘리지 않도록 두는 여유 폭.
const MONTH_LABEL_OVERHANG = 12;

const LEVELS = [
	"var(--color-muted)",
	"hsl(142, 43%, 54%)",
	"hsl(142, 55%, 40%)",
	"hsl(142, 68%, 28%)",
];

function getLevel(count: number): number {
	if (count === 0) return 0;
	if (count === 1) return 1;
	if (count <= 3) return 2;
	return 3;
}

export function ProfileHeatmap({ data }: { data: HeatmapData }) {
	const [tooltip, setTooltip] = useState<{
		x: number;
		y: number;
		date: string;
		count: number;
	} | null>(null);

	const { cells, months } = useMemo(() => {
		const map = new Map(data.map((d) => [d.date, d.count]));
		// KST 기준 격자라 서버 렌더와 브라우저가 같은 칸·같은 날짜를 그린다.
		const grid = buildHeatmapGrid(kstDateString(new Date()), WEEKS);
		return {
			cells: grid.cells.map((c) => ({
				x: c.week * (CELL_SIZE + CELL_GAP),
				y: c.day * (CELL_SIZE + CELL_GAP),
				date: c.date,
				count: map.get(c.date) ?? 0,
			})),
			months: grid.months.map((m) => ({ label: m.label, x: m.week * (CELL_SIZE + CELL_GAP) })),
		};
	}, [data]);

	const svgWidth = WEEKS * (CELL_SIZE + CELL_GAP) + MONTH_LABEL_OVERHANG;
	const svgHeight = DAYS * (CELL_SIZE + CELL_GAP) + 20;

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-lg">풀이 히트맵</CardTitle>
			</CardHeader>
			<CardContent>
				<div className="overflow-x-auto">
					<svg
						width={svgWidth}
						height={svgHeight}
						className="block"
						role="img"
						aria-label="풀이 히트맵"
					>
						{months.map((m) => (
							<text
								key={`${m.label}-${m.x}`}
								x={m.x}
								y={12}
								className="fill-muted-foreground"
								fontSize={11}
							>
								{m.label}
							</text>
						))}
						{cells.map((cell) => (
							// biome-ignore lint/a11y/noStaticElementInteractions: SVG rect tooltip
							<rect
								key={cell.date}
								x={cell.x}
								y={cell.y + 18}
								width={CELL_SIZE}
								height={CELL_SIZE}
								rx={2}
								fill={LEVELS[getLevel(cell.count)]}
								className="cursor-pointer"
								onMouseEnter={(e) => {
									const rect = e.currentTarget.getBoundingClientRect();
									setTooltip({
										x: rect.left,
										y: rect.top,
										date: cell.date,
										count: cell.count,
									});
								}}
								onMouseLeave={() => setTooltip(null)}
							/>
						))}
					</svg>
				</div>
				{tooltip && (
					<div
						className="fixed z-50 px-2 py-1 text-xs rounded-[2px] bg-popover text-popover-foreground border shadow-md pointer-events-none"
						style={{ left: tooltip.x, top: tooltip.y - 30 }}
					>
						{tooltip.date}: {tooltip.count}문제 AC
					</div>
				)}
			</CardContent>
		</Card>
	);
}
