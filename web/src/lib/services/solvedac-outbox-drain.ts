import "server-only";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { type SolvedacOutboxKind, solvedacOutbox } from "@/db/schema";
import { getLastRateLimitRemaining, SolvedacError, solvedacClient } from "@/lib/solvedac/client";
import { problemPayloadHash } from "@/lib/solvedac/payloads";
import { backoffMs } from "@/lib/solvedac/response";
import type { SolvedacProblemInput, SolvedacStandingInput } from "@/lib/solvedac/types";
import { markProblemRefused, markProblemSent } from "./solvedac-problems";

const BATCH_LIMIT = 100;
const TIME_BUDGET_MS = 20_000;
/** 쓰기 한 번이 5유닛이므로 이보다 남으면 다음 틱에 이어서 보낸다. */
const RATE_LIMIT_FLOOR = 20;
const DEFAULT_RATE_LIMIT_PAUSE_MS = 60_000;
const FORBIDDEN_PAUSE_MS = 10 * 60_000;
const KIND_ORDER: SolvedacOutboxKind[] = [
	"problem_upsert",
	"problem_remove",
	"standing",
	"account_remove",
];

interface DrainCtx {
	deadline: number;
	stopped: boolean;
}

type Row = typeof solvedacOutbox.$inferSelect;
type Outcome =
	| { t: "delete"; after?: () => Promise<void> }
	| { t: "backoff"; code: string }
	| { t: "fail"; code: string; after?: () => Promise<void> };
type Result = {
	status: string;
	error: { code: string } | null;
	problemId?: string;
	accountId?: string;
	solvedacProblems?: { problemId: number }[];
};

interface Handler {
	send(rows: Row[]): Promise<Result[]>;
	/** 결과가 어느 행의 것인지 찾는 키. 응답 순서에 의존하지 않는다. */
	rowKey(row: Row): string;
	resultKey(result: Result): string;
	decide(row: Row, result: Result): Outcome;
}

const errCode = (r: Result) => r.error?.code ?? "UNKNOWN";
const backoff = (r: Result): Outcome => ({ t: "backoff", code: errCode(r) });

const upsertPayload = (row: Row) => row.payload as SolvedacProblemInput;
const standingPayload = (row: Row) => row.payload as SolvedacStandingInput;

function decideUpsert(row: Row, r: Result): Outcome {
	const p = upsertPayload(row);
	if (r.status !== "refused") {
		const sid = r.solvedacProblems?.[0]?.problemId ?? null;
		return {
			t: "delete",
			after: () => markProblemSent(Number(p.problemId), problemPayloadHash(p), sid),
		};
	}
	if (errCode(r) === "NUMBER_MOVING") return backoff(r);
	return {
		t: "fail",
		code: errCode(r),
		after: () => markProblemRefused(Number(p.problemId), errCode(r)),
	};
}

function decideRemove(_row: Row, r: Result): Outcome {
	const ok = r.status === "removed" || r.status === "unchanged";
	return ok || errCode(r) === "PROBLEM_NOT_FOUND" ? { t: "delete" } : backoff(r);
}

function decideStanding(_row: Row, r: Result): Outcome {
	if (r.status === "accepted" || r.status === "unchanged") return { t: "delete" };
	const code = errCode(r);
	if (code === "PROBLEM_NOT_FOUND" || code === "ACCOUNT_BEING_REMOVED") return backoff(r);
	return { t: "fail", code };
}

const HANDLERS: Record<SolvedacOutboxKind, Handler> = {
	problem_upsert: {
		send: (rows) => solvedacClient.upsertProblems(rows.map(upsertPayload)),
		rowKey: (row) => upsertPayload(row).problemId,
		resultKey: (r) => r.problemId ?? "",
		decide: decideUpsert,
	},
	problem_remove: {
		send: (rows) => solvedacClient.removeProblems(rows.map((r) => r.payload as string)),
		rowKey: (row) => row.payload as string,
		resultKey: (r) => r.problemId ?? "",
		decide: decideRemove,
	},
	standing: {
		send: (rows) => solvedacClient.postStandings(rows.map(standingPayload)),
		rowKey: (row) => `${standingPayload(row).accountId}|${standingPayload(row).problemId}`,
		resultKey: (r) => `${r.accountId}|${r.problemId}`,
		decide: decideStanding,
	},
	account_remove: {
		send: (rows) => solvedacClient.removeAccounts(rows.map((r) => r.payload as string)),
		rowKey: (row) => row.payload as string,
		resultKey: (r) => r.accountId ?? "",
		decide: decideRemove,
	},
};

/** 전송 중 같은 행이 다시 적재됐다면(payload가 바뀜) 건드리지 않도록 id와 payload 스냅샷으로 매칭한다. */
const sameRow = (row: Row) =>
	and(
		eq(solvedacOutbox.id, row.id),
		sql`${solvedacOutbox.payload} = ${JSON.stringify(row.payload)}::jsonb`
	);

