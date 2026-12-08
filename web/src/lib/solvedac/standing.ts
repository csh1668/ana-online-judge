import type { SolvedacStandingInput } from "./types.ts";

export interface StandingRow {
	score: number | null;
	verdict: string;
	createdAt: Date;
	languageFamily: string | null;
	languageLabel: string;
}

type StandingResult = Omit<SolvedacStandingInput, "accountId" | "problemId" | "asOf">;

function languageOf(r: StandingRow): { family: string; name: string } {
	return { family: r.languageFamily ?? "other", name: r.languageLabel.slice(0, 64) };
}

export function computeStanding(rows: StandingRow[], maxScore: number): StandingResult {
	const done = rows
		.filter((r) => r.verdict !== "pending" && r.verdict !== "judging")
		.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
	if (done.length === 0) {
		return { score: null, firstAcceptedAt: null, lastSubmittedAt: null, language: null };
	}
	const score = Math.max(...done.map((r) => r.score ?? 0));
	const first = done.find((r) => (r.score ?? 0) >= maxScore);
	const pick = first ?? done.find((r) => (r.score ?? 0) === score) ?? done[0];
	return {
		score,
		firstAcceptedAt: first ? first.createdAt.toISOString() : null,
		lastSubmittedAt: done[done.length - 1].createdAt.toISOString(),
		language: languageOf(pick),
	};
}
