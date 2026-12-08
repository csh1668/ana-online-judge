import { SolvedacDot } from "@/components/tier/solvedac-dot";
import { TierBadge } from "@/components/tier/tier-badge";
import { solvedacProblemUrl } from "@/lib/solvedac/problem-url";
import { cn } from "@/lib/utils";

interface ProblemTierBadgeProps {
	tier: number;
	solvedacLinked: boolean;
	/** solved.ac가 레이팅을 주지 않는 연동 문제. 연동 문제일 때만 의미가 있다. */
	solvedacUnrated?: boolean;
	/** 연동 문제를 누르면 solved.ac 문제 페이지로 보낸다. 없으면 링크 없이 점만 붙인다. */
	problemId?: number;
	/** 저장된 solved.ac 문제 번호. 없으면 AOJ 번호 + 300000. */
	solvedacProblemId?: number | null;
	size: "sm" | "md";
}

const LINKED_TOOLTIP = "이 문제를 풀면 solved.ac의 풀이 진행 상황에 반영됩니다";
const UNRATED_TOOLTIP = `${LINKED_TOOLTIP}\nsolved.ac에서 레이팅을 주지 않는 문제입니다`;

/**
 * 문제 티어 배지. solved.ac 연동 문제는 오른쪽 아래에 5px 초록 점을 덧붙이고,
 * solved.ac가 레이팅을 주지 않는 문제면 점선 테두리 아이콘으로 바꾼다.
 */
export function ProblemTierBadge({
	tier,
	solvedacLinked,
	solvedacUnrated = false,
	problemId,
	solvedacProblemId = null,
	size,
}: ProblemTierBadgeProps) {
	if (!solvedacLinked) return <TierBadge tier={tier} kind="problem" size={size} />;
	const title = solvedacUnrated ? UNRATED_TOOLTIP : LINKED_TOOLTIP;
	const badge = (
		<>
			<TierBadge
				tier={tier}
				kind="problem"
				size={size}
				showTooltip={false}
				noRating={solvedacUnrated}
			/>
			<SolvedacDot />
		</>
	);
	const className = "relative inline-flex shrink-0 leading-none";
	if (problemId === undefined) {
		return (
			<span className={className} title={title}>
				{badge}
			</span>
		);
	}
	return (
		<a
			href={solvedacProblemUrl(problemId, solvedacProblemId)}
			target="_blank"
			rel="noopener noreferrer"
			className={cn(className, "cursor-pointer")}
			title={title}
		>
			{badge}
		</a>
	);
}
