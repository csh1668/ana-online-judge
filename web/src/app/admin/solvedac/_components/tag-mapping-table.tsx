"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { mapSolvedacTagKeyAction, unmapSolvedacTagAction } from "@/actions/admin/solvedac";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { TagMapDialog } from "./tag-map-dialog";

type Unmapped = { key: string; problemCount: number };
type Mapped = { tagId: number; key: string; name: string };

export function TagMappingTable({ unmapped, mapped }: { unmapped: Unmapped[]; mapped: Mapped[] }) {
	const router = useRouter();
	const [mapKey, setMapKey] = useState<string | null>(null);
	const [busyTag, setBusyTag] = useState<number | null>(null);

	const handleMap = async (key: string, tagId: number) => {
		try {
			await mapSolvedacTagKeyAction(key, tagId);
			toast.success("태그를 연결했습니다.");
			setMapKey(null);
			router.refresh();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "태그 연결에 실패했습니다.");
		}
	};

	const handleUnmap = async (tagId: number) => {
		if (busyTag !== null) return;
		setBusyTag(tagId);
		try {
			await unmapSolvedacTagAction(tagId);
			toast.success("연결을 해제했습니다.");
			router.refresh();
		} catch {
			toast.error("연결 해제에 실패했습니다.");
		} finally {
			setBusyTag(null);
		}
	};

	return (
		<>
			<Card>
				<CardHeader>
					<CardTitle>연결되지 않은 solved.ac 태그</CardTitle>
				</CardHeader>
				<CardContent>
					{unmapped.length === 0 ? (
						<EmptyState>연결되지 않은 태그가 없습니다.</EmptyState>
					) : (
						<Table className="min-w-[640px]">
							<TableHeader>
								<TableRow>
									<TableHead>태그 키</TableHead>
									<TableHead className="w-[120px] text-right">문제 수</TableHead>
									<TableHead className="w-[120px]" />
								</TableRow>
							</TableHeader>
							<TableBody>
								{unmapped.map((u) => (
									<TableRow key={u.key}>
										<TableCell className="font-mono">{u.key}</TableCell>
										<TableCell className="text-right font-mono tabular-nums">
											{u.problemCount}
										</TableCell>
										<TableCell>
											<Button size="sm" variant="outline" onClick={() => setMapKey(u.key)}>
												연결
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>연결된 태그</CardTitle>
				</CardHeader>
				<CardContent>
					{mapped.length === 0 ? (
						<EmptyState>연결된 태그가 없습니다.</EmptyState>
					) : (
						<Table className="min-w-[640px]">
							<TableHeader>
								<TableRow>
									<TableHead className="w-[240px]">태그 키</TableHead>
									<TableHead>AOJ 태그</TableHead>
									<TableHead className="w-[140px]" />
								</TableRow>
							</TableHeader>
							<TableBody>
								{mapped.map((m) => (
									<TableRow key={m.tagId}>
										<TableCell className="font-mono">{m.key}</TableCell>
										<TableCell>{m.name}</TableCell>
										<TableCell>
											<Button
												size="sm"
												variant="outline"
												disabled={busyTag !== null}
												onClick={() => void handleUnmap(m.tagId)}
											>
												연결 해제
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
			<TagMapDialog tagKey={mapKey} onClose={() => setMapKey(null)} onConfirm={handleMap} />
		</>
	);
}
