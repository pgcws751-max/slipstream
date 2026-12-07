<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	const tabs = [
		{ href: resolve('/'), label: '오늘', icon: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5' },
		{ href: resolve('/plan'), label: '계획', icon: 'M4 20V6l6-2 4 2 6-2v14l-6 2-4-2-6 2zM10 4v14M14 6v14' },
		{ href: resolve('/results'), label: '결과', icon: 'M4 20h16M7 16v-5M12 16V6M17 16v-8' },
		{ href: resolve('/obstacles'), label: '걸림돌', icon: 'M3 20h18L12 4zM12 10v4M12 17h.01' }
	];
	const current = $derived(page.url.pathname);
</script>

<nav aria-label="주요 메뉴">
	{#each tabs as t (t.href)}
		<a href={t.href} aria-current={current === t.href ? 'page' : undefined}>
			<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={t.icon} /></svg>
			{t.label}
		</a>
	{/each}
</nav>

<style>
	nav { position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; background: var(--bg); border-top: 1px solid var(--line); display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding-bottom: env(safe-area-inset-bottom, 0px); }
	a { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 64px; font-size: 12px; color: var(--mut); text-decoration: none; }
	a[aria-current='page'] { color: var(--red); font-weight: 700; }
	a:hover { color: var(--ink); }
	@media (min-width: 720px) { nav { left: 50%; right: auto; width: 560px; transform: translateX(-50%); border-inline: 1px solid var(--line); } }
</style>
