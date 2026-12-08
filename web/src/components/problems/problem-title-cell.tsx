import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { ProblemTypeBadges } from "@/components/problems/problem-type-badges";
import { ProblemTierBadge } from "@/components/tier/problem-tier-badge";
import { Badge } from "@/components/ui/badge";
import type { ProblemType } from "@/db/schema";

interface ProblemTitleCellProps {
	href?: string;
	/** 있으면 solved.ac 연동 배지를 누를 때 solved.ac 문제 페이지로 보낸다. */
	problemId?: number;
	title: string;
	problemType: ProblemType;
	judgeAvailable: boolean;
	languageRestricted: boolean;
	hasSubtasks?: boolean;
	useFullJudge?: boolean;
	isPublic?: boolean;
	isSolved?: boolean;
	score?: number | null;
	tier?: number; // 정수 티어. undefined면 Unrated(0)로 취급
	solvedacLinked?: boolean;
	solvedacUnrated?: boolean;
}

export function ProblemTitleCell({
	href,
	problemId,
	title,
	problemType,
	judgeAvailable,
	languageRestricted,
	hasSubtasks = false,
	useFullJudge = false,
	isPublic = true,
	isSolved = false,
	score = null,
	tier = 0,
	solvedacLinked = false,
	solvedacUnrated = false,
}: ProblemTitleCellProps) {
	return (
		<div className="flex items-center gap-2 min-w-0">
			<ProblemTierBadge
				tier={tier}
				solvedacLinked={solvedacLinked}
				solvedacUnrated={solvedacUnrated}
				problemId={problemId}
				size="sm"
			/>
			{href ? (
				<Link
					href={href}
					className="font-medium hover:text-primary transition-colors truncate min-w-0"
					title={title}
				>
					<MarkdownRenderer content={title} inline />
				</Link>
			) : (
				<span className="font-medium truncate min-w-0" title={title}>
					<MarkdownRenderer content={title} inline />
				</span>
			)}
			<div className="flex items-center gap-2 shrink-0">
				<ProblemTypeBadges
					type={problemType}
					judgeAvailable={judgeAvailable}
					languageRestricted={languageRestricted}
					hasSubtasks={hasSubtasks}
					useFullJudge={useFullJudge}
				/>
				{!isPublic && (
					<Badge variant="secondary" className="text-xs">
						비공개
					</Badge>
				)}
				{isSolved && (
					<div className="flex items-center gap-1">
						<CheckCircle2 className="h-4 w-4 text-(--verdict-accepted)" />
						{problemType === "anigma" && score !== null && (
							<span className="text-sm text-muted-foreground">{score}점</span>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
