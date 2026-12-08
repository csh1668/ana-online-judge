import { CheckCircle2, Download, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
	getActiveLanguageEditorInfos,
	getLanguageLabelMapAction,
} from "@/actions/languages/queries";
import { isProblemFavorited } from "@/actions/problem-favorites";
import { getProblemRanking, getProblemStats } from "@/actions/problem-stats";
import { getProblemVotesData } from "@/actions/problem-votes";
import { getProblemById, getProblemTestcaseCount } from "@/actions/problems";
import { getSolvedacProblemInfoAction } from "@/actions/solvedac";
import { getSubmissions, getUserProblemStatuses } from "@/actions/submissions";
import { auth } from "@/auth";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { FavoriteStarButton } from "@/components/problems/favorite-star-button";
import { LanguageSwitcherClient } from "@/components/problems/language-switcher-client";
import { ProblemTypeBadges } from "@/components/problems/problem-type-badges";
import { ProblemTierBadge } from "@/components/tier/problem-tier-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { LanguageCode } from "@/db/schema";
import { getProblemLayoutMode } from "@/lib/problem-layout-server";
import { resolveDisplay } from "@/lib/utils/translations";
import { ProblemDetailClient } from "./problem-detail-client";

interface Props {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ locale?: string }>;
}

const VALID_LOCALES: LanguageCode[] = ["ko", "en", "ja", "pl", "hr"];

function resolveLocale(locale: string | undefined): LanguageCode {
	return VALID_LOCALES.includes(locale as LanguageCode) ? (locale as LanguageCode) : "ko";
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
	const { id } = await params;
	const { locale } = await searchParams;
	const problem = await getProblemById(parseInt(id, 10));

	if (!problem) {
		return { title: "문제를 찾을 수 없음" };
	}

	const currentLocale = resolveLocale(locale);
	const display = resolveDisplay(problem.translations, currentLocale);

	return {
		title: display.title,
		description: `문제 ${problem.id}: ${display.title}`,
	};
}

