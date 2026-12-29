interface AojSymbolProps {
	className?: string;
	size?: number;
	/** 고리 안쪽 색. OG 이미지(Satori)는 CSS 변수를 못 읽어 직접 넘긴다. */
	holeColor?: string;
}

// AOJ 심볼: 어두운 배경용으로 원본의 네이비 고리는 currentColor, 고리 안쪽은 배경색을 쓴다.
export function AojSymbol({ className, size, holeColor = "var(--header)" }: AojSymbolProps) {
	return (
		<svg
			viewBox="0 0 120 120"
			width={size}
			height={size}
			fill="currentColor"
			aria-hidden="true"
			className={className}
		>
			<rect
				x="51.4"
				y="55.3"
				width="17.3"
				height="50.4"
				transform="translate(-20.5 140.5) rotate(-90)"
				fill="#405c8b"
			/>
			<rect
				x="69"
				y="11.8"
				width="21.2"
				height="96.3"
				transform="translate(-17.5 37.6) rotate(-24)"
				fill="#e95461"
			/>
			<rect
				x="29.8"
				y="11.8"
				width="21.2"
				height="96.3"
				transform="translate(52.9 131.3) rotate(-156)"
				fill="#06c2b9"
			/>
			<circle cx="60" cy="16" r="16" />
			<circle cx="99.2" cy="104" r="16" />
			<circle cx="20.8" cy="104" r="16" />
			<g fill={holeColor}>
				<circle cx="60" cy="16" r="8" />
				<circle cx="99.2" cy="104" r="8" />
				<circle cx="20.8" cy="104" r="8" />
			</g>
		</svg>
	);
}
