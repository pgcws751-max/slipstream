<script lang="ts">
	import { starts } from '#lib/store.svelte.ts';
	import { dayKey, pad } from '#lib/date.ts';
	import Auth from './Auth.svelte';

	const cal = $derived.by(() => {
		const now = new Date();
		const today = dayKey(now);
		const mon = new Date(now);
		mon.setDate(mon.getDate() - ((now.getDay() + 6) % 7) - 21);
		return Array.from({ length: 28 }, (_, i) => {
			const c = new Date(mon);
			c.setDate(mon.getDate() + i);
			const k = dayKey(c);
			const n = starts.byDay[k] ?? 0;
			return { k, n, lvl: Math.min(3, n), today: k === today, future: c > now && k !== today, label: `${c.getMonth() + 1}/${c.getDate()} · ${n}회` };
		});
	});
	const max = $derived(Math.max(1, ...starts.feelCounts.map((f) => f[1])));
	const when = (iso: string) => {
		const t = new Date(iso);
		return `${t.getMonth() + 1}/${t.getDate()} ${pad(t.getHours())}:${pad(t.getMinutes())}`;
	};
</script>

<section class="log">
	<div>
		<h2>최근 4주</h2>
		<div class="wk">{#each ['월', '화', '수', '목', '금', '토', '일'] as d (d)}<span>{d}</span>{/each}</div>
		<div class="grid">
			{#each cal as c (c.k)}
				<div class="cell" class:today={c.today} class:future={c.future} data-n={c.future ? 0 : c.lvl} title={c.label}></div>
			{/each}
		</div>
		<p class="insight">
			{#if starts.drop}
				시작하고 나면 저항이 평균 <b>{starts.drop.avg.toFixed(1)}점</b> 줄었어요 ({starts.drop.n}회 기준). 시작 전이 제일 무겁습니다.
			{:else}
				타이머를 한 번 끝내면 시작 전후 저항 변화가 여기 보여요.
			{/if}
		</p>
		<div class="bars">
			{#each starts.feelCounts as [k, v] (k)}
				<div class="bar"><span>{k}</span><div style:width="{(v / max) * 100}%"></div><span>{v}회</span></div>
			{/each}
		</div>
	</div>
	<div>
		<h2>시작한 기록</h2>
		{#if starts.error}<p class="err">{starts.error}</p>{/if}
		<ul class="wins">
			{#each starts.list.slice(0, 15) as s (s.id)}
				<li>
					<span class="t">{s.task}<small>{when(s.started_at)} · {s.minutes}분{s.feel ? ' · ' + s.feel : ''}</small></span>
					<span class="d">{s.before}{#if s.after != null}{' → '}<em>{s.after}</em>{/if}</span>
					<button class="x" aria-label="기록 삭제" onclick={() => starts.remove(s.id)}>×</button>
				</li>
			{:else}
				<li class="empty">아직 기록이 없어요. 위에서 첫 출발을 해 보세요.</li>
			{/each}
		</ul>
		<div class="auth"><Auth /></div>
	</div>
</section>

<style>
	.log { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: clamp(20px, 3vw, 44px); margin-top: clamp(28px, 4vw, 48px); padding-top: clamp(20px, 3vw, 32px); border-top: 2px solid var(--ink); }
	h2 { margin: 0 0 10px; font-size: 24px; }
	.grid, .wk { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 5px; }
	.wk { font-size: 13px; color: var(--mut); text-align: center; margin-bottom: 4px; }
	.cell { aspect-ratio: 1; border-radius: 5px; background: var(--pane); border: 1px solid var(--line); }
	.cell[data-n='1'] { background: color-mix(in srgb, var(--red) 40%, var(--bg)); border-color: transparent; }
	.cell[data-n='2'] { background: color-mix(in srgb, var(--red) 70%, var(--bg)); border-color: transparent; }
	.cell[data-n='3'] { background: var(--red); border-color: transparent; }
	.cell.today { outline: 2px solid var(--navy); outline-offset: 1px; }
	.cell.future { opacity: 0.35; }
	.insight { margin: 14px 0 0; }
	.insight b { color: var(--red); }
	.bars { display: grid; gap: 6px; margin-top: 12px; }
	.bar { display: grid; grid-template-columns: 6.5em minmax(0, 1fr) 2.5em; gap: 8px; align-items: center; font-size: 14px; }
	.bar div { height: 12px; border-radius: 6px; background: var(--navy); }
	.bar span:last-child { text-align: right; color: var(--mut); white-space: nowrap; }
	.wins { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
	.wins li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: center; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; }
	.t { overflow-wrap: anywhere; }
	.t small { display: block; color: var(--mut); font-size: 13px; }
	.d { font-family: var(--display); font-size: 18px; white-space: nowrap; }
	.d em { font-style: normal; color: var(--red); }
	.x { width: 44px; height: 44px; border: 0; background: none; color: var(--mut); font-size: 20px; border-radius: 8px; }
	.x:hover { background: var(--pane); color: var(--ink); }
	.wins li.empty { display: block; color: var(--mut); font-size: 15px; }
	.err { color: var(--red); font-size: 14px; }
	.auth { margin-top: 14px; }
	@media (max-width: 860px) { .log { grid-template-columns: minmax(0, 1fr); } }
</style>
