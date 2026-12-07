<script lang="ts">
	import { data } from '#lib/data.svelte.ts';
	import { addDays, dayKey, fmtLen, fmtShort } from '#lib/date.ts';

	const today = dayKey(new Date());
	const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
	const rows = $derived(
		days.map((d) => {
			const planned = data.t.plan_blocks.filter((b) => b.date === d && b.kind === 'task');
			const plannedMin = planned.reduce((s, b) => s + b.end_min - b.start_min, 0);
			const doneMin = data.t.tasks.filter((t) => t.done_at && dayKey(new Date(t.done_at)) === d).reduce((s, t) => s + t.minutes, 0);
			return { d, plannedMin, doneMin };
		})
	);
	const max = $derived(Math.max(60, ...rows.map((r) => Math.max(r.plannedMin, r.doneMin))));
	/** 흐름 유지율: 최근 7일 중 무언가 끝낸 날의 비율 (하루 빠져도 0이 되지 않음) */
	const flow = $derived(Math.round((rows.filter((r) => r.doneMin > 0).length / rows.length) * 100));
	const recent = $derived(data.t.tasks.filter((t) => t.status === 'done' && t.done_at).sort((a, b) => b.done_at!.localeCompare(a.done_at!)).slice(0, 10));
</script>

<header class="page-h"><div><div class="sub">최근 7일</div><h1>결과</h1></div><div class="flow"><b>{flow}%</b><span>흐름 유지율</span></div></header>

<section class="box">
	<h2>계획 대비 실제</h2>
	<div class="legend"><span class="p">계획</span><span class="a">실제</span></div>
	{#each rows as r (r.d)}
		<div class="bar">
			<span>{fmtShort(r.d)}</span>
			<div class="tracks"><div class="p" style:width="{(r.plannedMin / max) * 100}%"></div><div class="a" style:width="{(r.doneMin / max) * 100}%"></div></div>
			<span class="v">{fmtLen(r.doneMin)} / {fmtLen(r.plannedMin)}</span>
		</div>
	{/each}
</section>

<section class="box">
	<h2>끝낸 일</h2>
	<ul>{#each recent as t (t.id)}<li><span>{t.title}</span><small>{fmtShort(dayKey(new Date(t.done_at!)))} · {fmtLen(t.minutes)}</small></li>{:else}<li class="muted">아직 끝낸 일이 없어요.</li>{/each}</ul>
	<p class="muted small">결과물 기록은 다음 단계에서 열려요.</p>
</section>

<style>
	.flow { text-align: right; }
	.flow b { display: block; font-family: var(--display); font-weight: 400; font-size: 32px; line-height: 1; color: var(--red); }
	.flow span { font-size: 13px; color: var(--mut); }
	.box { border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; display: grid; gap: 8px; margin-bottom: 14px; }
	.box h2 { margin: 0; font-size: 18px; }
	.legend { display: flex; gap: 14px; font-size: 13px; color: var(--mut); }
	.legend span::before { content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
	.legend .p::before, .tracks .p { background: var(--line); }
	.legend .a::before, .tracks .a { background: var(--navy); }
	.bar { display: grid; grid-template-columns: 3em minmax(0, 1fr) auto; gap: 8px; align-items: center; font-size: 14px; }
	.tracks { display: grid; gap: 3px; }
	.tracks div { height: 8px; border-radius: 4px; min-width: 2px; }
	.v { color: var(--mut); white-space: nowrap; font-size: 13px; }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
	li { display: flex; justify-content: space-between; gap: 10px; }
	li small { color: var(--mut); white-space: nowrap; }
	.small { font-size: 13px; margin: 0; }
</style>
