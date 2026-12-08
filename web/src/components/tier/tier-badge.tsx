import { type TierKind, tierIconFile, tierLabel } from "@/lib/tier";
import { cn } from "@/lib/utils";

interface TierBadgeProps {
	tier: number;
	kind: TierKind;
	size?: "sm" | "md";
	className?: string;
	showTooltip?: boolean;
	/** 문제 배지 전용: solved.ac가 레이팅을 주지 않는 문제면 점선 테두리 아이콘을 쓴다. */
	noRating?: boolean;
}

const SIZE_PX: Record<NonNullable<TierBadgeProps["size"]>, number> = {
	sm: 16,
	md: 24,
};

export function TierBadge({
	tier,
	kind,
	size = "sm",
	className,
	showTooltip = true,
	noRating = false,
}: TierBadgeProps) {
	const file = tierIconFile(tier, kind, noRating);
	const full = tierLabel(tier, kind);
	const px = SIZE_PX[size];

	return (
		// biome-ignore lint/performance/noImgElement: SVG 정적 자산이라 next/image 최적화 효과 없음
		<img
			src={`/tier-icons/${file}.svg`}
			alt={full}
			title={showTooltip ? full : undefined}
			width={px}
			height={px}
			className={cn("inline-block select-none", className)}
			draggable={false}
		/>
	);
}
