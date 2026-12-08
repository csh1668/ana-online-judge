import { TierBadge } from "@/components/tier/tier-badge";

interface ProblemTierBadgeProps {
	tier: number;
	solvedacLinked: boolean;
	size: "sm" | "md";
}

/** 문제 티어 배지. solved.ac 연동 문제는 오른쪽 아래에 5px 초록 점을 덧붙인다. */
export function ProblemTierBadge({ tier, solvedacLinked, size }: ProblemTierBadgeProps) {
	if (!solvedacLinked) return <TierBadge tier={tier} kind="problem" size={size} />;
	return (
		<span
			className="relative inline-flex shrink-0 leading-none"
			title="solved.ac 연동 문제 · 난이도는 solved.ac 기준"
		>
			<TierBadge tier={tier} kind="problem" size={size} showTooltip={false} />
			<span
				aria-hidden="true"
				className="absolute right-[-2.5px] bottom-[-1px] size-[5px] rounded-full bg-solvedac ring-[1.5px] ring-background"
			/>
		</span>
	);
}
