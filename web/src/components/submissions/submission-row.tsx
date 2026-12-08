"use client";

import { ChevronRight, Download } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import type { SubmissionListItem } from "@/actions/submissions";
import { SubmissionStatus } from "@/app/submissions/[id]/submission-status";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { ProblemTierBadge } from "@/components/tier/problem-tier-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SortableHeader } from "@/components/ui/sortable-header";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { UserNameDisplay } from "@/components/user-name-display";
import { formatDateTime } from "@/lib/format-date";
import type { CodeAccessDeniedReason } from "@/lib/submission-access";

const ACCESS_DENIED_LABELS: Record<CodeAccessDeniedReason, string> = {
	contest_running: "대회 진행 중인 제출",
	contest_submission: "대회 제출은 비공개",
	anonymous: "로그인 후 열람 가능",
	not_solved: "이 문제를 풀어야 열람 가능",
	private: "비공개 제출",
	not_yet_ac: "아직 만점이 아닌 제출",
	judging: "채점 중",
};

interface SubmissionRowProps {
	submission: SubmissionListItem;
	showDetail?: boolean;
	isAdmin?: boolean;
	currentUserId?: number | null;
	highlight?: boolean;
	/** 언어 id → 표시 라벨 (삭제·비활성 언어 포함). */
	languageLabels: Record<string, string>;
}

export function SubmissionRow({
	submission,
	showDetail = true,
	isAdmin = false,
	currentUserId = null,
	highlight = false,
	languageLabels,
}: SubmissionRowProps) {
	const handleDownload = () => {
		window.location.href = `/api/submissions/${submission.id}/download`;
	};

	const codeAccessAllowed = submission.codeAccess?.allowed ?? false;
	const canAccessDetail =
		isAdmin || (currentUserId !== null && submission.userId === currentUserId) || codeAccessAllowed;
	const deniedReason =
		submission.codeAccess && !submission.codeAccess.allowed ? submission.codeAccess.reason : null;
	const canDownload = canAccessDetail;

	return (
		<TableRow className={highlight ? "animate-highlight" : undefined}>
			<TableCell>
				{canAccessDetail ? (
					<Link
						href={`/submissions/${submission.id}`}
						className="font-mono text-primary hover:underline"
					>
						{submission.id}
					</Link>
				) : (
					<span
						className="font-mono text-muted-foreground/60"
						title={deniedReason ? ACCESS_DENIED_LABELS[deniedReason] : undefined}
					>
						{submission.id}
					</span>
				)}
			</TableCell>
			<TableCell className="font-medium">
				<div className="block truncate" title={submission.userName}>
					<UserNameDisplay
						user={{
							name: submission.userName,
							username: submission.userUsername,
							mainExternalSite: submission.userMainExternalSite,
							mainExternalRating: submission.userMainExternalRating,
							aojRating: submission.userAojRating,
							solvedacTier: submission.userSolvedacTier,
							solvedacRating: submission.userSolvedacRating,
						}}
						withLink
					/>
				</div>
			</TableCell>
			<TableCell>
				<div className="flex items-center gap-2 min-w-0">
					<ProblemTierBadge
						tier={submission.problemTier ?? 0}
						solvedacLinked={submission.problemSolvedacLinked}
						solvedacUnrated={submission.problemSolvedacUnrated}
						problemId={submission.problemId}
						size="sm"
					/>
					<Link
						href={
							submission.contestId && submission.contestProblemLabel
								? `/contests/${submission.contestId}/problems/${submission.contestProblemLabel}`
								: `/problems/${submission.problemId}`
						}
						className="hover:text-primary transition-colors truncate min-w-0"
						title={submission.problemTitle}
					>
						<MarkdownRenderer content={submission.problemTitle} inline />
					</Link>
					{!submission.problemIsPublic && (
						<Badge variant="secondary" className="text-xs shrink-0">
							비공개
						</Badge>
					)}
				</div>
			</TableCell>
			<TableCell>
				<SubmissionStatus
					submissionId={submission.id}
					initialVerdict={submission.verdict}
					score={submission.score ?? undefined}
					maxScore={submission.maxScore}
					useFullJudge={submission.problemUseFullJudge && submission.problemType !== "anigma"}
					passedTestcases={submission.passedTestcases}
					totalTestcases={submission.totalTestcases}
				/>
			</TableCell>
			<TableCell className="text-muted-foreground">
				{submission.anigmaTaskType
					? `ANIGMA (Task ${submission.anigmaTaskType})`
					: (languageLabels[submission.language] ?? submission.language)}
			</TableCell>
			<TableCell className="text-right tabular-nums text-muted-foreground">
				{submission.executionTime !== null ? `${submission.executionTime}ms` : "-"}
			</TableCell>
			<TableCell className="text-right tabular-nums text-muted-foreground">
				{submission.memoryUsed !== null ? `${submission.memoryUsed}KB` : "-"}
			</TableCell>
			<TableCell className="text-right tabular-nums text-muted-foreground">
				{submission.codeLength !== null ? `${submission.codeLength}B` : "-"}
			</TableCell>
			<TableCell className="text-muted-foreground text-sm">
				{formatDateTime(submission.createdAt)}
			</TableCell>
			{showDetail && (
				<TableCell className="text-right">
					<div className="flex items-center justify-end gap-2">
						{canDownload && (
							<Button
								variant="ghost"
								size="icon"
								className="h-8 w-8"
								onClick={handleDownload}
								title="파일 다운로드"
							>
								<Download className="h-4 w-4" />
							</Button>
						)}
						{canAccessDetail && (
							<Link
								href={`/submissions/${submission.id}`}
								className="inline-flex items-center justify-center text-muted-foreground hover:text-primary transition-colors"
							>
								<ChevronRight className="h-4 w-4" />
							</Link>
						)}
					</div>
				</TableCell>
			)}
		</TableRow>
	);
}

interface SubmissionTableHeaderProps {
	showDetail?: boolean;
	isAdmin?: boolean;
	canDownload?: boolean;
}

export function SubmissionTableHeader({
	showDetail = true,
	isAdmin: _isAdmin = false,
	canDownload = false,
}: SubmissionTableHeaderProps) {
	return (
		<TableRow>
			<TableHead className="w-[80px]">
				<Suspense fallback="#">
					<SortableHeader label="#" sortKey="id" />
				</Suspense>
			</TableHead>
			<TableHead className="w-[100px]">사용자</TableHead>
			<TableHead>문제</TableHead>
			<TableHead className="w-[150px]">결과</TableHead>
			<TableHead className="w-[130px]">언어</TableHead>
			<TableHead className="w-[90px] text-right">
				<Suspense fallback="시간">
					<SortableHeader label="시간" sortKey="executionTime" />
				</Suspense>
			</TableHead>
			<TableHead className="w-[100px] text-right">
				<Suspense fallback="메모리">
					<SortableHeader label="메모리" sortKey="memoryUsed" />
				</Suspense>
			</TableHead>
			<TableHead className="w-[80px] text-right">코드 길이</TableHead>
			<TableHead className="w-[150px]">
				<Suspense fallback="제출 시간">
					<SortableHeader label="제출 시간" sortKey="createdAt" />
				</Suspense>
			</TableHead>
			{showDetail && <TableHead className={canDownload ? "w-[100px]" : "w-[50px]"} />}
		</TableRow>
	);
}
