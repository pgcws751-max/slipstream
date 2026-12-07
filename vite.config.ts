import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// GitHub Pages는 https://<user>.github.io/<repo>/ 아래에서 열리므로 빌드할 때 BASE_PATH=/slipstream 을 줍니다.
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// SPA: 모든 경로를 404.html(=앱)로 받아 브라우저에서 라우팅 (GitHub Pages 방식)
			adapter: adapter({ fallback: '404.html' }),
			paths: { base }
		})
	]
});
