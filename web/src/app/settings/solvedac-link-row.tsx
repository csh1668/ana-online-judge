"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { unlinkMySolvedacAction } from "@/actions/solvedac";
import { SolvedacMark } from "@/components/solvedac/solvedac-mark";
import { TierBadge } from "@/components/tier/tier-badge";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

const ERROR_MESSAGES: Record<string, string> = {
	ACCOUNT_LINKED_ELSEWHERE:
		"이 AOJ 계정은 다른 solved.ac 사용자와 연동되어 있습니다. 그 사용자가 먼저 연동을 해제해야 합니다.",
	USER_HAS_ACCOUNT:
		"이 solved.ac 사용자는 다른 AOJ 계정과 이미 연동되어 있습니다. 그 계정의 연동을 먼저 해제해 주세요.",
	ACCOUNT_BEING_REMOVED: "계정 삭제가 진행 중입니다. 삭제가 끝난 뒤 다시 시도해 주세요.",
	NOT_ALLOWED: "이 계정은 solved.ac와 연동할 수 없습니다.",
	DENIED: "연동을 취소했습니다.",
};
const GENERIC_ERROR = "연동 중 문제가 생겼습니다. 다시 시도해 주세요.";

type Props = {
	link: { handle: string; tier: number } | null;
	linked: boolean;
	error: string | null;
};

export function SolvedacLinkRow({ link, linked, error }: Props) {
	const router = useRouter();
	const { toast } = useToast();
	const [isPending, startTransition] = useTransition();
	const [open, setOpen] = useState(false);
	const shown = useRef(false);

	useEffect(() => {
		if (shown.current || (!linked && !error)) return;
		shown.current = true;
		if (linked) {
			toast({
				title: "연동 완료",
				description: "solved.ac와 연동했습니다. 기록이 많으면 반영에 몇 분 걸릴 수 있습니다.",
			});
		} else if (error) {
			toast({
				title: "연동 실패",
				description: Object.hasOwn(ERROR_MESSAGES, error) ? ERROR_MESSAGES[error] : GENERIC_ERROR,
				variant: "destructive",
			});
		}
		router.replace("/settings");
	}, [linked, error, toast, router]);

	function handleUnlink() {
		startTransition(async () => {
			try {
				await unlinkMySolvedacAction();
				setOpen(false);
				toast({ title: "연동 해제", description: "solved.ac 연동을 해제했습니다." });
				router.refresh();
			} catch {
				toast({
					title: "연동 해제 실패",
					description: "연동을 해제하지 못했습니다. 잠시 후 다시 시도해 주세요.",
					variant: "destructive",
				});
			}
		});
	}

	return (
		<div className="flex flex-wrap items-center gap-2 sm:gap-3 pb-6 mb-6 border-b border-border">
			<span className="w-24 shrink-0 text-sm font-medium">solved.ac</span>
			{link ? (
				<>
					<TierBadge kind="user" tier={link.tier} />
					<a
						href={`https://solved.ac/profile/${encodeURIComponent(link.handle)}`}
						target="_blank"
						rel="noopener noreferrer"
						className="text-sm font-medium hover:underline"
					>
						{link.handle}
					</a>
					<AlertDialog open={open} onOpenChange={setOpen}>
						<AlertDialogTrigger asChild>
							<Button type="button" variant="outline" size="sm" disabled={isPending}>
								연동 해제
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>solved.ac 연동을 해제하시겠습니까?</AlertDialogTitle>
								<AlertDialogDescription>
									해제하면 solved.ac 프로필에서 AOJ 기록이 사라집니다. 언제든 다시 연동할 수
									있습니다.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel>취소</AlertDialogCancel>
								<AlertDialogAction
									onClick={(e) => {
										e.preventDefault();
										handleUnlink();
									}}
									disabled={isPending}
								>
									{isPending ? "해제 중..." : "해제"}
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</>
			) : (
				<Button
					asChild
					size="sm"
					className="bg-(--solvedac) text-(--solvedac-foreground) border-(--solvedac)"
				>
					<a href="/api/solvedac/link/start">
						<SolvedacMark className="size-4" />
						solved.ac 연동
					</a>
				</Button>
			)}
		</div>
	);
}
