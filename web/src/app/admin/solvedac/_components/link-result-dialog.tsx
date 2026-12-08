"use client";

import type { BulkLinkResult } from "@/actions/admin/solvedac";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";

export function LinkResultDialog({
	result,
	onClose,
}: {
	result: BulkLinkResult | null;
	onClose: () => void;
}) {
	return (
		<AlertDialog open={result !== null} onOpenChange={(o) => !o && onClose()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>연동 결과</AlertDialogTitle>
					<AlertDialogDescription asChild>
						<p>
							연동 {result?.linked.length ?? 0}건, 건너뜀 {result?.skipped.length ?? 0}건
						</p>
					</AlertDialogDescription>
				</AlertDialogHeader>
				{result && result.skipped.length > 0 && (
					<div className="max-h-[320px] overflow-y-auto">
						<Table className="min-w-[480px]">
							<TableHeader>
								<TableRow>
									<TableHead className="w-[80px]">#</TableHead>
									<TableHead>사유</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{result.skipped.map((s) => (
									<TableRow key={s.problemId}>
										<TableCell className="font-mono">{s.problemId}</TableCell>
										<TableCell>
											<div className="block truncate" title={s.reason}>
												{s.reason}
											</div>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}
				<AlertDialogFooter>
					<AlertDialogAction onClick={onClose}>확인</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
