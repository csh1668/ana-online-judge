import "server-only";

import { getRedisClient } from "@/lib/redis";
import {
	getSolvedacConfig,
	SOLVEDAC_API_BASE,
	SOLVEDAC_OJ_ID,
	type SolvedacConfig,
} from "./config";
import { type ListItemKey, parseListPage } from "./list-page";
import { classifyResponse, type ResponseClass } from "./response";
import type {
	AccountUpsertInput,
	AccountUpsertResult,
	AccountWriteResult,
	ChangesPage,
	LinkResult,
	ListPage,
	ProblemWriteResult,
	SolvedacProblemInput,
	SolvedacStandingInput,
	StandingWriteResult,
} from "./types";

const TIMEOUT_MS = 15_000;
const LIST_LIMIT = 1000;
const OAUTH_BASE = `${SOLVEDAC_API_BASE}/oauth`;
const JUDGE_BASE = `${SOLVEDAC_API_BASE}/judges/${SOLVEDAC_OJ_ID}`;

export class SolvedacError extends Error {
	kind: ResponseClass["kind"];
	code: string;
	status: number;
	retryAfterSec: number | null;

	constructor(
		kind: ResponseClass["kind"],
		code: string,
		status: number,
		message?: string,
		retryAfterSec: number | null = null
	) {
		super(message ?? `solved.ac ${kind}: ${code}`);
		this.name = "SolvedacError";
		this.kind = kind;
		this.code = code;
		this.status = status;
		this.retryAfterSec = retryAfterSec;
	}
}

let lastRateLimitRemaining: number | null = null;

export const RATE_REMAINING_KEY = "solvedac:rate_remaining";

/** 서버 액션 등 다른 모듈 인스턴스에서도 볼 수 있게 Redis에 남긴다. 실패는 무시한다. */
function publishRateRemaining(value: number): void {
	void getRedisClient()
		.then((redis) => redis.set(RATE_REMAINING_KEY, String(value), "EX", 86400))
		.catch(() => {});
}

/** 마지막 응답의 X-RateLimit-Remaining (없으면 null). */
export function getLastRateLimitRemaining(): number | null {
	return lastRateLimitRemaining;
}

interface RequestOptions {
	json?: unknown;
	form?: Record<string, string>;
	bearer?: string;
	query?: Record<string, string | number | undefined>;
	/** 2xx이면 본문이 비어 있거나 JSON이 아니어도 성공으로 취급한다. */
	allowEmptyBody?: boolean;
}

function parseRetryAfter(value: string | null): number | null {
	if (value === null) return null;
	const n = Number(value);
	return Number.isFinite(n) && n >= 0 ? n : null;
}

function buildUrl(url: string, query?: RequestOptions["query"]): string {
	if (!query) return url;
	const params = new URLSearchParams();
	for (const [k, v] of Object.entries(query)) {
		if (v !== undefined) params.set(k, String(v));
	}
	const qs = params.toString();
	return qs ? `${url}?${qs}` : url;
}

function requireConfig(): SolvedacConfig {
	const config = getSolvedacConfig();
	if (!config) {
		throw new SolvedacError(
			"forbidden",
			"NOT_CONFIGURED",
			0,
			"solved.ac 연동이 설정되지 않았습니다."
		);
	}
	return config;
}

async function request<T>(method: string, url: string, opts: RequestOptions = {}): Promise<T> {
	const config = requireConfig();

	const headers: Record<string, string> = {
		"x-client-id": config.clientId,
		"x-client-secret": config.clientSecret,
	};
	if (opts.bearer) headers.authorization = `Bearer ${opts.bearer}`;
	let body: string | undefined;
	if (opts.form) {
		headers["content-type"] = "application/x-www-form-urlencoded";
		body = new URLSearchParams(opts.form).toString();
	} else if (opts.json !== undefined) {
		headers["content-type"] = "application/json";
		body = JSON.stringify(opts.json);
	}

	let res: Response;
	let text: string;
	try {
		res = await fetch(buildUrl(url, opts.query), {
			method,
			headers,
			body,
			signal: AbortSignal.timeout(TIMEOUT_MS),
			cache: "no-store",
			redirect: "error",
		});
		text = await res.text();
	} catch (e) {
		const isTimeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
		throw new SolvedacError("transient", isTimeout ? "TIMEOUT" : "NETWORK_ERROR", 0);
	}

	const remaining = res.headers.get("x-ratelimit-remaining");
	if (remaining !== null && Number.isFinite(Number(remaining))) {
		lastRateLimitRemaining = Number(remaining);
		publishRateRemaining(lastRateLimitRemaining);
	}

	if (opts.allowEmptyBody && res.status >= 200 && res.status < 300) {
		try {
			return (text ? JSON.parse(text) : undefined) as T;
		} catch {
			return undefined as T;
		}
	}

	const cls = classifyResponse(res.status, res.headers.get("content-type"), text);
	if (cls.kind === "ok") return cls.json as T;
	if (cls.kind === "rate_limited") {
		throw new SolvedacError(
			"rate_limited",
			"RATE_LIMITED",
			res.status,
			undefined,
			parseRetryAfter(res.headers.get("retry-after"))
		);
	}
	throw new SolvedacError(cls.kind, cls.code, res.status);
}

