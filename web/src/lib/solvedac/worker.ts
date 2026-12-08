import "server-only";
import { acquireRedisLock, releaseRedisLock } from "@/lib/redis-lock";
import { maybeRunFeedSync } from "@/lib/services/solvedac-feed";
import { maybeRefreshNoRating } from "@/lib/services/solvedac-no-rating";
import { drainOutboxOnce } from "@/lib/services/solvedac-outbox-drain";
import { runDailyReconcile } from "@/lib/services/solvedac-reconcile";
import { isSolvedacEnabled } from "./config";

const TICK_MS = 5000;
const LOCK_KEY = "solvedac:outbox";
const LOCK_TTL_SEC = 60;

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;
let pausedUntil = 0;

async function tick(): Promise<void> {
	if (!isSolvedacEnabled()) return;
	// 피드는 자체 락을 쓰고 아웃박스 전송을 막지 않도록 따로 돌린다.
	void maybeRunFeedSync().catch((e) => console.error("[solvedac] feed sync failed:", e));
	void maybeRefreshNoRating().catch((e) =>
		console.error("[solvedac] no-rating refresh failed:", e)
	);
	if (running) return;
	running = true;
	let lock: Awaited<ReturnType<typeof acquireRedisLock>> = null;
	try {
		lock = await acquireRedisLock(LOCK_KEY, LOCK_TTL_SEC);
		if (!lock) return;
		if (Date.now() >= pausedUntil) {
			const r = await drainOutboxOnce();
			if (r.pausedUntil !== null) pausedUntil = r.pausedUntil;
		}
	} catch (e) {
		console.error("[solvedac] worker tick failed:", e);
	} finally {
		if (lock) await releaseRedisLock(lock).catch(() => {});
		running = false;
	}
}

export function startSolvedacWorker(): void {
	if (timer) return;
	timer = setInterval(() => void tick(), TICK_MS);
}

export function stopSolvedacWorker(): void {
	if (timer) clearInterval(timer);
	timer = null;
}

export function registerSolvedacCron(cron: typeof import("node-cron")): void {
	cron.schedule("30 4 * * *", () => runDailyReconcile().catch(console.error), {
		timezone: "Asia/Seoul",
	});
}
