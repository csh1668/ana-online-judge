"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { searchAdminTagsAction } from "@/actions/admin/tags";
import type { TagNode } from "@/components/tags/tag-tree-select";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function TagMapDialog({
	tagKey,
	onClose,
	onConfirm,
}: {
	tagKey: string | null;
	onClose: () => void;
	onConfirm: (key: string, tagId: number) => Promise<void>;
}) {
	const [query, setQuery] = useState("");
	const [results, setResults] = useState<TagNode[]>([]);
	const [picked, setPicked] = useState<TagNode | null>(null);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (tagKey === null) return;
		setQuery("");
		setResults([]);
		setPicked(null);
	}, [tagKey]);

	useEffect(() => {
		if (tagKey === null) return;
		const q = query.trim();
		if (!q) {
			setResults([]);
			return;
		}
		let cancelled = false;
		const timer = setTimeout(() => {
			searchAdminTagsAction(q)
				.then((rows) => {
					if (!cancelled) setResults(rows);
				})
				.catch(() => {
					if (!cancelled) setResults([]);
				});
		}, 250);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [query, tagKey]);

	const confirm = async () => {
		if (!tagKey || !picked || busy) return;
		setBusy(true);
		try {
			await onConfirm(tagKey, picked.id);
		} finally {
			setBusy(false);
		}
	};

	return (
		<Dialog open={tagKey !== null} onOpenChange={(o) => !o && !busy && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>태그 연결</DialogTitle>
					<DialogDescription>
						solved.ac 태그 <span className="font-mono">{tagKey}</span>에 대응할 AOJ 태그를
						선택합니다.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-3">
					<Input
						placeholder="AOJ 태그 검색"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
					<ul className="max-h-[240px] overflow-y-auto border border-border">
						{results.length === 0 ? (
							<li className="px-3 py-2 text-sm text-muted-foreground">
								{query.trim() ? "검색 결과가 없습니다." : "태그 이름을 입력해 주세요."}
							</li>
						) : (
							results.map((t) => (
								<li key={t.id}>
									<button
										type="button"
										onClick={() => setPicked(t)}
										className={cn(
											"w-full px-3 py-2 text-left text-sm hover:bg-secondary",
											picked?.id === t.id && "bg-secondary font-semibold"
										)}
									>
										{t.name}
									</button>
								</li>
							))
						)}
					</ul>
					<p className="text-xs text-muted-foreground">
						원하는 태그가 없다면{" "}
						<Link href="/admin/tags" className="underline">
							새 태그 만들기
						</Link>
						에서 먼저 만들어 주세요.
					</p>
				</div>
				<DialogFooter>
					<Button variant="outline" onClick={onClose} disabled={busy}>
						취소
					</Button>
					<Button onClick={confirm} disabled={!picked || busy}>
						{busy ? "처리 중..." : "연결"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
