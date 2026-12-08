import "server-only";

import { randomBytes } from "node:crypto";
import { and, eq, isNotNull, isNull, notLike } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
	AVATAR_PREFIX,
	avatarObjectKey,
	avatarUrlForKey,
	avatarUserPrefix,
	ownedAvatarKey,
	selectOrphanAvatarKeys,
} from "@/lib/avatar/keys";
import { AVATAR_MAX_INPUT_BYTES, normalizeAvatar } from "@/lib/avatar/normalize";
import {
	deleteAllWithPrefix,
	deleteFile,
	listObjectsWithDetails,
	uploadImage,
} from "@/lib/storage";
import { detectImageType } from "@/lib/upload-safety";

/** 사용자에게 그대로 보여도 되는 메시지만 담는다. */
export class AvatarError extends Error {}

async function deleteQuietly(key: string | null): Promise<void> {
	if (!key) return;
	try {
		await deleteFile(key);
	} catch (err) {
		// 남은 객체는 GC가 지운다.
		console.error("[avatars] old object delete failed", { key, err });
	}
}

async function toAvatarWebp(input: Buffer): Promise<Buffer> {
	if (input.length > AVATAR_MAX_INPUT_BYTES) {
		throw new AvatarError("사진은 5MB 이하만 올릴 수 있습니다.");
	}
	if (!detectImageType(input)) {
		throw new AvatarError("JPEG, PNG, GIF, WebP 이미지만 올릴 수 있습니다.");
	}
	try {
		return await normalizeAvatar(input);
	} catch (err) {
		console.warn("[avatars] normalize failed", err);
		throw new AvatarError("사진을 처리하지 못했습니다. 다른 이미지로 시도해 주세요.");
	}
}

/** avatar_url을 바꾸고 이전 값을 돌려준다. 탈퇴했거나 없는 계정이면 undefined. */
async function swapAvatarUrl(
	userId: number,
	avatarUrl: string | null
): Promise<{ previous: string | null } | undefined> {
	return db.transaction(async (tx) => {
		const [row] = await tx
			.select({ avatarUrl: users.avatarUrl })
			.from(users)
			.where(and(eq(users.id, userId), isNull(users.deletedAt)))
			.for("update");
		if (!row) return undefined;
		await tx.update(users).set({ avatarUrl, updatedAt: new Date() }).where(eq(users.id, userId));
		return { previous: row.avatarUrl };
	});
}

/** 사진을 정규화해 저장하고 프로필 사진으로 지정한다. 이전 사진 객체는 지운다. */
export async function setUserAvatar(userId: number, input: Buffer): Promise<{ avatarUrl: string }> {
	const webp = await toAvatarWebp(input);
	const key = avatarObjectKey(userId, Date.now(), randomBytes(4).toString("hex"));
	await uploadImage(key, webp, "image/webp");
	const avatarUrl = avatarUrlForKey(key);

	const swapped = await swapAvatarUrl(userId, avatarUrl);
	if (!swapped) {
		await deleteQuietly(key);
		throw new AvatarError("사용자를 찾을 수 없습니다.");
	}
	await deleteQuietly(ownedAvatarKey(userId, swapped.previous));
	return { avatarUrl };
}

/** 프로필 사진을 비우고 이전 사진 객체를 지운다. */
export async function removeUserAvatar(userId: number): Promise<void> {
	const swapped = await swapAvatarUrl(userId, null);
	if (!swapped) throw new AvatarError("사용자를 찾을 수 없습니다.");
	await deleteQuietly(ownedAvatarKey(userId, swapped.previous));
}

/** 링크 붙여넣기 시절의 외부 URL을 가진 사용자(이전 대상). */
export async function listExternalAvatarUsers(): Promise<{ id: number; avatarUrl: string }[]> {
	const rows = await db
		.select({ id: users.id, avatarUrl: users.avatarUrl })
		.from(users)
		.where(and(isNotNull(users.avatarUrl), notLike(users.avatarUrl, "/api/images/%")))
		.orderBy(users.id);
	return rows.flatMap((r) => (r.avatarUrl ? [{ id: r.id, avatarUrl: r.avatarUrl }] : []));
}

/** 어떤 계정도 쓰지 않고 유예 시간이 지난 아바타 객체를 지운다. */
export async function gcAvatarObjects(opts?: { dryRun?: boolean; now?: number }): Promise<{
	total: number;
	referenced: number;
	orphans: number;
	deleted: number;
}> {
	// 객체 목록을 먼저 읽고 참조를 나중에 읽는다: 그 사이 새로 지정된 사진도 참조로 잡힌다.
	const objects = await listObjectsWithDetails(AVATAR_PREFIX);
	const rows = await db
		.select({ avatarUrl: users.avatarUrl })
		.from(users)
		.where(isNotNull(users.avatarUrl));
	const { orphans, referenced, skipped } = selectOrphanAvatarKeys(
		objects,
		rows.map((r) => r.avatarUrl),
		opts?.now ?? Date.now()
	);

	if (skipped) {
		console.warn("[avatars] gc skipped: no avatar is referenced but objects exist", {
			objects: objects.length,
		});
	}
	let deleted = 0;
	if (!opts?.dryRun) {
		for (const key of orphans) {
			try {
				await deleteFile(key);
				deleted++;
			} catch (err) {
				console.error("[avatars] gc delete failed", { key, err });
			}
		}
	}
	return {
		total: objects.length,
		referenced,
		orphans: orphans.length,
		deleted,
	};
}

/** 탈퇴 정리: 그 사용자의 아바타 객체를 모두 지운다. 오류는 던진다(재시도는 호출자 판단). */
export async function deleteUserAvatarObjects(userId: number): Promise<void> {
	await deleteAllWithPrefix(avatarUserPrefix(userId));
}
