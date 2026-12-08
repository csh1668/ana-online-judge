"use client";

import { useState } from "react";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export type ConfirmKind = "link" | "unlink";

export function LinkConfirmDialog({
	open,
	kind,
	count,
	sourceCount,
	onCancel,
	onConfirm,
}: {
	open: boolean;
	kind: ConfirmKind;
	count: number;
	/** 출처가 있는 문제 수. 연동일 때만 의미가 있다. */
	sourceCount: number | null;
	onCancel: () => void;
	onConfirm: () => Promise<void>;
}) {
	const [busy, setBusy] = useState(false);

	const handleConfirm = async () => {
		setBusy(true);
		try {
			await onConfirm();
		} finally {
			setBusy(false);
		}
	};

	const isLink = kind === "link";
	return (
		<AlertDialog open={open} onOpenChange={(o) => !o && !busy && onCancel()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{isLink ? "연동 확인" : "연동 해제 확인"}</AlertDialogTitle>
					<AlertDialogDescription asChild>
						<div className="space-y-1">
							<p>
								총 {count}건의 문제를 solved.ac에서 {isLink ? "연동" : "해제"}합니다.
							</p>
							{!isLink && (
								<p className="text-xs text-muted-foreground">
									solved.ac에서 문제가 닫히고, 난이도와 태그는 AOJ 투표 기준으로 돌아갑니다.
								</p>
							)}
							{isLink && sourceCount !== null && sourceCount > 0 && (
								<p className="text-xs text-muted-foreground">
									다른 저지에서 가져온 문제일 수 있는 {sourceCount}개가 포함되어 있습니다.
								</p>
							)}
							{isLink && (
								<p className="text-xs text-muted-foreground">
									공개되지 않았거나 진행 중인 대회에 포함된 문제는 건너뜁니다.
								</p>
							)}
						</div>
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={busy}>취소</AlertDialogCancel>
					<AlertDialogAction
						onClick={(e) => {
							e.preventDefault();
							void handleConfirm();
						}}
						disabled={busy || (isLink && sourceCount === null)}
					>
						{busy ? "처리 중..." : isLink ? "연동" : "연동 해제"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
