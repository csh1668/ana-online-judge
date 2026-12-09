# CLAUDE.md

ANA Online Judge는 동아리 프로그래밍 대회 개최나 프로그래밍 교육을 위해 만들어진 온라인 저지 시스템입니다.

## 코드 스타일

### 1. 주석을 장황하게 설명하지 않는다.

핵심만 간결하게 설명하고, 실측 결과나 사고 등을 일일히 기술하지 않는다.
주석이 필요한 경우에는 가능한 한 한 줄에서 세 줄 정도를 유지한다.

### 2. 코드나 커밋 메시지에 특수 문자나 키보드로 타이핑 하기 어려운 문자를 사용하지 않는다.

예를 들어 → 대신 ->를 사용한다.


## 팁

### 1. 코드 검증
- `web`: `cd web && pnpm lint:fix`
- `judge`: `cd judge && cargo fmt && cargo check`
- 변경 사항 적용 이후에는 항상 코드를 검증해야 합니다.

### 2. 아키텍쳐
- 사용자(브라우저)는 `web`(Next.js 앱)으로 접속합니다. DB는 PostgreSQL를 사용하고, 파일 저장은 MinIO를 사용합니다.
- Redis에서 채점 작업을 큐잉합니다. `judge`(Rust 앱)에서 제출한 코드를 채점합니다.

### 2-1. Web 아키텍쳐
- 서비스 레이어(`web/src/lib/services/`): 순수 비즈니스 로직들은 서비스 레이어에 구현합니다(인증, 사용자 세션 관리, 캐시 무효화 등 제외). 서버 액션과 REST API 라우트에서 이 로직을 사용합니다.
- 서버 액션(`web/src/actions/`): 웹에서 데이터에 접근할때 사용하며, 특별한 경우가 아니면 Type 레벨로 서비스 레이어를 래핑하는 형태여야 합니다(예: `Parameters<typeof libFn>`). 인증이나 사용자 세션 관리, 캐시 무효화 등만 붙입니다.
- REST API(`web/src/app/api/v1/admin/`): `cli`나 `ext`, 공용 API에서 사용합니다.
- API Routes(`web/src/app/api/`): 파일 업로드 및 다운로드, 스트리밍 등에 사용합니다.
- 데이터베이스 스키마는 모두 `web/src/db/schema.ts` 한 파일에 정리되어있고, Drizzle ORM을 사용합니다.
- UI: shadcn을 사용합니다. UI 디자인 규칙은 `docs/design-system.md`를 참고합니다. 공용 컴포넌트를 우선 재사용합니다. 각 페이지마다 즉흥적인 새 패턴을 쓰지 않고 가까운 기존 페이지를 참고하여 개발합니다.

### 2-2. Judge 아키텍쳐
- isolate를 이용해서 샌드박스를 구현했습니다.


## 개발 스타일

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.


