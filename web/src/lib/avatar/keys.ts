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

/** 링크 붙여넣기 시절의 외부 URL인지. */
export function isExternalAvatarUrl(url: string | null | undefined): boolean {
	return !!url && !url.startsWith(SERVED_PREFIX);
}
