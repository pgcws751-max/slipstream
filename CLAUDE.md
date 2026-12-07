# Slipstream

"의지보다 설계" — 목표를 쪼개 하루에 자동 배치하고, 밀리면 재배치하는 플래너. 기획 맥락은 `docs/기획-대화기록.md` 참고.

- SvelteKit 3 + Svelte 5 runes + TypeScript. SPA(`src/routes/+layout.ts` 에서 `ssr = false`).
- `#lib/...` import에는 확장자를 붙입니다 (`#lib/data.svelte.ts`).
- 환경변수는 `src/env.ts`(defineEnvVars) → `$app/env/public` 으로 읽습니다.
- Supabase 프로젝트 `slipstream`(ref `gutkvtvptbkkhhhahxzw`). 스키마 변경은 `supabase/migrations/`에 SQL을 추가하고 같은 내용을 원격에 적용합니다. 모든 테이블은 RLS 필수.
- UI 문구는 한국어. 색: 주황빨강 `--red`, 남색 `--navy`; 글꼴: Black Han Sans(제목) + Noto Sans KR.
- 데이터는 `data.svelte.ts`의 `data.insert/update/remove/replaceDay`로만 바꿉니다 (로그인 전 localStorage, 후 Supabase).
- 배치 로직은 `scheduler.ts`(순수 함수)에 두고 `scheduler.test.ts`에 테스트를 추가합니다.
- 변경 후 `npm test`, `npm run check`, `npm run build` 가 통과해야 합니다.
- AI: Supabase Edge Function `supabase/functions/ai/index.ts`(action `breakdown`/`chat`, 모델 `claude-opus-5-5`, 서버 측 fallback 사용). 함수 안에서 로그인 확인, `ai_calls`로 24시간 50회 제한. 클라이언트는 `src/lib/ai.ts`. AI 비서 도구 제안은 사용자가 "적용"을 눌러야 `applyAction`으로 반영. 함수 수정 후 원격에 다시 배포. API 키는 Supabase Edge Function 비밀 `ANTHROPIC_API_KEY`(코드·채팅에 넣지 않음).
