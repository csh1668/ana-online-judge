"use client";

import type { SolvedacCatalogTag } from "@/actions/admin/solvedac";
import { Button } from "@/components/ui/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";

export function TagCatalogTable({
	tags,
	busy,
	onOpenMap,
	onSuggest,
	onUnmap,
}: {
	tags: SolvedacCatalogTag[];
	busy: boolean;
	onOpenMap: (key: string) => void;
	onSuggest: (key: string, tagId: number) => void;
	onUnmap: (tagId: number) => void;
}) {
	return (
		<Table className="min-w-[760px]">
			<TableHeader>
				<TableRow>
					<TableHead className="w-[200px]">키</TableHead>
					<TableHead>이름</TableHead>
					<TableHead className="w-[140px] text-right">solved.ac 문제 수</TableHead>
					<TableHead className="w-[340px]">AOJ 태그</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{tags.map((t) => (
					<TableRow key={t.key}>
						<TableCell className="font-mono">{t.key}</TableCell>
						<TableCell>{t.nameKo}</TableCell>
						<TableCell className="text-right font-mono tabular-nums">{t.problemCount}</TableCell>
						<TableCell>
							{t.mappedTag ? (
								<div className="flex flex-wrap items-center gap-2">
									<span>{t.mappedTag.name}</span>
									<Button
										size="sm"
										variant="outline"
										disabled={busy}
										onClick={() => t.mappedTag && onUnmap(t.mappedTag.id)}
									>
										연결 해제
									</Button>
								</div>
							) : (
								<div className="flex flex-wrap items-center gap-2">
									{t.suggestedTag && (
										<Button
											size="sm"
											disabled={busy}
											onClick={() => t.suggestedTag && onSuggest(t.key, t.suggestedTag.id)}
										>
											제안: {t.suggestedTag.name} 연결
										</Button>
									)}
									<Button
										size="sm"
										variant="outline"
										disabled={busy}
										onClick={() => onOpenMap(t.key)}
									>
										연결
									</Button>
								</div>
							)}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}
