import Link from "next/link";
import { redirect } from "next/navigation";
import { getMyWithdrawalBlockersAction } from "@/actions/account";
import { getMainExternalSite, getUserByUsername, getUserHandles } from "@/actions/profile";
import { getMySolvedacLinkAction } from "@/actions/solvedac";
import { auth } from "@/auth";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AvatarUploader } from "./avatar-uploader";
import { ConnectedHandlesForm } from "./connected-handles-form";
import { ProfileForm } from "./profile-form";
import { SolvedacLinkRow } from "./solvedac-link-row";
import { VisibilityForm } from "./visibility-form";
import { WithdrawalSection } from "./withdrawal-section";

export const metadata = { title: "설정 — AOJ" };

type SearchParams = Promise<{ solvedac?: string | string[]; solvedac_error?: string | string[] }>;

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
	const sp = await searchParams;
	const session = await auth();
	const username = session?.user?.username;
	if (!username) redirect("/login");

	const user = await getUserByUsername(username);
	if (!user) redirect("/login");

	const [handles, mainExternalSite, solvedac, withdrawalBlockers] = await Promise.all([
		getUserHandles(user.id),
		getMainExternalSite(user.id),
		getMySolvedacLinkAction(),
		getMyWithdrawalBlockersAction(),
	]);
	// 대회 전용 계정과 가장 중에는 연동할 수 없으므로 행을 숨긴다.
	const showSolvedac =
		solvedac.enabled && !session?.user?.impersonator && !session?.user?.contestId;

	return (
		<PageShell width="narrow" breadcrumb={[{ label: "설정" }]}>
			<Card>
				<PageHeader title="설정" />
				<CardContent>
					<h3 className="text-sm font-semibold mb-3">프로필</h3>
					<AvatarUploader
						name={user.name}
						avatarUrl={user.avatarUrl}
						canEdit={!session?.user?.impersonator}
					/>
					<ProfileForm initial={{ name: user.name, bio: user.bio }} />
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>외부 연동</CardTitle>
				</CardHeader>
				<CardContent>
					{showSolvedac ? (
						<SolvedacLinkRow
							link={solvedac.link}
							linked={typeof sp.solvedac === "string" && sp.solvedac === "linked"}
							error={typeof sp.solvedac_error === "string" ? sp.solvedac_error : null}
						/>
					) : null}
					<ConnectedHandlesForm initialHandles={handles} initialMainSite={mainExternalSite} />
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>기본 제출 공개 설정</CardTitle>
				</CardHeader>
				<CardContent>
					<VisibilityForm initial={user.defaultSubmissionVisibility ?? "public"} />
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>연결된 앱</CardTitle>
					<CardDescription>외부 앱에서 발급된 API 토큰을 관리합니다</CardDescription>
				</CardHeader>
				<CardContent>
					<p className="text-sm text-muted-foreground mb-4">
						외부 앱에서 발급된 API 토큰을 확인하고 회수할 수 있습니다.
					</p>
					<Link href="/settings/devices">
						<Button variant="outline">관리</Button>
					</Link>
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>회원 탈퇴</CardTitle>
				</CardHeader>
				<CardContent>
					<WithdrawalSection
						blockers={withdrawalBlockers}
						impersonating={!!session?.user?.impersonator}
					/>
				</CardContent>
			</Card>
		</PageShell>
	);
}
