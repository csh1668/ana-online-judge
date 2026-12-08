"use client";

import { Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { withdrawAccountAction } from "@/actions/account";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	isWithdrawalConfirmTextValid,
	WITHDRAWAL_CONFIRM_TEXT,
	WITHDRAWN_USER_NAME,
	type WithdrawalBlocker,
	withdrawalBlockerMessage,
} from "@/lib/account/withdrawal-rules";

export function WithdrawalSection({
	blockers,
	impersonating,
}: {
	blockers: WithdrawalBlocker[];
	impersonating: boolean;
}) {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [confirmText, setConfirmText] = useState("");
	const [isPending, startTransition] = useTransition();

	const handleCopy = async () => {
		try {
			await navigator.clipboard.writeText(WITHDRAWAL_CONFIRM_TEXT);
			toast.success("복사되었습니다");
		} catch {
			toast.error("복사에 실패했습니다.");
		}
	};

	const handleWithdraw = () => {
		startTransition(async () => {
			try {
				const result = await withdrawAccountAction({ confirmText });
				if (!result.success) {
					toast.error(result.error);
					return;
				}
				// 전체 페이지 이동 없이 로그아웃해야 토스트가 보인다.
				await signOut({ redirect: false });
				toast.success("탈퇴가 완료되었습니다.");
				router.push("/");
				router.refresh();
			} catch (error) {
				console.error("Withdrawal error:", error);
				toast.error(error instanceof Error ? error.message : "탈퇴에 실패했습니다.");
			}
		});
	};

	return (
		<div className="space-y-4 text-sm">
			<div className="space-y-2">
				<p>
					<span className="font-semibold">지워지는 것:</span> 이름, 이메일, 비밀번호, 구글 연결,
					소개, 외부 연동, 혼자 작업한 창작마당 개인 문제, 플레이그라운드
				</p>
				<p>
					<span className="font-semibold">남는 것:</span> 비공개로 바뀐 제출 기록, 대회 기록, 출제
					문제, 문제집, 창작마당 그룹 문제와 다른 멤버가 있는 개인 문제(다른 멤버에게 넘겨짐)
					(작성자는 &quot;{WITHDRAWN_USER_NAME}&quot;로 표시됩니다)
				</p>
				<p className="text-muted-foreground">탈퇴는 되돌릴 수 없습니다.</p>
			</div>
			{impersonating ? (
				<p className="text-muted-foreground">대리 로그인 중에는 탈퇴할 수 없습니다.</p>
			) : blockers.length > 0 ? (
				<ul className="space-y-1 text-muted-foreground">
					{blockers.map((blocker) => (
						<li key={blocker.kind}>{withdrawalBlockerMessage(blocker)}</li>
					))}
				</ul>
			) : (
				<AlertDialog
					open={open}
					onOpenChange={(next) => {
						if (isPending) return;
						setOpen(next);
						if (!next) setConfirmText("");
					}}
				>
					<AlertDialogTrigger asChild>
						<Button variant="destructive">회원 탈퇴</Button>
					</AlertDialogTrigger>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>회원 탈퇴 확인</AlertDialogTitle>
							<AlertDialogDescription>
								탈퇴하면 계정을 복구할 수 없습니다. 계속하려면 아래 문구를 입력하세요.
							</AlertDialogDescription>
						</AlertDialogHeader>
						<div className="space-y-3">
							<div className="flex items-center gap-2">
								<code className="font-mono text-sm">{WITHDRAWAL_CONFIRM_TEXT}</code>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									onClick={handleCopy}
									aria-label="확인 문구 복사"
								>
									<Copy className="h-4 w-4" />
								</Button>
							</div>
							<Input
								value={confirmText}
								onChange={(e) => setConfirmText(e.target.value)}
								placeholder={WITHDRAWAL_CONFIRM_TEXT}
								autoComplete="off"
								disabled={isPending}
							/>
						</div>
						<AlertDialogFooter>
							<AlertDialogCancel disabled={isPending}>취소</AlertDialogCancel>
							<Button
								variant="destructive"
								onClick={handleWithdraw}
								disabled={isPending || !isWithdrawalConfirmTextValid(confirmText)}
							>
								탈퇴
							</Button>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
			)}
		</div>
	);
}
