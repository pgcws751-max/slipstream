<script lang="ts">
	import Sheet from './Sheet.svelte';
	import { hhmm } from '#lib/date.ts';
	import type { Move } from '#lib/scheduler.ts';

	type Props = { open: boolean; moves: Move[]; unplaced: number; onapply: () => void; onclose: () => void };
	let { open, moves, unplaced, onapply, onclose }: Props = $props();
</script>

<Sheet {open} title="일정을 이렇게 바꿀게요" {onclose}>
	<p class="lead">마감이 가까운 일을 먼저 지키고, 나머지는 빈 시간과 버퍼로 맞췄어요.</p>
	<ul>
		{#each moves as m (m.task_id)}
			<li class:keep={m.to !== null && m.from === null}>
				<span class="t">{m.title}</span>
				<span class="time">
					{#if m.from !== null}<s>{hhmm(m.from)}</s>{/if}
					<b>{m.to === null ? '다음 날' : hhmm(m.to)}</b>
				</span>
				<span class="why">{m.why}</span>
			</li>
		{/each}
	</ul>
	{#if unplaced}<p class="muted note">오늘 자리가 없는 일 {unplaced}개는 다음 날 배치돼요.</p>{/if}
	<button class="go" onclick={onapply}>이대로 적용</button>
	<button class="ghost" onclick={onclose}>나중에</button>
</Sheet>

<style>
	.lead { margin: 0; color: var(--mut); font-size: 15px; }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; max-height: 50svh; overflow-y: auto; }
	li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 10px; padding: 10px 12px; border-radius: 12px; background: var(--soft); }
	li.keep { background: var(--pane); }
	.t { font-weight: 500; overflow-wrap: anywhere; }
	.time { font-family: var(--display); white-space: nowrap; }
	.time s { color: var(--mut); margin-right: 6px; }
	.time b { font-weight: 400; color: var(--red); }
	.why { grid-column: 1 / -1; font-size: 13px; color: var(--mut); }
	.note { margin: 0; font-size: 14px; }
</style>
