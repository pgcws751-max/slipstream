# Slipstream

미루는 마음(저항)을 깨고 몇 분만 시작하게 돕는 앱. 기획 맥락은 `docs/기획-대화기록.md` 참고.

- SvelteKit 3 + Svelte 5 runes + TypeScript. SPA(`src/routes/+layout.ts` 에서 `ssr = false`).
- `#lib/...` import에는 확장자를 붙입니다 (`#lib/store.svelte.ts`).
- 환경변수는 `src/env.ts`(defineEnvVars) → `$app/env/public` 으로 읽습니다.
- Supabase 프로젝트 `slipstream`(ref `gutkvtvptbkkhhhahxzw`). 스키마 변경은 `supabase/migrations/`에 SQL을 추가하고 같은 내용을 원격에 적용합니다. 모든 테이블은 RLS 필수.
- UI 문구는 한국어. 색: 주황빨강 `--red`, 남색 `--navy`; 글꼴: Black Han Sans(제목) + Noto Sans KR.
- 변경 후 `npm run check` 와 `npm run build` 가 통과해야 합니다.
