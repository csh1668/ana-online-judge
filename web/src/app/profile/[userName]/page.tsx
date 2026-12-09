import { Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLanguageLabelMapAction } from "@/actions/languages/queries";
import {
	getUserByUsername,
	getUserHandles,
	getUserHeatmap,
	getUserLanguageStats,
	getUserStats,
} from "@/actions/profile";
import { getSubmissions } from "@/actions/submissions";
import { PageShell } from "@/components/layout/page-shell";
import { ProfileProblemSetsSection } from "@/components/problem-sets/profile-problem-sets-section";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { WITHDRAWN_USER_NAME } from "@/lib/account/withdrawal-rules";
import { getSessionInfo } from "@/lib/auth-utils";
import { ImpersonateButton } from "./impersonate-button";
import { ProfileHeader } from "./profile-header";
import { ProfileHeatmap } from "./profile-heatmap";
import { ProfileLanguageChart } from "./profile-language-chart";
import { ProfileSubmissions } from "./profile-submissions";

export async function generateMetadata({ params }: { params: Promise<{ userName: string }> }) {
	const { userName } = await params;
	const user = await getUserByUsername(decodeURIComponent(userName));
	if (!user) return { title: "사용자를 찾을 수 없습니다" };
	if (user.deletedAt) return { title: `${WITHDRAWN_USER_NAME} — AOJ` };
	if (user.contestId !== null) {
		const { isAdmin } = await getSessionInfo();
		if (!isAdmin) return { title: "대회용 계정 — AOJ" };
	}
	return { title: `${user.name} — AOJ` };
}

export default async function ProfilePage({
	params,
	searchParams,
}: {
	params: Promise<{ userName: string }>;
	searchParams: Promise<{ page?: string }>;
}) {
	const { userName } = await params;
	const { page: pageStr } = await searchParams;
	const page = Math.max(1, Number.parseInt(pageStr ?? "1", 10) || 1);

	const user = await getUserByUsername(decodeURIComponent(userName));
	if (!user) notFound();

	if (user.deletedAt) {
		return (
			<PageShell breadcrumb={[{ label: "프로필" }, { label: WITHDRAWN_USER_NAME }]}>
				<EmptyState>탈퇴한 사용자입니다.</EmptyState>
			</PageShell>
		);
	}

	const { userId, isAdmin } = await getSessionInfo();
	const isOwner = userId === user.id;

	// 대회용 계정은 본인과 관리자 말고는 프로필을 볼 수 없다.
	if (user.contestId !== null && !isAdmin && !isOwner) {
		return (
			<PageShell breadcrumb={[{ label: "프로필" }, { label: "대회용 계정" }]}>
				<EmptyState>대회용 계정은 프로필을 공개하지 않습니다.</EmptyState>
			</PageShell>
		);
	}

	const [stats, heatmap, languageStats, submissionsData, handles, languageLabels] =
		await Promise.all([
			getUserStats(user.id),
			getUserHeatmap(user.id),
			getUserLanguageStats(user.id),
			getSubmissions({ userId: user.id, page, limit: 20, excludeContestSubmissions: true }),
			getUserHandles(user.id),
			getLanguageLabelMapAction(),
		]);

	return (
		<PageShell breadcrumb={[{ label: "프로필" }, { label: user.name }]}>
			<div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
				<div className="lg:col-span-2 flex relative">
					<ProfileHeader user={user} stats={stats} isOwner={isOwner} handles={handles} />
					{isAdmin && !isOwner && (
						<div className="absolute top-2 right-2 z-10 flex gap-1">
							<ImpersonateButton userId={user.id} username={user.username} />
							<Button variant="ghost" size="icon" asChild>
								<Link href="/admin/users" aria-label="관리자 페이지">
									<Pencil className="h-4 w-4" />
								</Link>
							</Button>
						</div>
					)}
					{isAdmin && isOwner && (
						<Button variant="ghost" size="icon" asChild className="absolute top-2 right-2 z-10">
							<Link href="/admin/users" aria-label="관리자 페이지">
								<Pencil className="h-4 w-4" />
							</Link>
						</Button>
					)}
				</div>
				<div className="flex">
					<ProfileLanguageChart data={languageStats} languageLabels={languageLabels} />
				</div>
			</div>

			<ProfileHeatmap data={heatmap} />

			<ProfileProblemSetsSection userId={user.id} isOwner={isOwner} />

			<ProfileSubmissions
				submissions={submissionsData.submissions}
				total={submissionsData.total}
				page={page}
				isAdmin={isAdmin}
				currentUserId={userId}
				languageLabels={languageLabels}
			/>
		</PageShell>
	);
}
