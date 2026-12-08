export interface SolvedacTitle {
	language: string;
	title: string;
	isOriginal: boolean;
}

export interface SolvedacAuthorCredit {
	role: "author" | "reviewer";
	name: string;
	accountId: string | null;
}

export interface SolvedacProblemInput {
	problemId: string;
	titles: SolvedacTitle[];
	fullScore: number;
	isSolvable: boolean;
	hasSubtasks: boolean;
	authors: SolvedacAuthorCredit[];
	acceptedUserCount?: number;
	averageTries?: number;
}

export interface SolvedacStandingInput {
	accountId: string;
	problemId: string;
	score: number | null;
	firstAcceptedAt: string | null;
	lastSubmittedAt: string | null;
	language: { family: string; name: string } | null;
	asOf: string;
}

export interface WriteError {
	code: string;
	message: string;
}

export interface ProblemWriteResult {
	problemId: string;
	status: "created" | "updated" | "unchanged" | "removed" | "refused";
	solvedacProblems?: { problemId: number; subId: string }[];
	error: WriteError | null;
}

export interface StandingWriteResult {
	accountId: string;
	problemId: string;
	status: "accepted" | "unchanged" | "refused";
	error: WriteError | null;
}

export interface AccountWriteResult {
	accountId: string;
	status: "accepted" | "unchanged" | "refused";
	error: WriteError | null;
}

export interface AccountUpsertInput {
	accountId: string;
	displayName: string | null;
}

export interface AccountUpsertResult {
	accountId: string;
	status: "created" | "updated" | "unchanged" | "removed" | "refused";
	error: WriteError | null;
}

export interface LinkResult {
	accountId: string;
	status: "linked" | "unlinked" | "unchanged";
	linkedUser: { handle: string } | null;
}

export type ChangeItem =
	| {
			seq: number;
			type: "problem";
			problem: {
				problemId: string;
				number: number;
				removed: boolean;
				solvedacProblems: { problemId: number; subId: string; level: number; tags: string[] }[];
			};
	  }
	| {
			seq: number;
			type: "account";
			account: {
				accountId: string;
				linkedUser: { handle: string; tier: number; rating: number } | null;
			};
	  };

export interface ChangesPage {
	changes: ChangeItem[];
	cursor: number;
	hasMore: boolean;
}

/** 목록 응답에서 엔드포인트별 배열 키(`problems`, `accounts`, `standings`)를 읽어 옮긴 것. */
export interface ListPage<T> {
	items: T[];
	next: number | null;
}
