"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
	type BulkLinkResult,
	countSourcesForLinkAction,
	linkProblemsByFilterAction,
	linkProblemsByIdsAction,
	type SolvedacAdminFilter,
	unlinkProblemsByIdsAction,
} from "@/actions/admin/solvedac";
import { useSelection } from "@/components/admin/selection-context";
import { LinkBar } from "./link-bar";
import { LinkConfirmDialog } from "./link-confirm-dialog";
import { LinkResultDialog } from "./link-result-dialog";

type Pending = "link-selected" | "link-filter" | "unlink" | null;

export function LinkShell({
	pageRowsCount,
	totalCount,
	filter,
}: {
	pageRowsCount: number;
	totalCount: number;
	filter: SolvedacAdminFilter;
}) {
	const router = useRouter();
	const sel = useSelection();
	const [pending, setPending] = useState<Pending>(null);
	const [sourceCount, setSourceCount] = useState<number | null>(null);
	const [result, setResult] = useState<BulkLinkResult | null>(null);

	const open = async (next: Exclude<Pending, null>) => {
		setPending(next);
		setSourceCount(null);
		if (next === "unlink") return;
		try {
			const n = await countSourcesForLinkAction(
				next === "link-selected" ? Array.from(sel.rowIds) : filter
			);
			setSourceCount(n);
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "출처 확인에 실패했습니다.");
			setPending(null);
		}
	};

	const count = pending === "link-filter" ? totalCount : sel.rowIds.size;

	const cancel = () => {
		setPending(null);
		setSourceCount(null);
	};

	const confirm = async () => {
		const current = pending;
		try {
			if (current === "unlink") {
				const r = await unlinkProblemsByIdsAction(Array.from(sel.rowIds));
				toast.success(`${r.unlinked.length}건 연동을 해제했습니다.`);
			} else if (current === "link-selected") {
				setResult(await linkProblemsByIdsAction(Array.from(sel.rowIds)));
			} else if (current === "link-filter") {
				setResult(await linkProblemsByFilterAction(filter));
			}
			sel.clear();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "처리에 실패했습니다.");
		} finally {
			cancel();
			router.refresh();
		}
	};

	return (
		<>
			<LinkBar
				pageRowsCount={pageRowsCount}
				totalCount={totalCount}
				onLinkSelected={() => void open("link-selected")}
				onLinkFilter={() => void open("link-filter")}
				onUnlinkSelected={() => void open("unlink")}
			/>
			<LinkConfirmDialog
				open={pending !== null}
				kind={pending === "unlink" ? "unlink" : "link"}
				count={count}
				sourceCount={sourceCount}
				onCancel={cancel}
				onConfirm={confirm}
			/>
			<LinkResultDialog result={result} onClose={() => setResult(null)} />
		</>
	);
}
