import sharp from "sharp";

export const AVATAR_MAX_INPUT_BYTES = 5 * 1024 * 1024;
export const AVATAR_SIZE = 256;
export const AVATAR_MAX_INPUT_PIXELS = 40_000_000;

/**
 * 업로드한 사진을 256×256 WebP로 만든다. EXIF 방향을 적용한 뒤 가운데 기준 정사각으로 자르고,
 * 메타데이터(위치 정보 등)는 붙이지 않는다. 애니메이션은 첫 프레임만 쓴다. 오류는 그대로 던진다.
 */
export async function normalizeAvatar(input: Buffer): Promise<Buffer> {
	return sharp(input, { limitInputPixels: AVATAR_MAX_INPUT_PIXELS, animated: false })
		.rotate()
		.resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "centre" })
		.webp({ quality: 85 })
		.toBuffer();
}