const judge = (path: string) => `${JUDGE_BASE}${path}`;
const accountPath = (accountId: string) => `/accounts/${encodeURIComponent(accountId)}`;

async function writeBatch<T>(path: string, body: unknown): Promise<T[]> {
	const res = await request<{ results: T[] }>("POST", judge(path), { json: body });
	if (!Array.isArray(res?.results)) {
		throw new SolvedacError("transient", "MALFORMED_RESPONSE", 200);
	}
	return res.results;
}

async function listPage(
	path: string,
	key: ListItemKey,
	after?: number
): Promise<ListPage<unknown>> {
	const body = await request<unknown>("GET", judge(path), { query: { after, limit: LIST_LIMIT } });
	const page = parseListPage(body, key);
	if (!page) throw new SolvedacError("transient", "MALFORMED_RESPONSE", 200);
	return page;
}

export type SolvedacRawTag = {
	key: string;
	isMeta: boolean;
	parents: string[];
	names: Record<string, string>;
	aliases: string[];
	problemCount: number;
};

export const solvedacClient = {
	async getTags(): Promise<SolvedacRawTag[]> {
		const res = await request<{ tags?: SolvedacRawTag[] }>("GET", `${SOLVEDAC_API_BASE}/tags`);
		if (!Array.isArray(res?.tags)) {
			throw new SolvedacError("transient", "MALFORMED_RESPONSE", 200);
		}
		return res.tags;
	},
	/** 공개 문제 상세에서 레이팅 부여 여부만 읽는다. 파트너 피드에는 이 값이 없다. */
	async getProblemNoRating(solvedacProblemId: number): Promise<boolean> {
		const res = await request<{ givesNoRating?: unknown }>(
			"GET",
			`${SOLVEDAC_API_BASE}/problems/${solvedacProblemId}`
		);
		if (typeof res?.givesNoRating !== "boolean") {
			throw new SolvedacError("transient", "MALFORMED_RESPONSE", 200);
		}
		return res.givesNoRating;
	},
	upsertProblems: (items: SolvedacProblemInput[]) =>
		writeBatch<ProblemWriteResult>("/problems", { problems: items }),
	removeProblems: (problemIds: string[]) =>
		writeBatch<ProblemWriteResult>("/problems/remove", { problemIds }),
	postStandings: (items: SolvedacStandingInput[]) =>
		writeBatch<StandingWriteResult>("/standings", { standings: items }),
	upsertAccounts: (items: AccountUpsertInput[]) =>
		writeBatch<AccountUpsertResult>("/accounts", { accounts: items }),
	removeAccounts: (accountIds: string[]) =>
		writeBatch<AccountWriteResult>("/accounts/remove", { accountIds }),

	linkAccount: (accountId: string, accessToken: string) =>
		request<LinkResult>("POST", judge(`${accountPath(accountId)}/link`), {
			bearer: accessToken,
		}),
	unlinkAccount: (accountId: string) =>
		request<LinkResult>("DELETE", judge(`${accountPath(accountId)}/link`)),

	getChanges: (after: number, limit: number) =>
		request<ChangesPage>("GET", judge("/changes"), { query: { after, limit } }),
	listProblems: (after?: number) => listPage("/problems", "problems", after),
	listAccounts: (after?: number) => listPage("/accounts", "accounts", after),
	listAccountStandings: (accountId: string, after?: number) =>
		listPage(`${accountPath(accountId)}/standings`, "standings", after),

	postSnapshot: (
		accountId: string,
		body: {
			asOf: string;
			standings: Omit<SolvedacStandingInput, "accountId" | "asOf">[];
		}
	) => request<unknown>("POST", judge(`${accountPath(accountId)}/snapshot`), { json: body }),

	async exchangeCode(input: {
		code: string;
		codeVerifier: string;
		redirectUri: string;
	}): Promise<{ accessToken: string }> {
		const config = requireConfig();
		const res = await request<{ access_token?: string }>("POST", `${OAUTH_BASE}/token`, {
			form: {
				grant_type: "authorization_code",
				code: input.code,
				code_verifier: input.codeVerifier,
				redirect_uri: input.redirectUri,
				client_id: config.clientId,
				client_secret: config.clientSecret,
			},
		});
		if (typeof res?.access_token !== "string" || res.access_token === "") {
			throw new SolvedacError("transient", "NO_ACCESS_TOKEN", 200);
		}
		return { accessToken: res.access_token };
	},

	async revokeToken(token: string): Promise<void> {
		const config = requireConfig();
		await request<unknown>("POST", `${OAUTH_BASE}/revoke`, {
			form: { token, client_id: config.clientId, client_secret: config.clientSecret },
			allowEmptyBody: true,
		});
	},
};
