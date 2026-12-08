"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import type { ProblemRankingItemWithAccess } from "@/actions/problem-stats";
import type { ProblemVotePanelData } from "@/actions/problem-votes";
import type { SubmissionListItem } from "@/actions/submissions";
import { SourcePath } from "@/components/sources/source-path";
import { Separator } from "@/components/ui/separator";
import { UserNameDisplay } from "@/components/user-name-display";
import type { ExternalSite, ProblemType } from "@/db/schema";
import { useProblemLayout } from "@/hooks/use-problem-layout";
import { JUDGE_PRIORITY_LABELS, type JudgePriority } from "@/lib/judge-priority";
import type { LanguageEditorInfo } from "@/lib/languages";
import type { ProblemLayoutMode } from "@/lib/problem-layout";
import type { TagWithPath } from "@/lib/services/algorithm-tags";
import type { ProblemStats } from "@/lib/services/problem-stats";
import { AllSubmissions } from "./all-submissions";
import { LayoutToggle } from "./layout-toggle";
import { MySubmissions } from "./my-submissions";
import type { ProblemDetailSections } from "./problem-detail-sections";
import { ProblemDetailSingle } from "./problem-detail-single";
import { ProblemDetailSplit } from "./problem-detail-split";
import { ProblemRanking } from "./problem-ranking";
import { ProblemStatsBar } from "./problem-stats-bar";
import { RejudgeHistoryPanel } from "./rejudge-history-panel";
import { SolvedacManagedNotice } from "./solvedac-managed-notice";
import { ProblemSubmitSection } from "./submit-section";
import { TagsRevealRow } from "./tags-reveal-row";
import { TierVotePanel } from "./tier-vote-panel";

interface ProblemDetailClientProps {
	problem: {
		id: number;
		title: string;
		content: string;
		timeLimit: number;
		memoryLimit: number;
		problemType: ProblemType;
		judgeAvailable: boolean;
		allowedLanguages: string[] | null;
		isPublic: boolean;
		tier: number;
		tierUpdatedAt: Date | null;
		useFullJudge?: boolean;
		passThreshold?: number | null;
		totalTestcases?: number;
		judgePriority: number;
	};
	authors: {
		name: string;
		username: string | null;
		mainExternalSite: ExternalSite | null;
		mainExternalRating: number | null;
		aojRating: number | null;
		solvedacTier: number | null;
		solvedacRating: number | null;
	}[];
	reviewers: {
		name: string;
		username: string | null;
		mainExternalSite: ExternalSite | null;
		mainExternalRating: number | null;
		aojRating: number | null;
		solvedacTier: number | null;
		solvedacRating: number | null;
	}[];
	sources: { problemNumber: string | null; segments: { id: number; name: string }[] }[];
	stats: ProblemStats;
	mySubmissions: SubmissionListItem[];
	allSubmissions: { submissions: SubmissionListItem[]; total: number };
	rankings: { rankings: ProblemRankingItemWithAccess[]; total: number };
	currentUserId: number | null;
	isAdmin: boolean;
	contestId?: number;
	votePanelData: ProblemVotePanelData;
	solvedacInfo: { managed: boolean; solvedacProblemId: number | null };
	confirmedTags: TagWithPath[];
	breadcrumbItems: { label: string; href?: string }[];
	/** 제출 가능한 활성 언어 (에디터 정보). */
	languages: LanguageEditorInfo[];
	/** 언어 id → 표시 라벨 (삭제·비활성 언어 포함, 과거 제출 표시용). */
	languageLabels: Record<string, string>;
	/** 쿠키에 저장된 단일/분할 보기. 서버가 읽어 넘겨 첫 화면부터 맞게 그린다. */
	initialLayoutMode: ProblemLayoutMode;
	children: React.ReactNode;
}

