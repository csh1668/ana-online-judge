import { SolvedacDot } from "@/components/tier/solvedac-dot";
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
			title="이 문제를 풀면 solved.ac의 풀이 진행 상황에 반영됩니다"
		>
			<TierBadge tier={tier} kind="problem" size={size} showTooltip={false} />
			<SolvedacDot />
		</span>
	);
}
