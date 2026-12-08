"use client";

import { Settings } from "lucide-react";
import Link from "next/link";
import { UserTierBadge } from "@/components/tier/user-tier-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { UserNameDisplay } from "@/components/user-name-display";
import type { ExternalSite } from "@/db/schema";
import type { UserStats } from "@/lib/services/user-stats";
import { ConnectedHandlesCard } from "./connected-handles";

type ProfileUser = {
	id: number;
	username: string;
	name: string;
	bio: string | null;
	avatarUrl: string | null;
	aojRating: number | null;
	createdAt: Date;
	mainExternalSite: ExternalSite | null;
	mainExternalRating: number | null;
	solvedacHandle: string | null;
	solvedacTier: number | null;
	solvedacRating: number | null;
};

export function ProfileHeader({
	user,
	stats,
	isOwner,
	handles,
}: {
	user: ProfileUser;
	stats: UserStats;
	isOwner: boolean;
	handles: Array<{ provider: ExternalSite; handle: string; rating: number | null }>;
}) {
	const initials = user.name.slice(0, 2).toUpperCase();

	const joinDate = new Intl.DateTimeFormat("ko-KR", {
		year: "numeric",
		month: "long",
		day: "numeric",
	}).format(user.createdAt);

	return (
		<Card className="w-full">
			<CardContent className="flex flex-col sm:flex-row gap-6 p-6">
				<Avatar className="h-24 w-24 shrink-0">
					<AvatarImage src={user.avatarUrl ?? undefined} alt={user.username} />
					<AvatarFallback className="text-2xl">{initials}</AvatarFallback>
				</Avatar>

				<div className="flex-1 min-w-0 space-y-3">
					<div className="flex items-center gap-3">
						<UserTierBadge
							aojRating={user.aojRating}
							solvedacTier={user.solvedacTier}
							solvedacRating={user.solvedacRating}
							size="md"
						/>
						<h1 className="text-2xl font-bold">
							<UserNameDisplay
								user={{
									name: user.name,
									username: user.username,
									mainExternalSite: user.mainExternalSite,
									mainExternalRating: user.mainExternalRating,
									aojRating: null,
									solvedacTier: null,
									solvedacRating: null,
								}}
							/>
						</h1>
						{user.solvedacHandle !== null ? (
							<span className="text-sm text-muted-foreground">
								solved.ac {user.solvedacRating ?? 0}
							</span>
						) : (
							user.aojRating !== null && (
								<span className="text-sm text-muted-foreground">AOJ {user.aojRating}</span>
							)
						)}
						{isOwner && (
							<Button size="sm" variant="ghost" asChild>
								<Link href="/settings" aria-label="설정">
									<Settings className="h-4 w-4" />
								</Link>
							</Button>
						)}
					</div>
					{user.bio && <p className="text-muted-foreground">{user.bio}</p>}
					<p className="text-sm text-muted-foreground">{joinDate} 가입</p>

					<ConnectedHandlesCard
						handles={handles}
						solvedac={
							user.solvedacHandle === null
								? null
								: {
										handle: user.solvedacHandle,
										tier: user.solvedacTier,
										rating: user.solvedacRating,
									}
						}
					/>

					<div className="flex gap-6 pt-2">
						<div className="text-center">
							<div className="text-2xl font-bold">{stats.solvedCount}</div>
							<div className="text-sm text-muted-foreground">푼 문제</div>
						</div>
						<div className="text-center">
							<div className="text-2xl font-bold">{stats.submissionCount}</div>
							<div className="text-sm text-muted-foreground">제출</div>
						</div>
						<div className="text-center">
							<div className="text-2xl font-bold">{stats.acceptRate}%</div>
							<div className="text-sm text-muted-foreground">정답률</div>
						</div>
					</div>
				</div>
			</CardContent>
		</Card>
	);
}
