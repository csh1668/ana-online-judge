/** 본인이 바꿀 수 있는 프로필 필드. 순수 모듈(테스트가 node로 직접 import한다). */
export type ProfileUpdate = { name?: string; bio?: string | null };

/**
 * 서버 액션 인자는 런타임에 타입 검사가 없다. role 같은 다른 컬럼이 그대로 update에 들어가지
 * 않도록 이름·자기소개만, 타입이 맞을 때만 골라 낸다.
 */
export function pickProfileUpdate(data: ProfileUpdate): ProfileUpdate {
	const picked: ProfileUpdate = {};
	if (typeof data.name === "string") picked.name = data.name;
	if (data.bio === null || typeof data.bio === "string") picked.bio = data.bio;
	return picked;
}
