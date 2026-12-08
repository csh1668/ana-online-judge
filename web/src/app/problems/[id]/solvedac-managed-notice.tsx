import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { solvedacContributionsUrl } from "@/lib/solvedac/problem-url";

interface SolvedacManagedNoticeProps {
	problemId: number;
	solvedacProblemId: number | null;
}

export function SolvedacManagedNotice({
	problemId,
	solvedacProblemId,
}: SolvedacManagedNoticeProps) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>난이도</CardTitle>
				<CardAction>
					<Button asChild variant="outline" size="sm">
						<a
							href={solvedacContributionsUrl(problemId, solvedacProblemId)}
							target="_blank"
							rel="noopener noreferrer"
						>
							solved.ac에서 보기
							<ExternalLink className="size-3.5" />
						</a>
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent>
				<div className="rounded-[2px] bg-muted px-4 py-3 text-sm text-muted-foreground">
					이 문제의 난이도와 태그는 solved.ac에서 관리됩니다. 의견은 solved.ac에서 기여해 주세요.
				</div>
			</CardContent>
		</Card>
	);
}
