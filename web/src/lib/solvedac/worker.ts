import "server-only";
import { acquireRedisLock, releaseRedisLock } from "@/lib/redis-lock";
import { drainOutboxOnce } from "@/lib/services/solvedac-outbox-drain";
import { isSolvedacEnabled } from "./config";

const TICK_MS = 5000;
const LOCK_KEY = "solvedac:outbox";
const LOCK_TTL_SEC = 30;

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;
let pausedUntil = 0;

async function tick(): Promise<void> {
	if (running || !isSolvedacEnabled()) return;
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
