<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = { open: boolean; title: string; onclose: () => void; children: Snippet };
	let { open, title, onclose, children }: Props = $props();
	let dlg = $state<HTMLDialogElement>();

	$effect(() => {
		if (!dlg) return;
		if (open && !dlg.open) dlg.showModal();
		if (!open && dlg.open) dlg.close();
	});
</script>

<dialog bind:this={dlg} onclose={onclose} onclick={(e) => e.target === dlg && onclose()} aria-label={title}>
	<div class="in">
		<div class="grip" aria-hidden="true"></div>
		<div class="head">
			<h2>{title}</h2>
			<button class="x" aria-label="닫기" onclick={onclose}>×</button>
		</div>
		{#if open}{@render children()}{/if}
	</div>
</dialog>

<style>
	dialog { border: 0; padding: 0; margin: auto auto 0; width: min(100%, 560px); max-height: 92svh; border-radius: 24px 24px 0 0; background: var(--bg); color: var(--ink); }
	dialog::backdrop { background: rgb(23 24 28 / 0.45); }
	.in { padding: 10px 20px calc(24px + env(safe-area-inset-bottom, 0px)); display: grid; gap: 14px; }
	.grip { width: 40px; height: 5px; border-radius: 3px; background: var(--line); justify-self: center; }
	.head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
	h2 { margin: 0; font-size: 24px; line-height: 1.15; }
	.x { width: 44px; height: 44px; border: 0; background: none; color: var(--mut); font-size: 26px; border-radius: 10px; }
	.x:hover { background: var(--pane); color: var(--ink); }
</style>