export function ProblemDetailClient({
	problem,
	authors,
	reviewers,
	sources,
	stats,
	mySubmissions,
	allSubmissions,
	rankings,
	currentUserId,
	isAdmin,
	contestId,
	votePanelData,
	solvedacInfo,
	confirmedTags,
	breadcrumbItems,
	languages,
	languageLabels,
	initialLayoutMode,
	children: problemHeaderSlot,
}: ProblemDetailClientProps) {
	const router = useRouter();
	const { mode, setMode, isNarrow } = useProblemLayout(initialLayoutMode);
	const [activeTab, setActiveTab] = useState("submit");
	const [highlightSubmissionId, setHighlightSubmissionId] = useState<number | null>(null);

	const handleSubmitSuccess = useCallback(
		(submissionId: number) => {
			if (mode === "split") {
				setActiveTab("my");
			}
			setHighlightSubmissionId(submissionId);
			setTimeout(() => setHighlightSubmissionId(null), 3000);
			window.dispatchEvent(new CustomEvent("scroll-to-my-submissions"));
			router.refresh();
		},
		[mode, router]
	);

	const submitSection = (
		<ProblemSubmitSection
			problemId={problem.id}
			problemType={problem.problemType}
			judgeAvailable={problem.judgeAvailable}
			allowedLanguages={problem.allowedLanguages}
			languages={languages}
			contestId={contestId}
			onSubmitSuccess={handleSubmitSuccess}
		/>
	);

	const mySubmissionsSection = (
		<MySubmissions
			problemId={problem.id}
			submissions={mySubmissions}
			highlightSubmissionId={highlightSubmissionId}
			currentUserId={currentUserId}
			isAdmin={isAdmin}
			languageLabels={languageLabels}
		/>
	);

	const allSubmissionsSection = (
		<AllSubmissions
			problemId={problem.id}
			initialSubmissions={allSubmissions.submissions}
			initialTotal={allSubmissions.total}
			currentUserId={currentUserId}
			isAdmin={isAdmin}
			contestId={contestId}
			languageLabels={languageLabels}
		/>
	);

	const rankingSection = (
		<ProblemRanking
			problemId={problem.id}
			initialRankings={rankings.rankings}
			initialTotal={rankings.total}
			currentUserId={currentUserId}
			contestId={contestId}
			useFullJudge={problem.useFullJudge ?? false}
			totalTestcases={problem.totalTestcases ?? 0}
			languageLabels={languageLabels}
		/>
	);

	const voteSection = solvedacInfo.managed ? (
		<SolvedacManagedNotice
			problemId={problem.id}
			solvedacProblemId={solvedacInfo.solvedacProblemId}
		/>
	) : (
		<TierVotePanel
			problemId={problem.id}
			currentTier={problem.tier}
			tierUpdatedAt={problem.tierUpdatedAt}
			data={votePanelData}
		/>
	);

	const rejudgeSection = <RejudgeHistoryPanel problemId={problem.id} />;

	const showFullJudgeNotice = Boolean(
		problem.useFullJudge && problem.passThreshold && problem.totalTestcases
	);
	const showJudgePriority = problem.judgePriority !== 0;
	const hasCredits =
		sources.length > 0 ||
		authors.length > 0 ||
		reviewers.length > 0 ||
		confirmedTags.length > 0 ||
		showFullJudgeNotice ||
		showJudgePriority;

	const staffLinks = (
		people: {
			name: string;
			username: string | null;
			mainExternalSite: ExternalSite | null;
			mainExternalRating: number | null;
			aojRating: number | null;
			solvedacTier: number | null;
			solvedacRating: number | null;
		}[]
	) =>
		people.map((p, i) => {
			// 외부 인사: username 없음 → 링크 없이 plain text
			if (p.username == null) {
				return (
					// biome-ignore lint/suspicious/noArrayIndexKey: 외부 인사는 식별자 없음
					<span key={`ext-${i}`}>
						{i > 0 && ", "}
						<span className="text-muted-foreground">{p.name}</span>
					</span>
				);
			}
			return (
				<span key={p.username}>
					{i > 0 && ", "}
					<UserNameDisplay
						user={{
							name: p.name,
							username: p.username,
							mainExternalSite: p.mainExternalSite,
							mainExternalRating: p.mainExternalRating,
							aojRating: p.aojRating,
							solvedacTier: p.solvedacTier,
							solvedacRating: p.solvedacRating,
						}}
						withLink
					/>
				</span>
			);
		});

	const creditsSection = hasCredits ? (
		<div className="mt-6">
			<Separator className="mb-4" />
			<dl className="space-y-2 text-sm">
				{sources.length > 0 && (
					<div className="flex gap-2">
						<dt className="text-muted-foreground shrink-0">출처</dt>
						<dd className="space-y-1">
							{sources.map((s, i) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: sources 는 순서가 안정적
								<div key={i}>
									<SourcePath
										segments={s.segments}
										leafLabel={s.problemNumber}
										variant="emphasized"
									/>
								</div>
							))}
						</dd>
					</div>
				)}
				{authors.length > 0 && (
					<div className="flex gap-2">
						<dt className="text-muted-foreground shrink-0">문제를 만든 사람</dt>
						<dd>{staffLinks(authors)}</dd>
					</div>
				)}
				{reviewers.length > 0 && (
					<div className="flex gap-2">
						<dt className="text-muted-foreground shrink-0">검수한 사람</dt>
						<dd>{staffLinks(reviewers)}</dd>
					</div>
				)}
				{showJudgePriority && (
					<div className="flex gap-2">
						<dt className="text-muted-foreground shrink-0">채점 우선순위</dt>
						<dd>{JUDGE_PRIORITY_LABELS[problem.judgePriority as JudgePriority]}</dd>
					</div>
				)}
				<TagsRevealRow tags={confirmedTags} autoReveal={votePanelData.canViewVotes} />
				{showFullJudgeNotice && (
					<div className="flex gap-2">
						<dd>
							{problem.totalTestcases}개의 테스트케이스 중{" "}
							<strong>{problem.passThreshold}개 이상</strong> 맞아야 정답으로 인정된다.
						</dd>
					</div>
				)}
			</dl>
		</div>
	) : null;

	const statsBar = (
		<ProblemStatsBar
			timeLimit={problem.timeLimit}
			memoryLimit={problem.memoryLimit}
			stats={stats}
		/>
	);

	const breadcrumbAside = <LayoutToggle mode={mode} setMode={setMode} isNarrow={isNarrow} />;
	const sections: ProblemDetailSections = {
		submit: submitSection,
		mySubmissions: mySubmissionsSection,
		ranking: rankingSection,
		vote: voteSection,
		allSubmissions: allSubmissionsSection,
		rejudge: rejudgeSection,
	};

	if (mode === "split") {
		return (
			<ProblemDetailSplit
				breadcrumbItems={breadcrumbItems}
				breadcrumbAside={breadcrumbAside}
				problemHeader={problemHeaderSlot}
				statsBar={statsBar}
				content={problem.content}
				creditsSection={creditsSection}
				sections={sections}
				isAdmin={isAdmin}
				activeTab={activeTab}
				onTabChange={setActiveTab}
			/>
		);
	}

	return (
		<ProblemDetailSingle
			breadcrumbItems={breadcrumbItems}
			breadcrumbAside={breadcrumbAside}
			problemHeader={problemHeaderSlot}
			statsBar={statsBar}
			content={problem.content}
			creditsSection={creditsSection}
			sections={sections}
			isAdmin={isAdmin}
		/>
	);
}
