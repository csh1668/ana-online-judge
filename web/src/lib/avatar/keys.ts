/** 프로필 사진 객체 키 규칙. 순수 모듈(테스트가 node로 직접 import한다). */

export const AVATAR_PREFIX = "images/avatars/";
const SERVED_PREFIX = "/api/images/";

export function avatarUserPrefix(userId: number): string {
	return `${AVATAR_PREFIX}${userId}/`;
}

export function avatarObjectKey(userId: number, nowMs: number, rand: string): string {
	return `${avatarUserPrefix(userId)}${nowMs}-${rand}.webp`;
}

/** 기존 `getImageUrl`과 같은 형식의 서빙 URL. */
export function avatarUrlForKey(key: string): string {
	return `${SERVED_PREFIX}${encodeURIComponent(key)}`;
}

/** 서빙 URL에서 아바타 객체 키를 꺼낸다. 아바타가 아니면 null. */
export function avatarKeyFromUrl(url: string | null | undefined): string | null {
	if (!url?.startsWith(SERVED_PREFIX)) return null;
	let key: string;
	try {
		key = decodeURIComponent(url.slice(SERVED_PREFIX.length));
	} catch {
		return null;
	}
	return key.startsWith(AVATAR_PREFIX) ? key : null;
}

/** 그 사용자 폴더 아래의 아바타일 때만 키를 돌려준다(다른 사람 파일을 지우지 않도록). */
export function ownedAvatarKey(userId: number, url: string | null | undefined): string | null {
	const key = avatarKeyFromUrl(url);
	return key?.startsWith(avatarUserPrefix(userId)) ? key : null;
}

/** 링크 붙여넣기 시절의 외부 URL인지. */
export function isExternalAvatarUrl(url: string | null | undefined): boolean {
	return !!url && !url.startsWith(SERVED_PREFIX);
}

/** 업로드 직후 DB 반영 전 객체를 GC가 지우지 않도록 두는 유예. */
export const AVATAR_GC_GRACE_MS = 3_600_000;

/**
 * GC 대상 고르기: 어떤 avatar_url도 가리키지 않고 유예 시간보다 오래된 객체 키.
 * referenced는 목록에 있는 객체 중 참조되는 수.
 * 참조가 하나도 없으면(잘못된 DB 등) 전부 지우는 사고를 막기 위해 아무것도 고르지 않는다.
 */
export function selectOrphanAvatarKeys(
	objects: { key: string; lastModified: Date }[],
	avatarUrls: (string | null)[],
	nowMs: number
): { orphans: string[]; referenced: number; skipped: boolean } {
	const live = new Set<string>();
	for (const url of avatarUrls) {
		const key = avatarKeyFromUrl(url);
		if (key) live.add(key);
	}
	if (live.size === 0 && objects.length > 0) {
		return { orphans: [], referenced: 0, skipped: true };
	}
	const cutoff = nowMs - AVATAR_GC_GRACE_MS;
	const orphans: string[] = [];
	let referenced = 0;
	for (const o of objects) {
		if (live.has(o.key)) referenced++;
		else if (o.lastModified.getTime() < cutoff) orphans.push(o.key);
	}
	return { orphans, referenced, skipped: false };
}
