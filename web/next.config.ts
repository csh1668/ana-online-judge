import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	output: "standalone",
	env: {
		NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
	},
	async headers() {
		return [
			{
				source: "/(.*)",
				headers: [
					{ key: "X-Content-Type-Options", value: "nosniff" },
					{ key: "X-Frame-Options", value: "SAMEORIGIN" },
					{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
				],
			},
		];
	},
	outputFileTracingIncludes: {
		"**/*": [
			"./src/lib/workshop/bundled/**/*",
			// sharp의 네이티브 모듈은 libvips 공유 라이브러리를 dlopen으로 불러서 파일 추적에 잡히지 않는다.
			// 빠지면 런타임에 "libvips-cpp.so... No such file"로 프로필 사진 처리가 전부 실패한다.
			// pnpm 저장소 위치: Docker(/app)는 ./node_modules, 로컬 워크스페이스는 ../node_modules.
			"./node_modules/.pnpm/@img+sharp-libvips-*/**/*",
			// Docker에서는 /app이 추적 루트라 ../ 패턴은 빌드 오류가 난다: 로컬 워크스페이스에서만 넣는다.
			...(existsSync(path.join(process.cwd(), "../node_modules/.pnpm"))
				? ["../node_modules/.pnpm/@img+sharp-libvips-*/**/*"]
				: []),
		],
	},
	experimental: {
		serverActions: {
			// Workshop testcase single-file upload is capped at 50 MB;
			// bulk ZIP uploads may aggregate many such files. Leave headroom.
			bodySizeLimit: "60mb",
		},
		// Route Handler multipart body cap (default 10MB). Admin bulk testcase
		// upload aggregates hundreds of MB in a single FormData POST.
		proxyClientMaxBodySize: "512mb",
	},
};

export default nextConfig;
