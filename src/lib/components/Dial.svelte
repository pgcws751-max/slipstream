<script lang="ts">
	import { fmtClock } from '#lib/date.ts';

	type Props = { left: number; total: number; full?: boolean; label: string; sub?: string };
	let { left, total, full = false, label, sub = '' }: Props = $props();

	const R = 84;
	const C = 2 * Math.PI * R;
	const offset = $derived(full ? 0 : C * (1 - left / total));
	const ticks = Array.from({ length: 60 }, (_, i) => {
		const a = (i * 6 * Math.PI) / 180;
		const big = i % 5 === 0;
		const r1 = big ? 96 : 97.5;
		return { x1: 100 + r1 * Math.sin(a), y1: 100 - r1 * Math.cos(a), x2: 100 + 100 * Math.sin(a), y2: 100 - 100 * Math.cos(a), big };
	});
</script>

<div class="dial">
	<svg viewBox="0 0 200 200" aria-hidden="true">
		{#each ticks as t, i (i)}
			<line x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke="var(--mut)" stroke-width={t.big ? 1.4 : 0.6} />
		{/each}
		<circle cx="100" cy="100" r={R} fill="none" stroke="var(--line)" stroke-width="12" />
		<circle class="arc" cx="100" cy="100" r={R} fill="none" stroke="var(--red)" stroke-width="12" stroke-linecap="round" transform="rotate(-90 100 100)" stroke-dasharray={C} stroke-dashoffset={offset} />
	</svg>
	<div class="face" role="timer" aria-live="off">
		<div class="num">{fmtClock(left)}</div>
		<div class="what"><b>{label}</b>{#if sub}<br />{sub}{/if}</div>
	</div>
</div>

<style>
	.dial { position: relative; width: min(100%, 440px); aspect-ratio: 1; }
	svg { position: absolute; inset: 0; width: 100%; height: 100%; }
	.arc { transition: stroke-dashoffset 0.9s linear; }
	.face { position: absolute; inset: 16%; display: grid; place-content: center; text-align: center; gap: 6px; }
	.num { font-family: var(--display); font-size: clamp(48px, 9vw, 84px); line-height: 1; white-space: nowrap; }
	.what { font-size: 16px; color: var(--mut); max-width: 15em; margin: 0 auto; overflow-wrap: anywhere; }
	.what b { color: var(--ink); }
	@media (prefers-reduced-motion: reduce) { .arc { transition: none; } }
</style>
