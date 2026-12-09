# ANA Online Judge (AOJ)

충남대학교 알고리즘 동아리 ANA의 대회 개최와 프로그래밍 교육을 위한 온라인 저지입니다.

https://aoj.anacnu.kr

![홈](docs/images/home.png)

## 주요 기능

전체 기능 목록은 [docs/features.md](docs/features.md)에 정리되어 있습니다.

### 문제와 채점

- **다양한 문제 유형**: ICPC, 스페셜 저지(testlib.h, Python 체커), 인터랙티브, 투 스텝, 서브태스크, 전체 채점, Anigma(다중 파일 + make 빌드)을 지원합니다.
- **샌드박스 채점**: Rust 채점 서버가 isolate + cgroups v2 환경에서 코드를 실행하고 진행률을 실시간으로 보여 줍니다.
- **동적 언어 관리**: 관리자가 채점 언어와 툴체인을 사이트에서 추가/설치하고 언어별 시간/메모리 배율을 정합니다.
- **티어와 태그**: 맞힌 사람들의 난이도/태그 투표로 문제 티어와 알고리즘 분류를 정합니다.
- **solved.ac 연동**: 계정과 문제를 solved.ac와 연동할 수 있습니다. AOJ를 풀어도 스트릭이 유지됩니다!

| 문제 목록 | 문제 상세 |
| --- | --- |
| ![문제 목록](docs/images/problems.png) | ![문제 상세](docs/images/problem.png) |

| 채점 정보 | 알고리즘 분류 |
| --- | --- |
| ![채점 정보](docs/images/judgeinfo.png) | ![알고리즘 분류](docs/images/tags.png) |

### 대회와 연습

- **대회**: 공개/비공개 대회, 사전 등록과 대회 전용 계정, 운영진 지정.
- **스코어보드**: 기본 스코어보드와 Spotboard, 종료 전 프리즈, 프리즈 결과를 한 줄씩 공개하는 시상 모드.
- **연습**: 누구나 문제를 골라 미니 대회를 열 수 있습니다.

![Spotboard](docs/images/scoreboard.png)

### 창작마당과 플레이그라운드

- **창작마당**: Polygon처럼 지문, 테스트케이스, 제너레이터, 밸리데이터, 체커, 정답 코드를 만들어 검증하고 스냅샷으로 버전을 관리하며 여럿이 함께 출제합니다.
- **플레이그라운드**: 개발 환경이 없어도 웹 에디터에서 코드를 실행합니다. 멀티 파일과 Makefile 빌드를 지원합니다.

### 커뮤니티

- 문제집, 즐겨찾기, 랭킹, 프로필(풀이 통계/히트맵), Codeforces/AtCoder 핸들 연결, 코드 공개 범위 설정, 알림.

### 도구

- **CLI(`aoj`)**: 서버 API에서 명령을 자동으로 만들어 터미널에서 관리자 기능을 씁니다. ([cli/README.md](cli/README.md))
- **VS Code 확장**: 에디터 안에서 문제를 보고 예제를 돌려 본 뒤 제출합니다. ([ext/README.md](ext/README.md))
- **공용 API**: 문제/사용자/제출 조회용 API와 문서 페이지(`/docs/api`).

## 아키텍처

```mermaid
flowchart LR
    Browser[Browser] <-->|HTTP| Web[web<br/>Next.js]
    CLI[CLI / VS Code] <-->|REST API| Web
    Web <--> PG[(PostgreSQL)]
    Web <--> MinIO[(MinIO)]
    Web -->|채점 요청| Redis[(Redis)]
    Redis -->|채점 결과| Web
    Redis <--> Judge[judge<br/>Rust]
    Judge <-->|테스트케이스| MinIO
    Judge -->|코드 실행| Isolate[isolate<br/>cgroups v2]
```

| 디렉터리 | 설명 |
| --- | --- |
| `web/` | Next.js 16, React 19, Drizzle ORM, Tailwind CSS 4, shadcn/ui |
| `judge/` | Rust(Tokio) 채점 서버, isolate 샌드박스 |
| `cli/` | 관리자 CLI `aoj` |
| `ext/` | VS Code 확장 |
| `tools/` | 데이터 이전, 통계용 Python 스크립트 |
| `docs/` | 기능 목록, 디자인 시스템 |

## 시작하기

### 개발 환경

사전 요구사항: Docker(Compose), Node.js 22, pnpm

1. `web/.env`를 만듭니다. `.env.example`을 참고하고, 최소한 `DATABASE_URL`이 필요합니다.

   ```bash
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/aoj
   ```

2. 인프라와 채점 서버를 띄우고 마이그레이션합니다.

   ```bash
   make dev-up
   make dev-db-migrate
   ```

3. 웹 서버를 실행합니다.

   ```bash
   cd web
   pnpm install
   pnpm dev
   ```

4. (선택) CLI를 설치합니다.

   ```bash
   make cli
   aoj -h
   ```

### 프로덕션 배포

```bash
cp .env.example .env   # 값 채우기
make prod-build
make prod-db-migrate
make prod-up
```

`main`에 push하면 self-hosted runner가 위 순서로 자동 배포합니다(`.github/workflows/deploy.yml`).

## 라이선스

MIT
