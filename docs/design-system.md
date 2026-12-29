# AOJ 디자인 시스템 규칙

이 문서는 AOJ 웹 UI 작업 시 반드시 지켜야 할 디자인 규칙을 정리합니다. shadcn/ui 기본값을 그대로 쓰지 말고 아래 규칙을 따르세요.

## 코어 철학

1. **기본 디자인 회피** — Tailwind/shadcn 기본값(둥근 모서리, blurred 섀도우, 반투명, 그라데이션)을 피합니다.
2. **Swiss/Grid 기조** — 0에 가까운 radius, 굵은 경계선 대신 얇고 옅은 선, 오프셋 하드 섀도우, 모노스페이스 메타데이터.
3. **ANA 정체성** — 동아리 홈페이지([anacnu.kr](https://anacnu.kr))의 네이비 팔레트와 시각적 연속성을 유지.
4. **SOFT Swiss** — 학생이 운영하는 따뜻한 서비스라는 점을 반영해 과도하게 권위적·엄격한 스타일은 피합니다.

## 색상 팔레트 (토큰은 `web/src/app/globals.css` 참고)

### Light
- `--background: #F9F7F7` 오프화이트
- `--foreground: #112D4E` 딥 네이비
- `--primary: #112D4E`
- `--secondary: #DBE2EF` 옅은 블루그레이
- `--muted-foreground: #3F72AF` 미디엄 블루 (메타데이터)
- `--accent: #3F72AF`
- `--border: #DBE2EF` — **기본 경계선은 항상 옅은 색**. 딥 네이비 테두리를 전역적으로 사용하지 않음.
- `--header: #112D4E` / `--header-foreground: #F9F7F7` — 사이트 헤더 전용

### Dark
- `--background: #0F1A2E`
- `--foreground: #E8ECF4`
- `--primary: #E8ECF4` (다크에서는 반전 — 솔리드 버튼/테이블 헤더용)
- `--header: #0A1629` — **다크에서 헤더는 배경보다 더 어두운 네이비**. `bg-primary`를 헤더에 쓰지 말 것.
- `--header-foreground: #E8ECF4`
- `--border: #2A4065`

### Verdict 색상 (채점 결과 전용, 절대 중앙화 유지)
- 13개 상태 모두 `--verdict-{key}` / `--verdict-{key}-bg` 토큰으로 선언됨
- 키: `accepted`, `wrong`, `tle`, `mle`, `runtime`, `compile`, `presentation`, `partial`, `pending`, `skipped`
- **원칙: 채도 낮춘 인쇄물 잉크 느낌**. `bg-emerald-500` 같은 Tailwind 기본 팔레트 절대 사용 금지.

## 타이포그래피

| 용도 | 폰트 | 크기 | 무게 |
|---|---|---|---|
| 로고 (헤더) | `AojSymbol` 28px + Mulmaru | 24px | normal |
| 페이지 타이틀 | Pretendard | 2xl | bold, tracking-tight |
| 섹션 타이틀 | Pretendard | lg | semibold |
| 본문 | Pretendard | sm | normal |
| 메타 (path/tag/테이블 헤더) | Geist Mono | xs | uppercase, tracking-wider |
| 랭킹·점수·카운터 | Mulmaru | 4xl~5xl | extrabold |

**Mulmaru 사용 규칙:** 로고와 큰 숫자 디스플레이(랭킹, 점수, 카운터, 타이머)에만 사용. 본문·제목에 쓰지 말 것.

- `--font-mono` 스택 끝에 Pretendard가 있어 mono 문맥의 한글(표 헤더 등)은 Pretendard로 렌더된다. Geist Mono에는 한글이 없다.
- `body { word-break: keep-all; overflow-wrap: anywhere }` — 한국어 단어 중간 줄바꿈 금지. 좁은 폭에서 텍스트가 세로로 쪼개지면 flex 컨테이너에 `flex-wrap`이 빠진 것.

## 형태 규칙

### Radius
- **기본 2px** (`--radius: 2px`, 토큰 `rounded-[2px]`)
- **0px**: 배지, 테이블 셀
- **`rounded-full`**: 아바타, 스위치, 라디오만 예외 허용
- `rounded-xl` / `rounded-lg` / `rounded-md` 같은 shadcn 기본값 절대 사용 금지 (grep으로 검증)

### Border
- **기본은 `border border-border`** (= 1px, 옅은 블루그레이)
- 강조가 필요한 경우에만 `border-primary` (테이블 헤더 solid 바, 탭 액티브 하단 바, primary 버튼 등)
- 두께는 **1px 기본**, 얇은 입력 필드는 `border-[1.5px]`, 탭 액티브는 `border-b-[3px]`
- **딥 네이비 테두리를 전역 기본으로 사용하지 않습니다.** 이전 시안에서 사용자가 거부한 것.

### Shadow
오프셋 하드 섀도우만 사용. Blurred 섀도우(`shadow-xs`, `shadow-sm` Tailwind 기본) 사용 금지.

```
--shadow-sm:  2px 2px 0 var(--secondary)
--shadow-md:  3px 3px 0 var(--secondary)  /* 카드, 버튼 기본 */
--shadow-lg:  5px 5px 0 var(--primary)     /* 호버 */
--shadow-xl:  6px 6px 0 var(--primary)     /* 다이얼로그 */
```

버튼 인터랙션 규칙: `hover`로 섀도우 3px→5px 확장, `active`로 `translate-x-[3px] translate-y-[3px] shadow-none` (눌린 느낌).

예외: `table-scroll-hint`(가로 스크롤 단서, 12px `--primary` 14% 그라데이션)는 elevation이 아니라 affordance이므로 허용. 다른 그라데이션은 여전히 금지.

## 컴포넌트별 주요 규칙

- **Button default**: `bg-primary text-primary-foreground border border-primary shadow-md`
- **Button outline**: `border-[1.5px] border-border` (진한 네이비 아님)
- **Card**: `border border-border shadow-md rounded-[2px]`. 강조 variant는 `border-b-4 border-b-primary`.
- **Input/Textarea/Select**: `border-[1.5px] border-input`, 포커스 시 `border-accent shadow-[3px_3px_0_var(--muted)]` (ring 대신 오프셋 섀도우)
- **Table**: thead는 `bg-primary text-primary-foreground font-mono uppercase`, tbody는 `border-b border-border` (옅은 선), zebra striping 금지
  - **컬럼 너비 (필수)**: `<Table>`은 `table-fixed`. 가변 컬럼(제목·이름) **정확히 1개**만 폭 생략, 나머지 `<TableHead>` 전부 `w-[Npx]`. `<Table className="min-w-[Mpx]">`, `M = max(640, 고정 폭 합 + 240)`. 표준 폭: 아이디/숫자 80, 사용자명 140~160, Badge/Select 120~160, 날짜 150~180, icon action 80. 레퍼런스: `components/submissions/submission-row.tsx`, `components/problems/problem-list-table.tsx`.
  - **셀 넘침**: `TableCell` 기본이 `whitespace-nowrap overflow-hidden text-ellipsis`라 넘치는 텍스트는 잘린다. 가변 텍스트 셀은 `<div className="block truncate" title={value}>`로 감싸 툴팁을 제공. 줄바꿈이 필요하면 `whitespace-normal`.
  - **래퍼 금지**: `<Table>`을 `<div className="rounded-md border">`로 감싸지 않는다. 컨테이너가 테두리·스크롤·스크롤 힌트를 그린다.
  - **빈 상태**: 표 밖에서 `<EmptyState>`. 필터 결과 없음처럼 표 안이어야 하면 `<TableCell colSpan className="whitespace-normal"><EmptyState className="py-8">`.
- **Dialog**: 오버레이 `bg-primary/40` (black 아님), 콘텐츠 `shadow-xl` (6px 오프셋), 헤더 하단 `border-b-4 border-primary`
- **Tabs**: shadcn pill 스타일 완전 폐기. `border-b border-border`의 밑줄 + 액티브 탭은 `border-b-[3px] border-primary` (브라우저 탭 느낌)
- **Header**: `bg-header text-header-foreground` (사이트 정체성 전용 토큰, `bg-primary` 아님). 액티브 메뉴는 `::after` pseudo-element로 3px 하단 바.
- **Badge**: `variant="verdict"` + `verdict={Verdict}` prop으로 채점 결과 렌더. 하드코딩 금지. `VERDICT_LABELS`는 `web/src/components/ui/badge.tsx`에서 re-export.
- **Alert / Toast**: `border-l-4`로 variant 구분. 색상은 verdict 토큰 재사용 (accent/verdict-accepted/verdict-tle/verdict-wrong).
- **Tooltip**: `bg-primary text-primary-foreground rounded-[2px]` 솔리드 네이비 칩.

## 금지 목록 (grep으로 검증)

절대 신규 코드에 들어가면 안 되는 것:

```
bg-(emerald|rose|amber|orange|purple|pink|red|yellow|green|blue|gray)-[0-9]
rounded-xl
rounded-lg
rounded-md                # 토큰 매핑으로 2px 되지만 명시적으로 rounded-[2px] 사용
backdrop-blur
bg-background/95
shadow-xs
```

## Verdict 렌더 규칙 (중요)

채점 결과를 렌더하는 모든 곳은 `<Badge variant="verdict" verdict={verdict}>`를 사용합니다. 예:

```tsx
import { Badge, VERDICT_LABELS } from "@/components/ui/badge";
import type { Verdict } from "@/db/schema";

<Badge variant="verdict" verdict={submission.verdict as Verdict}>
  {customLabel /* 옵션, 기본은 자동 한글 라벨 */}
</Badge>
```

절대 해서는 안 되는 것:
- 로컬에 `VERDICT_LABELS` 맵을 다시 선언
- `bg-emerald-500` 같은 하드코딩으로 verdict 렌더
- verdict 색상을 Tailwind 팔레트로 표현

라벨 추가/변경이 필요하면 `web/src/components/ui/badge.tsx`의 `VERDICT_LABELS` 한 곳만 수정.

## 다크 모드 규칙

- **헤더는 절대 `bg-primary` 사용 금지.** 다크에서 `--primary`가 오프화이트로 반전되어 헤더가 너무 밝아짐. `bg-header` 전용 토큰을 사용.
- 다크모드 verdict는 채도보다 lightness를 올려서 대비 확보 (이미 토큰에 반영됨).
- 다크모드 섀도우는 `secondary` 대신 `accent` 기반 (이미 토큰에 반영됨).

## 검증 체크리스트

새 UI를 작성한 후:

```bash
cd web && pnpm lint:fix && pnpm exec tsc --noEmit && pnpm lint:design   # 전부 0 violations
```

규칙 목록과 예외는 `web/scripts/lint-design.mjs`, `web/scripts/lint-design.allow.txt`.

## 페이지 레이아웃 패턴 (반드시 mimic할 것)

모든 페이지는 `PageShell`(`@/components/layout/page-shell`)로 감싸고, 메인 카드의 제목은 `PageHeader`(`@/components/layout/page-header`)로 그린다. 즉흥적 wrapper·제목 스타일 금지.

| 페이지 유형 | Reference | PageShell width | 구조 |
|---|---|---|---|
| 목록 | `app/practices/page.tsx`, `app/problems/page.tsx` | `default` | `<PageShell breadcrumb>` → `<Card>` → `<PageHeader title description? actions?>` → `<CardContent>` (툴바 `mb-4` → 표 → `<PaginationLinks>`) |
| 상세 | `app/contests/[id]/page.tsx` | `default` (문제 상세만 `wide`) | `<PageShell>` → `<Card>` (`PageHeader` title+meta+actions / `CardContent` 본문) → 섹션 `<Card>` (`CardHeader`+`CardTitle` 기본) |
| 생성/편집 | `app/practices/new/page.tsx` | `narrow` | `<PageShell>` → `<Card>` → `<PageHeader title="새 X" / "편집">` → `<CardContent>` 폼 |
| admin | `app/admin/problems/page.tsx` | `fluid` | 공개 목록과 동일, 폭은 admin layout이 준다 |

### 제목 위계

| 레벨 | 스타일 | 컴포넌트 |
|---|---|---|
| 페이지 제목 (페이지당 1개) | `text-2xl font-bold tracking-tight` `<h1>` | `PageHeader` |
| 섹션 제목 (카드 헤더) | `text-lg font-semibold tracking-tight` | `CardTitle` 기본값 |
| 하위 소제목 (카드 본문 내) | `text-sm font-semibold` | `<h3>` |
| 메타 라벨 | `font-mono text-xs uppercase tracking-wider text-muted-foreground` | — |

### 수직 리듬 (고정)

페이지 상단 32 · breadcrumb→카드 16 · 카드 패딩 20 · 제목→본문 20(`Card gap-5`) · 툴바→표 16 · 표→페이지네이션 24 · 카드↔카드 24. `CardHeader`에 `pb-*`/`space-y-*`/`flex-row`를 덧붙이지 말 것.

### Breadcrumb 규칙

1. 세그먼트 = URL 경로 중 이동 가능한 페이지. 마지막은 현재 페이지(링크 없음).
2. 라벨 = 그 페이지로 가는 nav(헤더/사이드바/푸터)의 라벨과 동일 문자열. (문제 / 문제 출처 / 문제집 / 알고리즘 분류 / 난이도 분류 / 대회 / 연습 / 제출 현황 / 랭킹 / 플레이그라운드 / 창작마당 / 채점 정보 / 채점 상태 / 업데이트 내역 / API 문서 / 알림 / 설정 / 관리자)
3. 링크 없는 중간 세그먼트 금지(예외: `/profile`의 "프로필").
4. 생성 = "새 X", 편집 = "편집".
5. "문제" 드롭다운 하위 메뉴는 최상위 세그먼트("홈 › 문제 출처").
6. layout이 셸을 제공하는 영역(창작마당 문제/그룹)은 탭 라벨이 마지막 세그먼트로 자동 붙는다.

### 필수 공용 컴포넌트 (재사용 — 절대 자체 구현 금지)

| 용도 | 컴포넌트 | 위치 |
|---|---|---|
| 페이지 셸 | `<PageShell breadcrumb width?>` | `@/components/layout/page-shell` |
| 페이지 제목 | `<PageHeader title description? meta? actions?>` | `@/components/layout/page-header` |
| 빵부스러기 (셸 밖에서 직접 쓸 일은 거의 없음) | `<PageBreadcrumb items>` | `@/components/layout/page-breadcrumb` |
| 빈 상태 | `<EmptyState action?>` | `@/components/ui/empty-state` |
| 대회/연습 상태 | `<ContestStatusBadge status>` | `@/components/contests/contest-status-badge` |
| 날짜 | `formatDateTime` / `formatDate` / `formatRelative` | `@/lib/format-date` |
| 페이지네이션 | `<PaginationLinks currentPage totalPages buildHref>` | `@/components/ui/pagination-links` |
| 문제 목록 표 | `<ProblemListTable problems userProblemStatuses>` | `@/components/problems/problem-list-table` |
| 문제 행 | `<ProblemTitleCell …>` | `@/components/problems/problem-title-cell` |
| 문제 선택 다이얼로그 | `<ProblemPickerDialog …>` | `@/components/practices/problem-picker-dialog` |
| 진행률 | `<Progress>` / `<ProgressBar>` | `@/components/ui/progress`, `progress-bar` |
| CAPTCHA | `<TurnstileWidget>` + `assertTurnstile` | `@/components/turnstile-widget`, `@/lib/turnstile-guard` |
| Markdown | `<MarkdownRenderer content inline?>` | `@/components/markdown-renderer` |

문제집/연습/대회/출처 등 **문제를 행 단위로 보여주는 모든 페이지는 `ProblemListTable`을 재사용**합니다. plain `<ol><li>` 또는 자체 테이블 구현 금지.

### Form 패턴 (생성/편집)

- **생성과 편집은 동일한 Form 컴포넌트**를 `mode: 'create' | 'edit'` 디스크리미네이티드 유니온 prop으로 분기. 두 개 컴포넌트로 쪼개지 말 것 (예: `*-form.tsx`만, `*-create-form.tsx` + `*-edit-form.tsx` X)
- **Turnstile은 `mode === 'create'`일 때만** 렌더 (편집은 재인증된 세션에서 일어나는 행위)
- **"문제 추가" 버튼 위치**: 문제 카운트 라벨과 같은 row, `flex items-center justify-between`. 별도 row나 카드 외부에 두지 말 것
- **제출 후 redirect**: 생성 → `router.push(\`/<domain>/${id}\`)` (NOT `/edit`). 편집 → `router.refresh()` 또는 동일 detail로 push
- **선택된 문제 row 렌더**: A/B/C 라벨(인덱스 기반) + ID + `<ProblemTitleCell>` + X 제거 버튼. 드래그앤드롭 reorder가 필요한 경우 `@dnd-kit` (handle은 행 맨 왼쪽 `<GripVertical>`)

### 공통 금지 사항 (페이지 레벨)

- 목록 행에 `description` 같은 부가 줄 추가 → 다른 목록과 row height 깨짐. 메인 라벨 한 줄만.
- 상세 페이지에서 헤더 카드와 본문 카드 분리 → 단일 `<Card>` 안에서 `CardHeader` + `CardContent`로 통합.
- `<Progress>` 같은 공용 컴포넌트의 색상을 페이지에서 override → 토큰 자체를 수정.
- 진행률·완료율을 헤더 카드의 큰 progress bar로 표시 → 각 행의 `isSolved` ✓로 충분, 헤더는 메타데이터만.
- **`<Table>`을 컬럼 너비 명시 없이 사용 → 컬럼이 균등 분할되어 내부 Select/Badge/icon이 인접 컬럼을 침범**. 위 Table 규칙 참조.
- `<Table>` 래퍼 div, `CardHeader` 보정 클래스, `<h1 className="text-3xl">`, `toLocaleString("ko-KR")` — 전부 `pnpm lint:design`이 잡는다.