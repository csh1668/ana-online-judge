import "server-only";
import { cookies } from "next/headers";
import {
	PROBLEM_LAYOUT_COOKIE,
	type ProblemLayoutMode,
	parseProblemLayoutMode,
} from "@/lib/problem-layout";

export async function getProblemLayoutMode(): Promise<ProblemLayoutMode> {
	const store = await cookies();
	return parseProblemLayoutMode(store.get(PROBLEM_LAYOUT_COOKIE)?.value) ?? "single";
}
