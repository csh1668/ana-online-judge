"use client";

import { useCallback, useEffect, useState } from "react";
import {
	PROBLEM_LAYOUT_COOKIE,
	type ProblemLayoutMode,
	parseProblemLayoutMode,
} from "@/lib/problem-layout";

/** 예전 버전이 쓰던 localStorage 키. 쿠키가 없을 때 한 번 옮겨 온다. */
const LEGACY_STORAGE_KEY = "problem-layout-mode";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function writeLayoutCookie(mode: ProblemLayoutMode) {
	// biome-ignore lint/suspicious/noDocumentCookie: 서버가 첫 렌더에서 읽을 수 있도록 쿠키로 저장한다.
	document.cookie = `${PROBLEM_LAYOUT_COOKIE}=${mode}; path=/; max-age=${COOKIE_MAX_AGE}; samesite=lax`;
}

/** initialMode는 서버가 쿠키에서 읽은 값이라 첫 화면부터 저장된 보기로 그려진다. */
export function useProblemLayout(initialMode: ProblemLayoutMode) {
	const [mode, setModeState] = useState<ProblemLayoutMode>(initialMode);
	const [isNarrow, setIsNarrow] = useState(false);

	useEffect(() => {
		const hasCookie = document.cookie
			.split("; ")
			.some((c) => c.startsWith(`${PROBLEM_LAYOUT_COOKIE}=`));
		if (!hasCookie) {
			const legacy = parseProblemLayoutMode(localStorage.getItem(LEGACY_STORAGE_KEY));
			if (legacy) {
				setModeState(legacy);
				writeLayoutCookie(legacy);
			}
		}

		const mql = window.matchMedia("(max-width: 1023px)");
		setIsNarrow(mql.matches);
		const handler = (e: MediaQueryListEvent) => setIsNarrow(e.matches);
		mql.addEventListener("change", handler);
		return () => mql.removeEventListener("change", handler);
	}, []);

	const setMode = useCallback((m: ProblemLayoutMode) => {
		setModeState(m);
		writeLayoutCookie(m);
	}, []);

	const effectiveMode = isNarrow ? "single" : mode;

	return { mode: effectiveMode, setMode, isNarrow };
}
