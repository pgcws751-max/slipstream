<script lang="ts">
	import { untrack } from 'svelte';
	import Sheet from './Sheet.svelte';
	import Dial from './Dial.svelte';
	import { data } from '#lib/data.svelte.ts';
	import type { Task } from '#lib/types.ts';

	type Props = { task: Task | null; onclose: () => void };
	let { task, onclose }: Props = $props();

	type Phase = 'ready' | 'run' | 'paused' | 'done';
	let phase = $state<Phase>('ready');
	let first = $state('');
	let before = $state(6);
	let after = $state(3);
	let total = $state(300);
	let left = $state(300);
	let startedAt = 0;
	let timer: ReturnType<typeof setInterval> | undefined;
	let startId: string | null = null;

	// 다른 할 일을 열 때만 초기화 (같은 할 일의 내용 변경에는 반응하지 않음)
	$effect(() => {
		const id = task?.id;
		untrack(() => {
			if (!id || !task) return;
			first = task.first_step;
			phase = 'ready';
			total = left = 300;
		});
		return () => clearInterval(timer);
	});

	function tick() {
		left = Math.max(0, Math.round(total - (Date.now() - startedAt) / 1000));
		if (left <= 0) end();
	}
	function run(sec: number) {
		total = left = sec;
		startedAt = Date.now();
		phase = 'run';
		clearInterval(timer);
		timer = setInterval(tick, 500);
	}
	async function go(min: number) {
		if (!task) return;
		if (first.trim() !== task.first_step) await data.update('tasks', task.id, { first_step: first.trim() });
		const s = await data.insert('starts', { task_id: task.id, task: task.title, feel: null, first_step: first.trim(), before, after: null, minutes: min, started_at: new Date().toISOString() });
		startId = s.id;
		run(min * 60);
	}
	function end() {
		clearInterval(timer);
		left = 0;
		phase = 'done';
		try {
			const a = new AudioContext();
			const o = a.createOscillator();
			const g = a.createGain();
			o.frequency.value = 880;
			g.gain.setValueAtTime(0.15, a.currentTime);
			g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.6);
			o.connect(g).connect(a.destination);
			o.start();
			o.stop(a.currentTime + 0.6);
		} catch {
			/* 소리 불가 */
		}
	}
	function pause() {
		if (phase === 'paused') {
			startedAt = Date.now() - (total - left) * 1000;
			phase = 'run';
			timer = setInterval(tick, 500);
		} else {
			clearInterval(timer);
			phase = 'paused';
		}
	}
	async function finish(complete: boolean) {
		if (startId) await data.update('starts', startId, { after });
		if (complete && task) await data.update('tasks', task.id, { status: 'done', done_at: new Date().toISOString() });
		startId = null;
		onclose();
	}
	function close() {
		clearInterval(timer);
		if (phase === 'run' || phase === 'paused' || phase === 'done') void finish(false);
		else onclose();
	}
</script>

<Sheet open={!!task} title={task?.title ?? ''} onclose={close}>
	{#if phase === 'ready'}
		<label class="field">아주 작은 첫 걸음<input type="text" maxlength="120" bind:value={first} placeholder="2분 안에 끝나는 동작 하나" /></label>
		<div class="row"><label for="bf">지금 저항</label><input id="bf" type="range" min="1" max="10" bind:value={before} /><span class="lvl">{before}</span></div>
		<div class="dial"><Dial left={300} total={300} label={first.trim() || '첫 걸음을 적어 주세요'} sub={first.trim() ? '첫 걸음' : ''} /></div>
		<div class="row2">
			<button class="go" disabled={!first.trim()} onclick={() => go(5)}>5분만</button>
			<button class="ghost" disabled={!first.trim()} onclick={() => go(task?.minutes ?? 25)}>전체 {task?.minutes}분</button>
		</div>
		<p class="hint">끝까지 안 해도 돼요. 시작하면 이미 절반이에요.</p>
	{:else}
		<div class="dial"><Dial {left} {total} full={phase === 'done'} label={phase === 'done' ? '해냈어요' : first || task?.title || ''} sub={phase === 'paused' ? '잠시 멈춤' : ''} /></div>
		{#if phase !== 'done'}
			<div class="row2">
				<button class="ghost" onclick={pause}>{phase === 'paused' ? '계속' : '잠시 멈춤'}</button>
				<button class="ghost" onclick={end}>지금 끝내기</button>
			</div>
		{:else}
			<div class="row"><label for="af">남은 저항</label><input id="af" type="range" min="0" max="10" bind:value={after} /><span class="lvl">{after}</span></div>
			<button class="go" onclick={() => finish(true)}>다 했어요</button>
			<div class="row2">
				<button class="ghost" onclick={() => run(5 * 60)}>5분 더</button>
				<button class="ghost" onclick={() => finish(false)}>여기까지</button>
			</div>
		{/if}
	{/if}
</Sheet>

<style>
	.dial { display: grid; justify-items: center; }
	.dial :global(.dial) { width: min(100%, 300px); }
	.row2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
	.row2 .go { font-size: 20px; min-height: 52px; padding: 6px 12px; }
	.hint { margin: 0; text-align: center; font-size: 14px; color: var(--mut); }
	label { font-size: 15px; }
</style>