export default async function ProblemDetailPage({ params, searchParams }: Props) {
	const { id } = await params;
	const { locale } = await searchParams;
	const problemId = parseInt(id, 10);
	const problem = await getProblemById(problemId);
	const session = await auth();
	const isAdmin = session?.user?.role === "admin";
	const currentUserId = session?.user?.id ? parseInt(session.user.id, 10) : null;

	if (!problem) {
		notFound();
	}

	const currentLocale = resolveLocale(locale);
	const display = resolveDisplay(problem.translations, currentLocale);

	// Parallel data fetch
	const [
		stats,
		mySubmissionsResult,
		allSubmissionsResult,
		rankingsResult,
		userStatus,
		votePanelData,
		solvedacInfo,
		testcaseCountResult,
		favorited,
		languageInfos,
		languageLabels,
	] = await Promise.all([
		getProblemStats(problemId),
		currentUserId
			? getSubmissions({
					problemId,
					userId: currentUserId,
					limit: 20,
					sort: "createdAt",
					order: "desc",
				})
			: Promise.resolve({ submissions: [], total: 0 }),
		getSubmissions({
			problemId,
			limit: 20,
			sort: "createdAt",
			order: "desc",
		}),
		getProblemRanking(problemId, {
			sortBy: "executionTime",
			page: 1,
			limit: 20,
		}),
		currentUserId ? getUserProblemStatuses([problemId], currentUserId) : Promise.resolve(new Map()),
		getProblemVotesData(problemId),
		getSolvedacProblemInfoAction(problemId),
		problem.useFullJudge ? getProblemTestcaseCount(problem.id) : Promise.resolve(0),
		currentUserId ? isProblemFavorited(problemId) : Promise.resolve(false),
		getActiveLanguageEditorInfos(),
		getLanguageLabelMapAction(),
	]);

	const totalTestcases = testcaseCountResult;

	const status = userStatus.get(problemId);
	const isSolved = status?.solved ?? false;
	const score = status?.score ?? null;

	// Problem header (server-rendered, passed as slot)
	const problemHeader = (
		<div>
			<div className="flex items-start justify-between gap-4">
				<div className="flex-1">
					<div className="flex items-center gap-2 text-muted-foreground mb-2">
						<span className="font-mono">#{problem.id}</span>
					</div>
					<div className="flex items-center gap-3">
						<ProblemTierBadge
							tier={problem.tier}
							solvedacLinked={solvedacInfo.managed}
							solvedacUnrated={solvedacInfo.givesNoRating}
							problemId={problem.id}
							solvedacProblemId={solvedacInfo.solvedacProblemId}
							size="md"
						/>
						<h1 className="text-2xl font-bold tracking-tight">
							<MarkdownRenderer content={display.title} inline />
						</h1>
						<ProblemTypeBadges
							type={problem.problemType}
							judgeAvailable={problem.judgeAvailable}
							languageRestricted={problem.allowedLanguages !== null}
							hasSubtasks={problem.hasSubtasks}
							useFullJudge={problem.useFullJudge}
						/>
						{isAdmin && !problem.isPublic && (
							<Badge variant="secondary" className="text-xs">
								비공개
							</Badge>
						)}
						{isSolved && (
							<div className="flex items-center gap-1">
								<CheckCircle2 className="h-5 w-5 text-(--verdict-accepted)" />
								{problem.problemType === "anigma" && score !== null && (
									<span className="text-sm font-medium text-(--verdict-accepted)">{score}점</span>
								)}
							</div>
						)}
						<LanguageSwitcherClient
							translations={problem.translations}
							currentLanguage={currentLocale}
						/>
					</div>
					{isAdmin && (
						<Button variant="ghost" size="icon" asChild>
							<Link href={`/admin/problems/${problem.id}`} aria-label="관리자 페이지">
								<Pencil className="h-4 w-4" />
							</Link>
						</Button>
					)}
				</div>
				<FavoriteStarButton
					problemId={problem.id}
					initialFavorited={favorited}
					isLoggedIn={currentUserId !== null}
				/>
			</div>
			{problem.problemType === "anigma" && problem.referenceCodePath && (
				<>
					<Separator className="my-4" />
					<div className="flex items-center justify-between p-4 border border-border rounded-[2px] bg-muted/40">
						<div>
							<p className="text-sm font-medium">문제 제공 코드 (Reference Code)</p>
							<p className="text-xs text-muted-foreground mt-1">
								ANIGMA 문제를 해결하기 위한 참조 코드를 다운로드하세요.
							</p>
						</div>
						<Button variant="outline" size="sm" asChild>
							<Link href={`/api/problems/${problem.id}/reference-code`}>
								<Download className="mr-2 h-4 w-4" />
								다운로드
							</Link>
						</Button>
					</div>
				</>
			)}
		</div>
	);

	const initialLayoutMode = await getProblemLayoutMode();

	return (
		<ProblemDetailClient
			initialLayoutMode={initialLayoutMode}
			problem={{
				id: problem.id,
				title: display.title,
				content: display.content,
				timeLimit: problem.timeLimit,
				memoryLimit: problem.memoryLimit,
				problemType: problem.problemType,
				judgeAvailable: problem.judgeAvailable,
				allowedLanguages: problem.allowedLanguages,
				isPublic: problem.isPublic,
				tier: problem.tier,
				tierUpdatedAt: problem.tierUpdatedAt,
				useFullJudge: problem.useFullJudge,
				passThreshold: problem.passThreshold,
				totalTestcases,
				judgePriority: problem.judgePriority,
			}}
			authors={problem.authors}
			reviewers={problem.reviewers}
			sources={problem.sources}
			stats={stats}
			mySubmissions={mySubmissionsResult.submissions}
			allSubmissions={allSubmissionsResult}
			rankings={rankingsResult}
			currentUserId={currentUserId}
			isAdmin={isAdmin}
			votePanelData={votePanelData}
			solvedacInfo={solvedacInfo}
			confirmedTags={votePanelData.confirmedTags}
			breadcrumbItems={[{ label: "문제", href: "/problems" }, { label: display.title }]}
			languages={languageInfos}
			languageLabels={languageLabels}
		>
			{problemHeader}
		</ProblemDetailClient>
	);
}
