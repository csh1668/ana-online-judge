import Link from "next/link";
import type { CSSProperties } from "react";
import { UserTierBadge } from "@/components/tier/user-tier-badge";
import type { ExternalSite } from "@/db/schema";
import { styleFor } from "@/lib/external-sites/styles";
import { cn } from "@/lib/utils";

export type UserNameDisplayUser = {
	name: string;
	username: string;
	mainExternalSite: ExternalSite | null;
	mainExternalRating: number | null;
	aojRating: number | null;
	solvedacTier: number | null;
	solvedacRating: number | null;
};

export type UserNameDisplayProps = {
	user: UserNameDisplayUser;
	withLink?: boolean;
	className?: string;
};

export function UserNameDisplay({ user, withLink = false, className }: UserNameDisplayProps) {
	const style = user.mainExternalSite
		? styleFor(user.mainExternalSite, user.mainExternalRating)
		: null;
	const name = renderName(user.name, style, className);
	// 이름 목록에서는 solved.ac 연동 사용자만 티어 아이콘을 붙인다(AOJ 티어는 프로필 상단에만).
	const content =
		user.solvedacTier !== null ? (
			<span className="inline-flex items-center gap-1">
				<UserTierBadge
					aojRating={null}
					solvedacTier={user.solvedacTier}
					solvedacRating={user.solvedacRating}
					size="sm"
				/>
				{name}
			</span>
		) : (
			name
		);
	if (!withLink) return content;
	return (
		<Link href={`/profile/${user.username}`} className="hover:underline">
			{content}
		</Link>
	);
}

function renderName(name: string, style: ReturnType<typeof styleFor>, className?: string) {
	if (!style) {
		return <span className={className}>{name}</span>;
	}
	// Any linked external handle renders bold (decision: visual emphasis,
	// regardless of tier). Color/gradient/firstCharBlack still vary per tier.
	const css: CSSProperties = { fontWeight: 700 };
	if (style.gradient) {
		css.background = style.gradient;
		css.WebkitBackgroundClip = "text";
		css.backgroundClip = "text";
		css.color = "transparent";
	} else if (style.color) {
		css.color = style.color;
	}

	if (style.firstCharBlack && name.length > 0) {
		return (
			<span className={cn("inline", className)}>
				<span style={{ color: "#000", fontWeight: 700 }}>{name[0]}</span>
				<span style={css}>{name.slice(1)}</span>
			</span>
		);
	}
	return (
		<span className={className} style={css}>
			{name}
		</span>
	);
}
