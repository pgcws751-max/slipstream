# Slipstream

**의지보다 설계.** 하루 일과가 계획을, 계획이 결과를 만들도록 그 사이에 생기는 저항을 미리 없애는 플래너.

## MVP 기능

| 탭 | 지금 되는 것 |
| --- | --- |
| **오늘** | 할 일이 빈 시간에 자동 배치된 타임라인, 아침/오후 브리핑, 버퍼, 저항 예보, 일정이 밀리면 자동 재배치 제안(바뀌는 내용과 이유를 보여 주고 적용), 고정 일정 추가, **출발**(첫 걸음 + 5분 타이머), **못 했어요**(이유 원터치 → 오늘 다른 시간/내일로) |
| **계획** | 목표 + 마감 → 마일스톤·할 일로 쪼개기(템플릿), 진행률, 지연 조기 경보, 오늘 배치된 일, 할 일·마일스톤 편집, 하루 설정 |
| **결과** | 최근 7일 계획 대비 실제, 흐름 유지율, 끝낸 일 |
| **걸림돌** | 못 한 이유 통계와 다음 계획 제안 |
| AI 버튼 | 자리만 있음 (다음 단계) |

자동 배치 규칙은 [`src/lib/scheduler.ts`](src/lib/scheduler.ts) 맨 위 주석에 있습니다.

## 기술 스택

- SvelteKit 3 + Svelte 5 (runes), TypeScript, SPA(`ssr = false`), Vitest
- Supabase: 이메일 매직 링크 로그인, 모든 테이블 RLS(본인 행만)
- 로그인 전에는 브라우저 localStorage에 저장, 처음 로그인하면 기기 데이터를 계정으로 옮김

## 시작하기

```sh
npm install
cp .env.example .env   # Supabase URL / publishable 키
npm run dev
```

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 (http://localhost:5173) |
| `npm test` | 자동 배치·재배치 단위 테스트 |
| `npm run check` | 타입·Svelte 검사 |
| `npm run build` | 프로덕션 빌드 |

## Supabase

- 프로젝트: `slipstream` (ap-northeast-2, 서울). 스키마: [`supabase/migrations`](supabase/migrations) — 원격에 적용됨
- 테이블: `goals` → `milestones` → `tasks`, `fixed_events`(date 없으면 매일), `plan_blocks`(하루 계획), `obstacles`(걸림돌), `starts`(출발 기록), `settings`
- **할 일**: 대시보드 → Authentication → URL Configuration 에서 Site URL·Redirect URLs에 `http://localhost:5173`과 배포 주소 추가

## 구조

```
src/
  env.ts                      환경변수 정의 (defineEnvVars)
  lib/scheduler.ts            자동 배치·재배치 (순수 함수) + scheduler.test.ts
  lib/planner.ts              진행률, 지연 경보, 목표 쪼개기 템플릿
  lib/data.svelte.ts          데이터 저장소 (localStorage ↔ Supabase)
  lib/components/             Dial, Sheet, TabBar, GoalCard, QuickAdd,
                              StartSheet, SkipSheet, FixedSheet, ReplanSheet, Auth
  routes/+page.svelte         오늘
  routes/plan|results|obstacles
docs/                         기획·결정 기록
```

## 배포 (GitHub Pages)

약속(yaksok-1)과 같은 방식입니다. `main`에 push하면 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)이
테스트 → 빌드(`BASE_PATH=/slipstream`) → GitHub Pages 배포를 합니다.

- 주소: https://pgcws751-max.github.io/slipstream/
- 처음 한 번: 저장소 Settings → Pages → Source 를 **GitHub Actions** 로 설정
- 무료 계정은 **공개 저장소**에서만 Pages를 쓸 수 있습니다 (비공개는 GitHub Pro 필요)
- `@sveltejs/adapter-static` + SPA fallback(`404.html`). Vercel·Netlify에 올려도 그대로 동작합니다.
- Supabase URL·publishable 키는 `src/env.ts`에 기본값이 있어 환경변수 없이 빌드됩니다.
- 로그인 링크가 돌아오게 Supabase → Authentication → URL Configuration 에 배포 주소를 추가하세요.

## 다음 단계

- AI 쪼개기·AI 비서 (Supabase Edge Function + Claude API, API 키 필요)
- 매일 반복하는 할 일, 결과물 기록, 알림/PWA

## AI 기능

- **AI로 쪼개기** (계획 탭): 목표와 마감을 적으면 마일스톤과 할 일(첫 걸음 포함)로 나눕니다. 로그인 전이나 실패 시 기본 틀을 씁니다.
- **AI 비서** (오늘 탭 오른쪽 아래 버튼): "오늘 뭐부터 하지?", "오후 일정 취소됐어", "이번 달 목표 어떻게 돼가?" 같은 질문에 답하고, 일정 변경을 제안합니다. "적용"을 누르면 반영 후 바로 다시 배치합니다.
- 구조: 브라우저 → Supabase Edge Function `ai` → Claude API. 로그인 필요, 하루(24시간) 50회 제한.
- 설정: Supabase 대시보드 → Edge Functions → Secrets 에 `ANTHROPIC_API_KEY` 추가.
- 함수 다시 배포: `supabase functions deploy ai --no-verify-jwt --project-ref gutkvtvptbkkhhhahxzw`

## 운동 루틴 · 알림 · 미션

- 로그인하면 추천 운동 30분(빠르게 걷기)이 매일 19:00에 등록됩니다. 계획 탭 → "운동 루틴 · 알림"에서 시각·프로그램(추천 3종 / AI 추천)·미션 단계를 바꿉니다.
- 알림(폰 푸시): 시작 10분 전 → 시작 → 끝 → 끝나고 1시간 안에 완료가 없으면 '못 함' 처리 + 다음 일정 안내. 완료하면 앱에서 수고 메시지.
- 보호자 문자: 시작 · 완료 · 못 함 · 미션 결과.
- 미션: 3일 → 1주 → 1달. 매일 하면 성공(응원 메시지, 다음 단계), 하루 놓치면 같은 단계 다시(노력 메시지).
- 아이폰 푸시: 사파리 → 공유 → "홈 화면에 추가" 후 홈 화면 아이콘으로 열어 알림 켜기.
- 문자 발송 설정: SOLAPI 가입, 발신번호 등록 후 Supabase Edge Function Secrets 에 `SOLAPI_API_KEY`, `SOLAPI_API_SECRET`, `SOLAPI_SENDER` 추가.
