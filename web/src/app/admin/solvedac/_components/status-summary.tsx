import type { SolvedacStatus } from "@/actions/admin/solvedac";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format-date";

const KIND_LABEL: Record<keyof SolvedacStatus["byKind"], string> = {
	problem_upsert: "문제 등록·수정",
	problem_remove: "문제 해제",
	standing: "풀이 현황",
	account_remove: "계정 연동 해제",
	account_upsert: "계정 이름",
};

function Item({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="space-y-1">
			<div className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
				{label}
			</div>
			<div className="text-sm">{children}</div>
		</div>
	);
}

function formatIso(value: string | null): string {
	if (!value) return "기록 없음";
	const d = new Date(value);
	return Number.isNaN(d.getTime()) ? "기록 없음" : formatDateTime(d);
}

export function StatusSummary({ status }: { status: SolvedacStatus }) {
	const kinds = (Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[]).filter(
		(k) => status.byKind[k] > 0
	);
	return (
		<Card>
			<CardHeader>
				<CardTitle>상태 요약</CardTitle>
			</CardHeader>
			<CardContent className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
				<Item label="자격 증명">
					<Badge variant={status.configured ? "default" : "outline"}>
						{status.configured ? "설정됨" : "설정 안 됨"}
					</Badge>
				</Item>
				<Item label="웹훅 시크릿">
					<Badge variant={status.webhookConfigured ? "default" : "outline"}>
						{status.webhookConfigured ? "설정됨" : "설정 안 됨"}
					</Badge>
				</Item>
				<Item label="전송 대기">
					<span className="font-mono tabular-nums">{status.pending}건</span>
					{kinds.length > 0 && (
						<div className="mt-1 text-xs text-muted-foreground">
							{kinds.map((k) => `${KIND_LABEL[k]} ${status.byKind[k]}`).join(" · ")}
						</div>
					)}
				</Item>
				<Item label="전송 실패">
					<span className="font-mono tabular-nums">{status.failed}건</span>
				</Item>
				<Item label="변경 피드 커서">
					<span className="font-mono">{status.feedCursor ?? "기록 없음"}</span>
				</Item>
				<Item label="마지막 일일 비교">{formatIso(status.lastReconciledAt)}</Item>
				<Item label="남은 요청 한도">
					<span className="font-mono tabular-nums">
						{status.configured && status.rateRemaining !== null
							? status.rateRemaining
							: "기록 없음"}
					</span>
				</Item>
			</CardContent>
		</Card>
	);
}
