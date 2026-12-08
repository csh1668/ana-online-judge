"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
	mapSolvedacTagKeyAction,
	mapSuggestedSolvedacTagsAction,
	refreshSolvedacTagCatalogAction,
	type SolvedacTagCatalogResult,
	unmapSolvedacTagAction,
} from "@/actions/admin/solvedac";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { TagCatalogTable } from "./tag-catalog-table";
import { TagMapDialog } from "./tag-map-dialog";

const ERROR_MESSAGES = {
	NOT_CONFIGURED: "solved.ac 자격 증명이 설정되지 않았습니다.",
	FETCH_FAILED: "solved.ac 태그 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
} as const;

export function TagCatalogSection({ catalog }: { catalog: SolvedacTagCatalogResult }) {
	const router = useRouter();
	const [query, setQuery] = useState("");
	const [hideMeta, setHideMeta] = useState(true);
	const [mapKey, setMapKey] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [confirmOpen, setConfirmOpen] = useState(false);

	const tags = catalog.ok ? catalog.tags : [];
	const suggestionCount = tags.filter((t) => t.suggestedTag && !t.mappedTag).length;

	const visible = useMemo(() => {
		const q = query.trim().toLowerCase();
		return tags.filter((t) => {
			if (hideMeta && t.isMeta) return false;
			if (!q) return true;
			return (
				t.key.toLowerCase().includes(q) ||
				t.nameKo.toLowerCase().includes(q) ||
				t.aliases.some((a) => a.toLowerCase().includes(q))
			);
		});
	}, [tags, query, hideMeta]);

	const run = async (fn: () => Promise<string | undefined>, failMsg: string) => {
		if (busy) return;
		setBusy(true);
		try {
			const msg = await fn();
			if (msg) toast.success(msg);
			router.refresh();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : failMsg);
		} finally {
			setBusy(false);
		}
	};

	const handleMap = async (key: string, tagId: number) => {
		await mapSolvedacTagKeyAction(key, tagId);
		toast.success("태그를 연결했습니다.");
		setMapKey(null);
		router.refresh();
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle>solved.ac 전체 태그</CardTitle>
			</CardHeader>
			<CardContent className="space-y-4">
				{!catalog.ok ? (
					<EmptyState>{ERROR_MESSAGES[catalog.reason]}</EmptyState>
				) : (
					<>
						<div className="flex flex-wrap items-center gap-3">
							<Input
								className="w-full max-w-xs"
								placeholder="키, 이름, 별칭 검색"
								value={query}
								onChange={(e) => setQuery(e.target.value)}
							/>
							<div className="flex items-center gap-2">
								<Switch id="hide-meta-tags" checked={hideMeta} onCheckedChange={setHideMeta} />
								<Label htmlFor="hide-meta-tags">메타 태그 숨기기</Label>
							</div>
							<div className="ml-auto flex flex-wrap items-center gap-2">
								<Button
									variant="outline"
									disabled={busy}
									onClick={() =>
										void run(async () => {
											await refreshSolvedacTagCatalogAction();
											return "태그 목록을 새로고침했습니다.";
										}, "새로고침에 실패했습니다.")
									}
								>
									새로고침
								</Button>
								<Button
									disabled={busy || suggestionCount === 0}
									onClick={() => setConfirmOpen(true)}
								>
									제안 {suggestionCount}개 모두 연결
								</Button>
							</div>
						</div>
						{visible.length === 0 ? (
							<EmptyState>조건에 맞는 태그가 없습니다.</EmptyState>
						) : (
							<TagCatalogTable
								tags={visible}
								busy={busy}
								onOpenMap={setMapKey}
								onSuggest={(key, tagId) =>
									void run(async () => {
										await mapSolvedacTagKeyAction(key, tagId);
										return "태그를 연결했습니다.";
									}, "태그 연결에 실패했습니다.")
								}
								onUnmap={(tagId) =>
									void run(async () => {
										await unmapSolvedacTagAction(tagId);
										return "연결을 해제했습니다.";
									}, "연결 해제에 실패했습니다.")
								}
							/>
						)}
					</>
				)}
			</CardContent>
			<TagMapDialog
				tagKey={mapKey}
				onClose={() => setMapKey(null)}
				onConfirm={async (key, tagId) => {
					try {
						await handleMap(key, tagId);
					} catch (e) {
						toast.error(e instanceof Error ? e.message : "태그 연결에 실패했습니다.");
					}
				}}
			/>
			<AlertDialog open={confirmOpen} onOpenChange={(o) => !busy && setConfirmOpen(o)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>제안 일괄 연결</AlertDialogTitle>
						<AlertDialogDescription>
							이름이 일치하는 AOJ 태그 {suggestionCount}개를 solved.ac 태그에 연결합니다.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={busy}>취소</AlertDialogCancel>
						<AlertDialogAction
							disabled={busy}
							onClick={(e) => {
								e.preventDefault();
								void run(async () => {
									const { count } = await mapSuggestedSolvedacTagsAction();
									setConfirmOpen(false);
									return `${count}개 태그를 연결했습니다.`;
								}, "일괄 연결에 실패했습니다.");
							}}
						>
							{busy ? "처리 중..." : "연결"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Card>
	);
}
