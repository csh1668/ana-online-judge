import { SolvedacDot } from "@/components/tier/solvedac-dot";
import { TierBadge } from "@/components/tier/tier-badge";
import { ratingToUserTier, tierLabel } from "@/lib/tier";

interface UserTierBadgeProps {
	/** AOJ 레이팅. 대회 전용 계정·비사용자 이름은 null. */
	aojRating: number | null;
	solvedacTier: number | null;
	solvedacRating: number | null;
	size: "sm" | "md";
}

/** 사용자 이름 왼쪽 티어 아이콘. solved.ac 연동 시 solved.ac 티어 + 초록 점, 아니면 AOJ 티어. */
export function UserTierBadge({
	aojRating,
	solvedacTier,
	solvedacRating,
	size,
}: UserTierBadgeProps) {
	if (solvedacTier !== null) {
		return (
			<span
				className="relative inline-flex shrink-0 leading-none"
				title={`solved.ac ${tierLabel(solvedacTier, "user")} · 레이팅 ${solvedacRating ?? 0}`}
			>
				<TierBadge tier={solvedacTier} kind="user" size={size} showTooltip={false} />
				<SolvedacDot />
			</span>
		);
	}
	if (aojRating === null) return null;
	const tier = ratingToUserTier(aojRating);
	return (
		<span
			className="inline-flex shrink-0 leading-none"
			title={`AOJ ${tierLabel(tier, "user")} · 레이팅 ${aojRating}`}
		>
			<TierBadge tier={tier} kind="user" size={size} showTooltip={false} />
		</span>
	);
}
