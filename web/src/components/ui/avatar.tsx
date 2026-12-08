"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

// Radix Avatar는 이미지를 하이드레이션 뒤 로드 확인이 끝나야 그려서, 새로고침 때마다 이니셜이
// 먼저 보였다가 사진으로 바뀌었다. 여기서는 서버 HTML에 <img>를 바로 넣어 브라우저가 곧장
// 그리게 하고, 이니셜은 그 아래에 깔아 두어 사진이 없거나 실패할 때만 보이게 한다.

function Avatar({ className, ...props }: React.ComponentProps<"span">) {
	return (
		<span
			data-slot="avatar"
			className={cn(
				"relative flex size-8 shrink-0 overflow-hidden rounded-full border border-border",
				className
			)}
			{...props}
		/>
	);
}

function AvatarImage({ className, src, alt, ...props }: React.ComponentProps<"img">) {
	const ref = React.useRef<HTMLImageElement>(null);
	const [failedSrc, setFailedSrc] = React.useState<string | null>(null);

	// 하이드레이션 전에 이미 실패한 이미지는 onError를 놓치므로 마운트 때 한 번 확인한다.
	React.useEffect(() => {
		const img = ref.current;
		if (img && typeof src === "string" && img.complete && img.naturalWidth === 0) {
			setFailedSrc(src);
		}
	}, [src]);

	if (typeof src !== "string" || src === "" || failedSrc === src) return null;

	return (
		// biome-ignore lint/performance/noImgElement: 외부 URL 아바타를 서버 HTML에 그대로 넣기 위해 일반 img를 쓴다.
		<img
			ref={ref}
			data-slot="avatar-image"
			src={src}
			alt={alt}
			onError={() => setFailedSrc(src)}
			// 투명한 사진 뒤로 이니셜이 비치지 않도록 불투명 배경을 깐다.
			className={cn(
				"absolute inset-0 aspect-square size-full object-cover bg-background",
				className
			)}
			{...props}
		/>
	);
}

function AvatarFallback({ className, ...props }: React.ComponentProps<"span">) {
	return (
		<span
			data-slot="avatar-fallback"
			className={cn(
				"bg-secondary text-secondary-foreground flex size-full items-center justify-center rounded-full",
				className
			)}
			{...props}
		/>
	);
}

export { Avatar, AvatarFallback, AvatarImage };
