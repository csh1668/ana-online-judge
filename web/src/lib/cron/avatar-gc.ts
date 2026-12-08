import "server-only";
import { acquireRedisLock, releaseRedisLock } from "@/lib/redis-lock";
import { gcAvatarObjects } from "@/lib/services/avatars";

const LOCK_KEY = "avatar-gc-lock";
const LOCK_TTL_SEC = 3600;

/** 어떤 계정도 쓰지 않는 프로필 사진 객체를 지운다. 여러 인스턴스 중 하나만 돈다. */
export async function runAvatarGc(): Promise<void> {
	const lock = await acquireRedisLock(LOCK_KEY, LOCK_TTL_SEC);
	if (!lock) {
		console.info("[avatar-gc] another worker holds lock; skip");
		return;
	}
	try {
		const result = await gcAvatarObjects();
		console.info("[avatar-gc] done", result);
	} catch (err) {
		console.error("[avatar-gc] failed", err);
	} finally {
		await releaseRedisLock(lock);
	}
}
