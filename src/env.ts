import { defineEnvVars } from '@sveltejs/kit/env';

// 둘 다 공개(publishable) 값이라 기본값으로 넣어 둡니다. 배포 환경변수로 덮어쓸 수 있어요.
const DEFAULT_URL = 'https://gutkvtvptbkkhhhahxzw.supabase.co';
const DEFAULT_KEY = 'sb_publishable_01rWP2Tbb4esI8nkFzGpgA_2qFCrGwt';
const orDefault = (d: string) => (v: string | undefined) => v || d;

export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: {
		public: true,
		static: true,
		schema: orDefault(DEFAULT_URL),
		description: 'Supabase 프로젝트 URL'
	},
	PUBLIC_SUPABASE_PUBLISHABLE_KEY: {
		public: true,
		static: true,
		schema: orDefault(DEFAULT_KEY),
		description: 'Supabase publishable 키 (sb_publishable_...)'
	}
});
