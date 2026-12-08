"use client";

import { AdminFilterSelect, AdminListToolbar, AdminSearchInput } from "@/components/admin";

export function SolvedacToolbar() {
	return (
		<AdminListToolbar>
			<AdminSearchInput paramKey="q" placeholder="제목 또는 ID" className="w-[260px]" />
			<AdminFilterSelect
				paramKey="state"
				placeholder="연동 상태"
				options={[
					{ value: "active", label: "연동됨" },
					{ value: "paused", label: "일시 중단" },
					{ value: "unlinked", label: "미연동" },
					{ value: "refused", label: "거절됨" },
				]}
			/>
			<AdminFilterSelect
				paramKey="problemType"
				placeholder="유형"
				options={[
					{ value: "icpc", label: "ICPC" },
					{ value: "special_judge", label: "Special Judge" },
					{ value: "anigma", label: "Anigma" },
					{ value: "interactive", label: "Interactive" },
					{ value: "two_step", label: "Two Step" },
				]}
			/>
			<AdminFilterSelect
				paramKey="isPublic"
				placeholder="공개 여부"
				options={[
					{ value: "true", label: "공개" },
					{ value: "false", label: "비공개" },
				]}
			/>
			<AdminFilterSelect
				paramKey="hasSource"
				placeholder="출처"
				options={[
					{ value: "true", label: "출처 있음" },
					{ value: "false", label: "출처 없음" },
				]}
			/>
		</AdminListToolbar>
	);
}
