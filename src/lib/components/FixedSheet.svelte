<script lang="ts">
	import Sheet from './Sheet.svelte';
	import { data } from '#lib/data.svelte.ts';
	import { dayKey, hhmm, parseHHMM } from '#lib/date.ts';

	type Props = { open: boolean; onclose: () => void; onsaved: () => void };
	let { open, onclose, onsaved }: Props = $props();

	let title = $state('');
	let start = $state('12:00');
	let end = $state('13:00');
	let daily = $state(false);
	const valid = $derived(title.trim() !== '' && parseHHMM(end) > parseHHMM(start));
	const list = $derived([...data.t.fixed_events].sort((a, b) => a.start_min - b.start_min));

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!valid) return;
		await data.insert('fixed_events', { title: title.trim(), start_min: parseHHMM(start), end_min: parseHHMM(end), date: daily ? null : dayKey(new Date()) });
		title = '';
		onsaved();
	}
</script>

<Sheet {open} title="고정 일정" {onclose}>
	<form onsubmit={save}>
		<label class="field">무엇인가요<input type="text" maxlength="120" placeholder="예: 팀 회의, 점심" bind:value={title} /></label>
		<div class="two">
			<label class="field">시작<input type="time" step="300" bind:value={start} /></label>
			<label class="field">끝<input type="time" step="300" bind:value={end} /></label>
		</div>
		<label class="check"><input type="checkbox" bind:checked={daily} /> 매일 반복</label>
		<button class="btn" disabled={!valid}>추가</button>
	</form>
	{#if list.length}
		<ul>
			{#each list as f (f.id)}
				<li>
					<span class="time">{hhmm(f.start_min)}–{hhmm(f.end_min)}</span>
					<span class="t">{f.title}<small>{f.date ? '하루만' : '매일'}</small></span>
					<button class="x" aria-label="{f.title} 삭제" onclick={async () => { await data.remove('fixed_events', f.id); onsaved(); }}>×</button>
				</li>
			{/each}
		</ul>
	{/if}
</Sheet>

<style>
	form { display: grid; gap: 10px; }
	.two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
	.check { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 15px; }
	.check input { width: 20px; height: 20px; accent-color: var(--navy); }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
	li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 6px 4px 6px 12px; border: 1px solid var(--line); border-radius: 10px; }
	.time { font-family: var(--display); white-space: nowrap; }
	.t small { display: block; font-size: 13px; color: var(--mut); }
	.x { width: 44px; height: 44px; border: 0; background: none; color: var(--mut); font-size: 20px; border-radius: 8px; }
</style>
