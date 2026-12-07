<script lang="ts">
	import Sheet from './Sheet.svelte';
	import type { Task } from '#lib/types.ts';
	import { OBSTACLE_REASONS as REASONS } from '#lib/feels.ts';
	type Props = { task: Task | null; onclose: () => void; ondone: (r: { reason: string; note: string; tomorrow: boolean }) => void };
	let { task, onclose, ondone }: Props = $props();

	let reason = $state('');
	let note = $state('');
</script>

<Sheet open={!!task} title="괜찮아요, 이유만 남겨요" {onclose}>
	<p class="lead">{task?.title} · 이유를 남기면 다음 계획에 반영해요.</p>
	<div class="chips" role="group" aria-label="못 한 이유">
		{#each REASONS as r (r)}
			<button class="chip" aria-pressed={reason === r} onclick={() => (reason = r)}>{r}</button>
		{/each}
	</div>
	<label class="field">메모 (선택)<input type="text" maxlength="300" bind:value={note} placeholder="예: 회의 자료 요청이 급하게 들어옴" /></label>
	<div class="row2">
		<button class="btn" disabled={!reason} onclick={() => ondone({ reason, note, tomorrow: false })}>오늘 다른 시간에</button>
		<button class="ghost" disabled={!reason} onclick={() => ondone({ reason, note, tomorrow: true })}>내일로 미루기</button>
	</div>
</Sheet>

<style>
	.lead { margin: 0; color: var(--mut); font-size: 15px; }
	.chips { display: flex; flex-wrap: wrap; gap: 8px; }
	.row2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
</style>
