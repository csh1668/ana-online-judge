import { createHash } from "node:crypto";
import type { SolvedacAuthorCredit, SolvedacProblemInput, SolvedacTitle } from "./types.ts";

export interface ProblemPayloadSource {
	id: number;
	translations: { original: string; entries: Record<string, { title: string } | undefined> };
	maxScore: number;
	judgeAvailable: boolean;
	hasSubtasks: boolean;
	credits: SolvedacAuthorCredit[];
	stats: { acceptedUserCount: number; averageTries: number | null } | null;
}

function buildTitles(t: ProblemPayloadSource["translations"]): SolvedacTitle[] {
	const titles: SolvedacTitle[] = [];
	for (const [language, entry] of Object.entries(t.entries)) {
		if (!entry || entry.title === "") continue;
		titles.push({
			language,
			title: entry.title.slice(0, 500),
			isOriginal: language === t.original,
		});
	}
	if (titles.length > 0 && !titles.some((x) => x.isOriginal)) titles[0].isOriginal = true;
	return titles;
}

export function buildProblemPayload(src: ProblemPayloadSource): SolvedacProblemInput {
	const payload: SolvedacProblemInput = {
		problemId: String(src.id),
		titles: buildTitles(src.translations),
		fullScore: src.maxScore,
		isSolvable: src.judgeAvailable,
		hasSubtasks: src.hasSubtasks,
		authors: src.credits.slice(0, 50).map((c) => ({
			role: c.role,
			name: c.name.slice(0, 255),
			accountId: c.accountId,
		})),
	};
	if (src.stats) {
		payload.acceptedUserCount = src.stats.acceptedUserCount;
		if (src.stats.averageTries !== null) payload.averageTries = src.stats.averageTries;
	}
	return payload;
}

function sortKeys(v: unknown): unknown {
	if (Array.isArray(v)) return v.map(sortKeys);
	if (v && typeof v === "object") {
		const o = v as Record<string, unknown>;
		return Object.fromEntries(
			Object.keys(o)
				.sort()
				.map((k) => [k, sortKeys(o[k])])
		);
	}
	return v;
}

export function problemPayloadHash(p: SolvedacProblemInput): string {
	const { acceptedUserCount: _a, averageTries: _b, ...rest } = p;
	return createHash("sha256")
		.update(JSON.stringify(sortKeys(rest)))
		.digest("hex");
}
