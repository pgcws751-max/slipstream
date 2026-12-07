<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import favicon from '#lib/assets/favicon.svg';
	import TabBar from '#lib/components/TabBar.svelte';
	import { data } from '#lib/data.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	onMount(() => void data.init());
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Slipstream</title>
</svelte:head>

<div class="app">
	{#if data.error}<p class="err" role="alert">{data.error} <button onclick={() => (data.error = '')}>닫기</button></p>{/if}
	{#if data.ready}{@render children()}{:else}<p class="loading">불러오는 중…</p>{/if}
</div>
<TabBar />

<style>
	.app { max-width: 560px; margin: 0 auto; min-height: 100svh; padding: 20px 20px calc(96px + env(safe-area-inset-bottom, 0px)); }
	.err { background: var(--soft); color: var(--ink); border-radius: 10px; padding: 10px 12px; font-size: 14px; display: flex; justify-content: space-between; gap: 10px; align-items: center; margin: 0 0 12px; }
	.err button { border: 0; background: none; color: var(--navy); text-decoration: underline; font-size: 14px; }
	.loading { color: var(--mut); text-align: center; margin-top: 30vh; }
	@media (min-width: 720px) { .app { border-inline: 1px solid var(--line); } }
</style>
