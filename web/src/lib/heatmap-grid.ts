/**
 * 풀이 히트맵 격자. 날짜는 모두 KST 달력 기준이고, 실행 환경(서버 UTC·브라우저)의
 * 타임존과 무관하게 같은 결과를 낸다(서버 렌더와 하이드레이션이 어긋나 깜빡이지 않도록).
 * 순수 모듈(테스트가 node로 직접 import한다).
 */

const KST_DATE = new Intl.DateTimeFormat("en-CA", {
	timeZone: "Asia/Seoul",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

/** 그 시각의 KST 날짜 `YYYY-MM-DD`. */
export function kstDateString(now: Date): string {
	return KST_DATE.format(now);
}

export interface HeatmapCell {
	date: string;
	week: number;
	/** 0 = 일요일 */
	day: number;
}

/**
 * `today`(KST `YYYY-MM-DD`)가 마지막 열에 오도록, 이번 주 일요일에서 `weeks - 1`주 전부터
 * 오늘까지의 칸. 월 라벨은 그 달의 첫 일요일 열에 붙는다.
 */
export function buildHeatmapGrid(
	today: string,
	weeks: number
): { cells: HeatmapCell[]; months: { label: string; week: number }[] } {
	// 날짜만 다루므로 UTC 자정으로 두고 UTC 메서드로만 계산한다.
	const end = new Date(`${today}T00:00:00Z`);
	const start = new Date(end);
	start.setUTCDate(start.getUTCDate() - end.getUTCDay() - (weeks - 1) * 7);

	const cells: HeatmapCell[] = [];
	const months: { label: string; week: number }[] = [];
	let lastMonth = -1;
	for (let week = 0; week < weeks; week++) {
		for (let day = 0; day < 7; day++) {
			const d = new Date(start);
			d.setUTCDate(d.getUTCDate() + week * 7 + day);
			if (d > end) continue;
			cells.push({ date: d.toISOString().slice(0, 10), week, day });
			if (day === 0 && d.getUTCMonth() !== lastMonth) {
				lastMonth = d.getUTCMonth();
				months.push({ label: `${lastMonth + 1}월`, week });
			}
		}
	}
	return { cells, months };
}
