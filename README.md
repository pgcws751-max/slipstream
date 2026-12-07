# Slipstream

하기 싫은 마음(저항)은 그대로 두고, **딱 몇 분만 시작**하게 돕는 앱.

1. 미루고 있는 일을 적고
2. 지금 느끼는 저항(막막함·두려움·지루함·완벽주의·피곤함·딴짓 유혹)과 강도를 고르면 맞춤 조언이 나오고
3. 2분 안에 끝나는 아주 작은 첫 걸음을 정한 뒤
4. 2·5·10·25분 타이머로 출발합니다.

끝나면 남은 저항을 기록해 "시작하고 나면 저항이 평균 몇 점 줄었는지", 최근 4주 시작 달력, 연속 일수를 보여 줍니다.

## 기술 스택

- [SvelteKit 3](https://svelte.dev/docs/kit) + Svelte 5 (runes), TypeScript, SPA(`ssr = false`)
- [Supabase](https://supabase.com): 이메일 매직 링크 로그인 + `starts` 테이블(RLS로 본인 행만)
- 로그인 전에는 브라우저 localStorage에 저장, 처음 로그인하면 기기 기록을 계정으로 옮김

## 시작하기

```sh
npm install
cp .env.example .env   # Supabase URL / publishable 키
npm run dev
```

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 (http://localhost:5173) |
| `npm run check` | 타입·Svelte 검사 |
| `npm run build` | 프로덕션 빌드 |

## Supabase

- 프로젝트: `slipstream` (ap-northeast-2, 서울)
- 스키마: [`supabase/migrations`](supabase/migrations) — 이미 원격 프로젝트에 적용됨
- **할 일**: Supabase 대시보드 → Authentication → URL Configuration 에서
  Site URL과 Redirect URLs에 `http://localhost:5173` 과 배포 주소를 추가해야 매직 링크가 앱으로 돌아옵니다.

## 구조

```
src/
  env.ts                    환경변수 정의 (SvelteKit 3 defineEnvVars)
  lib/supabase.ts           Supabase 클라이언트 (설정 없으면 null → 로컬 전용)
  lib/store.svelte.ts       기록 저장소 (local ↔ Supabase, 파생 통계)
  lib/feels.ts              저항 종류별 조언·첫 걸음 예시
  lib/components/           Dial(타이머), History(달력·기록), Auth(로그인)
  routes/+page.svelte       4단계 입력 + 타이머 흐름
docs/                       기획·결정 기록
```

## 배포

`@sveltejs/adapter-auto` 사용 중. Vercel·Netlify·Cloudflare Pages에 연결하면 자동 인식됩니다.
배포 환경변수에 `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` 를 넣어 주세요.