async function deleteRow(row: Row): Promise<boolean> {
	const r = await db
		.delete(solvedacOutbox)
		.where(sameRow(row))
		.returning({ id: solvedacOutbox.id });
	return r.length > 0;
}

async function backoffRows(rows: Row[], code: string): Promise<void> {
	for (const row of rows) {
		await db
			.update(solvedacOutbox)
			.set({
				attempts: row.attempts + 1,
				nextAttemptAt: new Date(Date.now() + backoffMs(row.attempts + 1)),
				lastError: code,
			})
			.where(sameRow(row));
	}
}

async function failRow(row: Row, code: string): Promise<boolean> {
	const r = await db
		.update(solvedacOutbox)
		.set({ failedPermanently: true, lastError: code })
		.where(sameRow(row))
		.returning({ id: solvedacOutbox.id });
	return r.length > 0;
}

async function applyOutcome(row: Row, o: Outcome): Promise<boolean> {
	if (o.t === "backoff") {
		await backoffRows([row], o.code);
		return false;
	}
	const matched = o.t === "delete" ? await deleteRow(row) : await failRow(row, o.code);
	if (!matched) return false;
	await o.after?.();
	return o.t === "delete";
}

async function applyResults(handler: Handler, rows: Row[], results: Result[]): Promise<number> {
	const byKey = new Map(results.map((r) => [handler.resultKey(r), r]));
	let sent = 0;
	for (const row of rows) {
		const r = byKey.get(handler.rowKey(row));
		const outcome: Outcome = r ? handler.decide(row, r) : { t: "backoff", code: "MISSING_RESULT" };
		if (await applyOutcome(row, outcome)) sent++;
	}
	return sent;
}

type BatchResult = { sent: number; pauseMs: number | null };

async function failSingle(row: Row, code: string): Promise<void> {
	if (!(await failRow(row, code))) return;
	if (row.kind === "problem_upsert") {
		await markProblemRefused(Number(upsertPayload(row).problemId), code);
	}
}

async function onRequestError(
	handler: Handler,
	rows: Row[],
	e: SolvedacError,
	ctx: DrainCtx
): Promise<BatchResult> {
	if (e.kind === "rate_limited") {
		return {
			sent: 0,
			pauseMs: e.retryAfterSec === null ? DEFAULT_RATE_LIMIT_PAUSE_MS : e.retryAfterSec * 1000,
		};
	}
	if (e.kind === "forbidden" || e.kind === "unauthorized") {
		return { sent: 0, pauseMs: FORBIDDEN_PAUSE_MS };
	}
	if (e.kind === "bad_request") {
		if (rows.length === 1) {
			await failSingle(rows[0], e.code);
			return { sent: 0, pauseMs: null };
		}
		return sendEach(handler, rows, ctx);
	}
	await backoffRows(rows, e.code);
	return { sent: 0, pauseMs: null };
}

async function sendEach(handler: Handler, rows: Row[], ctx: DrainCtx): Promise<BatchResult> {
	let sent = 0;
	for (const row of rows) {
		if (ctx.stopped || Date.now() >= ctx.deadline) break;
		const r = await sendBatch(handler, [row], ctx);
		sent += r.sent;
		if (r.pauseMs !== null) return { sent, pauseMs: r.pauseMs };
	}
	return { sent, pauseMs: null };
}

async function sendBatch(handler: Handler, rows: Row[], ctx: DrainCtx): Promise<BatchResult> {
	try {
		const results = await handler.send(rows);
		const remaining = getLastRateLimitRemaining();
		if (remaining !== null && remaining < RATE_LIMIT_FLOOR) ctx.stopped = true;
		return { sent: await applyResults(handler, rows, results), pauseMs: null };
	} catch (e) {
		if (e instanceof SolvedacError) return onRequestError(handler, rows, e, ctx);
		throw e;
	}
}

function dueRows(kind: SolvedacOutboxKind): Promise<Row[]> {
	return db
		.select()
		.from(solvedacOutbox)
		.where(
			and(
				eq(solvedacOutbox.kind, kind),
				eq(solvedacOutbox.failedPermanently, false),
				lte(solvedacOutbox.nextAttemptAt, sql`now()`)
			)
		)
		.orderBy(asc(solvedacOutbox.id))
		.limit(BATCH_LIMIT);
}

export async function drainOutboxOnce(
	opts: { timeBudgetMs?: number } = {}
): Promise<{ sent: number; pausedUntil: number | null }> {
	const ctx: DrainCtx = {
		deadline: Date.now() + (opts.timeBudgetMs ?? TIME_BUDGET_MS),
		stopped: false,
	};
	let sent = 0;
	for (const kind of KIND_ORDER) {
		if (ctx.stopped || Date.now() >= ctx.deadline) break;
		const rows = await dueRows(kind);
		if (rows.length === 0) continue;
		const r = await sendBatch(HANDLERS[kind], rows, ctx);
		sent += r.sent;
		if (r.pauseMs !== null) return { sent, pausedUntil: Date.now() + r.pauseMs };
	}
	return { sent, pausedUntil: null };
}
