<script lang="ts">
	import { data } from '#lib/data.svelte.ts';
	import { dayKey, fmtShort } from '#lib/date.ts';

	const counts = $derived(
		Object.entries(data.t.obstacles.reduce<Record<string, number>>((m, o) => ((m[o.reason] = (m[o.reason] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1])
	);
	const max = $derived(Math.max(1, ...counts.map((c) => c[1])));
	const title = (id: string | null) => data.t.tasks.find((t) => t.id === id)?.title ?? '삭제된 할 일';
	const tip: Record<string, string> = {
		'시간이 없었어요': '하루 집중 한도를 줄이거나 버퍼를 늘려 보세요.',
		'막막했어요': '할 일을 30분 이하로 더 잘게 쪼개 보세요.',
		'하기 싫었어요': '첫 걸음을 2분짜리 동작으로 미리 정해 두세요.',
		'피곤했어요': '무거운 일을 오전으로 옮겨 보세요.',
		'방해받았어요': '방해가 잦은 시간을 고정 일정으로 막아 두세요.',
		'계획이 과했어요': '하루 집중 한도를 낮춰 보세요.'
	};
</script>

<header class="page-h"><div><div class="sub">못 한 이유 {data.t.obstacles.length}건</div><h1>걸림돌</h1></div></header>

{#if counts.length}
	<section class="box">
		<h2>자주 걸리는 이유</h2>
		{#each counts as [r, n] (r)}
			<div class="bar"><span>{r}</span><div><i style:width="{(n / max) * 100}%"></i></div><b>{n}</b></div>
		{/each}
		<p class="tip">다음 계획에는: {tip[counts[0][0]] ?? '패턴이 보이면 계획을 조정해 보세요.'}</p>
	</section>
	<section class="box">
		<h2>최근 기록</h2>
		<ul>
			{#each data.t.obstacles.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20) as o (o.id)}
				<li><span>{title(o.task_id)}<small>{o.reason}{o.note ? ' · ' + o.note : ''}</small></span><time>{fmtShort(dayKey(new Date(o.created_at)))}</time></li>
			{/each}
		</ul>
	</section>
{:else}
	<p class="muted">오늘 화면에서 '못 했어요'를 누르면 이유가 여기 쌓이고, 반복되는 패턴을 알려 드려요.</p>
{/if}

<style>
	.box { border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; display: grid; gap: 8px; margin-bottom: 14px; }
	.box h2 { margin: 0; font-size: 18px; }
	.bar { display: grid; grid-template-columns: 8.5em minmax(0, 1fr) 2em; gap: 8px; align-items: center; font-size: 14px; }
	.bar div { height: 10px; }
	.bar i { display: block; height: 100%; background: var(--red); border-radius: 5px; }
	.bar b { text-align: right; font-weight: 500; }
	.tip { margin: 4px 0 0; background: var(--pane); border-radius: 10px; padding: 8px 10px; font-size: 14px; }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
	li { display: flex; justify-content: space-between; gap: 10px; }
	li small { display: block; color: var(--mut); font-size: 13px; }
	time { color: var(--mut); font-size: 13px; white-space: nowrap; }
</style>
