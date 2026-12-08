"use client";

import { useState } from "react";
import { snapshotSolvedacAccountAction } from "@/actions/admin/solvedac";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

function messageFor(r: { ok: true; count: number } | { ok: false; code: string }): string {
	if (r.ok) return `스냅샷을 전송했습니다. 풀이 현황 ${r.count}건을 보냈습니다.`;
	switch (r.code) {
		case "SNAPSHOT_TOO_DIFFERENT":
			return "solved.ac에 저장된 현황과 차이가 너무 커서 스냅샷이 거부되었습니다(SNAPSHOT_TOO_DIFFERENT).";
		case "RATE_LIMITED":
			return "요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.";
		case "NOT_CONFIGURED":
			return "solved.ac 자격 증명이 설정되지 않았습니다.";
		case "USER_NOT_FOUND":
			return "해당 아이디의 사용자를 찾을 수 없습니다.";
		case "NO_ACCOUNT":
		case "ACCOUNT_NOT_FOUND":
		case "ACCOUNT_NOT_ALLOWED":
			return "연동된 solved.ac 계정이 없거나 이 계정은 허용되지 않습니다.";
		default:
			return `스냅샷 전송에 실패했습니다(${r.code.replace(/[^A-Za-z0-9_ -]/g, "").slice(0, 40)}).`;
	}
}

export function SnapshotForm({ configured }: { configured: boolean }) {
	const [username, setUsername] = useState("");
	const [busy, setBusy] = useState(false);
	const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

	const run = async () => {
		if (busy || !username.trim()) return;
		setBusy(true);
		setResult(null);
		try {
			const r = await snapshotSolvedacAccountAction(username);
			setResult({ ok: r.ok, text: messageFor(r) });
		} catch {
			setResult({ ok: false, text: "스냅샷 전송에 실패했습니다." });
		} finally {
			setBusy(false);
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>계정 스냅샷</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				<p className="text-sm text-muted-foreground">
					사용자의 현재 풀이 현황을 solved.ac에 전체 스냅샷으로 전송합니다.
				</p>
				<form
					className="flex flex-wrap items-center gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						void run();
					}}
				>
					<Input
						className="w-[240px]"
						placeholder="AOJ 아이디"
						value={username}
						onChange={(e) => setUsername(e.target.value)}
						disabled={!configured || busy}
					/>
					<Button type="submit" disabled={!configured || busy || !username.trim()}>
						{busy ? "전송 중..." : "스냅샷 전송"}
					</Button>
				</form>
				{!configured && (
					<p className="text-xs text-muted-foreground">
						자격 증명이 설정되지 않아 사용할 수 없습니다.
					</p>
				)}
				{result && (
					<Alert variant={result.ok ? "default" : "destructive"}>
						<AlertDescription>{result.text}</AlertDescription>
					</Alert>
				)}
			</CardContent>
		</Card>
	);
}
