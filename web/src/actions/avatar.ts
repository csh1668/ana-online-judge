"use server";

import { revalidatePath } from "next/cache";
import { getSessionInfo } from "@/lib/auth-utils";
import { AVATAR_MAX_INPUT_BYTES } from "@/lib/avatar/normalize";
import { AvatarError, removeUserAvatar, setUserAvatar } from "@/lib/services/avatars";

type AvatarActionResult<T> = ({ success: true } & T) | { success: false; error: string };

const IMPERSONATING = "대리 로그인 중에는 프로필 사진을 바꿀 수 없습니다.";

async function runAvatarChange<T extends object>(
	change: (userId: number) => Promise<T>
): Promise<AvatarActionResult<T>> {
	const { session, userId } = await getSessionInfo();
	if (!session?.user || userId === null) {
		return { success: false, error: "로그인이 필요합니다. 다시 로그인해 주세요." };
	}
	if (session.user.impersonator) return { success: false, error: IMPERSONATING };
	try {
		const result = await change(userId);
		revalidatePath("/settings");
		if (session.user.username) revalidatePath(`/profile/${session.user.username}`);
		return { success: true, ...result };
	} catch (error) {
		if (error instanceof AvatarError) return { success: false, error: error.message };
		console.error("[avatars] change failed", { userId, error });
		return { success: false, error: "사진을 올리지 못했습니다. 잠시 후 다시 시도해 주세요." };
	}
}

export async function uploadMyAvatarAction(
	formData: FormData
): Promise<AvatarActionResult<{ avatarUrl: string }>> {
	const file = formData.get("file");
	if (!(file instanceof File)) return { success: false, error: "파일이 없습니다." };
	if (file.size > AVATAR_MAX_INPUT_BYTES) {
		return { success: false, error: "사진은 5MB 이하만 올릴 수 있습니다." };
	}
	return runAvatarChange(async (userId) =>
		setUserAvatar(userId, Buffer.from(await file.arrayBuffer()))
	);
}

export async function removeMyAvatarAction(): Promise<AvatarActionResult<object>> {
	return runAvatarChange(async (userId) => {
		await removeUserAvatar(userId);
		return {};
	});
}
