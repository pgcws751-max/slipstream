<script lang="ts">
	import { onMount } from 'svelte';
	import { starts } from '#lib/store.svelte.ts';
	import { FEELS, DEFAULT_STEPS, MINUTES, type Feel } from '#lib/feels.ts';
	import Dial from '#lib/components/Dial.svelte';
	import History from '#lib/components/History.svelte';

	type Phase = 'idle' | 'run' | 'paused' | 'done';

	let task = $state('');
	let first = $state('');
	let before = $state(7);
	let after = $state(3);

	let phase = $state<Phase>('idle');
	let total = $state(starts.prefs.minutes * 60);
	let left = $state(starts.prefs.minutes * 60);
	let startedAt = 0;
	let timer: ReturnType<typeof setInterval> | undefined;
	let currentId: string | null = null;

	const feel = $derived(FEELS.find((f) => f.k === starts.prefs.feel));
	const suggestions = $derived(feel?.steps ?? DEFAULT_STEPS);
	const canStart = $derived(task.trim() !== '' && first.trim() !== '');

	const dialLabel = $derived(
		phase === 'idle' ? (first.trim() ? first.trim() : '첫 걸음을 적어 주세요') : phase === 'done' ? '해냈어요' : first.trim() || task.trim()
	);
	const dialSub = $derived(phase === 'idle' && first.trim() ? '첫 걸음' : phase === 'paused' ? '잠시 멈춤' : '');

	onMount(() => {
		starts.init().then(() => {
			if (phase === 'idle') total = left = starts.prefs.minutes * 60;
		});
		return () => clearInterval(timer);
	});

	function setFeel(k: Feel) {
		starts.prefs.feel = starts.prefs.feel === k ? null : k;
		starts.savePrefs();
	}
	function setMinutes(m: number) {
		starts.prefs.minutes = m;
		starts.savePrefs();
		if (phase === 'idle') total = left = m * 60;
	}

	function run(seconds: number) {
		total = left = seconds;
		startedAt = Date.now();
		phase = 'run';
		clearInterval(timer);
		timer = setInterval(tick, 500);
	}
	function tick() {
		left = Math.max(0, Math.round(total - (Date.now() - startedAt) / 1000));
		if (left <= 0) finish();
	}

	async function start() {
		currentId = await starts.add({
			task: task.trim(),
			feel: starts.prefs.feel,
			first_step: first.trim(),
			before,
			minutes: starts.prefs.minutes
		});
		run(starts.prefs.minutes * 60);
	}
	function togglePause() {
		if (phase === 'paused') {
			startedAt = Date.now() - (total - left) * 1000;
			phase = 'run';
			timer = setInterval(tick, 500);
		} else {
			clearInterval(timer);
			phase = 'paused';
		}
	}
	function finish() {
		clearInterval(timer);
		left = 0;
		phase = 'done';
		beep();
	}
	function beep() {
		try {
			const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
			const a = new A();
			const o = a.createOscillator();
			const g = a.createGain();
			o.frequency.value = 880;
			g.gain.setValueAtTime(0.15, a.currentTime);
			g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.6);
			o.connect(g).connect(a.destination);
			o.start();
			o.stop(a.currentTime + 0.6);
		} catch {
			/* 소리 재생 불가 */
		}
	}

	async function more() {
		if (currentId) {
			const s = starts.list.find((x) => x.id === currentId);
			await starts.patch(currentId, { after, minutes: (s?.minutes ?? 0) + 5 });
		}
		run(5 * 60);
	}
	async function stop() {
		if (currentId) await starts.patch(currentId, { after });
		currentId = null;
		phase = 'idle';
		first = '';
		total = left = starts.prefs.minutes * 60;
	}
</script>

<header class="top">
	<div>
		<h1>Slipstream</h1>
		<p>하기 싫은 마음은 그대로 두고, 딱 몇 분만 시작합니다.</p>
	</div>
	<div class="kpis">
		<div><b>{starts.today}</b><span>오늘 시작</span></div>
		<div><b>{starts.streak}</b><span>연속 일수</span></div>
		<div><b>{starts.list.length}</b><span>최근 90일</span></div>
	</div>
</header>

<main class="wrap">
	<section class="stage">
		<div class="steps">
			<div class="step">
				<h2><i>1</i><label for="task">미루고 있는 일</label></h2>
				<input id="task" type="text" placeholder="예: 보고서 초안 쓰기" maxlength="120" autocomplete="off" bind:value={task} />
			</div>

			<div class="step">
				<h2><i>2</i>지금 느끼는 저항</h2>
				<div class="chips" role="group" aria-label="저항의 종류">
					{#each FEELS as f (f.k)}
						<button class="chip" aria-pressed={starts.prefs.feel === f.k} onclick={() => setFeel(f.k)}>{f.k}</button>
					{/each}
				</div>
				{#if feel}<p class="tip">{feel.tip}</p>{/if}
				<div class="row" style="margin-top:10px">
					<label for="before">저항 강도</label>
					<input id="before" type="range" min="1" max="10" bind:value={before} />
					<span class="lvl">{before}</span>
				</div>
			</div>

			<div class="step">
				<h2><i>3</i><label for="first">아주 작은 첫 걸음</label></h2>
				<input id="first" type="text" placeholder="2분 안에 끝나는 동작 하나" maxlength="120" autocomplete="off" bind:value={first} />
				<div class="sugg">
					{#each suggestions as s (s)}<button type="button" onclick={() => (first = s)}>{s}</button>{/each}
				</div>
			</div>

			<div class="step">
				<h2><i>4</i>딱 이만큼만</h2>
				<div class="chips" role="group" aria-label="타이머 시간">
					{#each MINUTES as m (m)}
						<button class="chip" aria-pressed={starts.prefs.minutes === m} onclick={() => setMinutes(m)}>{m}분</button>
					{/each}
				</div>
			</div>
		</div>

		<div class="dialbox">
			<Dial {left} {total} full={phase === 'done'} label={dialLabel} sub={dialSub} />

			<div class="btns">
				{#if phase === 'idle'}
					<button class="go" disabled={!canStart} onclick={start}>출발</button>
				{:else if phase !== 'done'}
					<button class="ghost" onclick={togglePause}>{phase === 'paused' ? '계속' : '잠시 멈춤'}</button>
					<button class="ghost" onclick={finish}>지금 끝내기</button>
				{/if}
			</div>

			{#if phase === 'idle'}
				<p class="hint">{canStart ? '끝까지 안 해도 됩니다. 시작만 하면 이긴 거예요.' : '1번과 3번을 적으면 출발할 수 있어요.'}</p>
			{:else if phase !== 'done'}
				<p class="hint">생각은 그만, 손만 움직이세요.</p>
			{:else}
				<div class="done">
					<h2>시작했어요!</h2>
					<p>지금 저항은 얼마나 남았나요?</p>
					<div class="row">
						<input type="range" min="0" max="10" aria-label="끝난 뒤 저항 강도" bind:value={after} />
						<span class="lvl">{after}</span>
					</div>
					<div class="btns" style="margin-top:10px">
						<button class="go small" onclick={more}>5분 더</button>
						<button class="ghost" onclick={stop}>여기서 멈추기</button>
					</div>
				</div>
			{/if}
		</div>
	</section>

	<History />
</main>

<style>
	.top { background: var(--red); color: #fff; padding: 18px max(5vw, 16px); display: flex; flex-wrap: wrap; gap: 12px 28px; align-items: flex-end; justify-content: space-between; }
	.top h1 { margin: 0; font-size: clamp(32px, 5vw, 46px); line-height: 1.05; }
	.top p { margin: 4px 0 0; font-size: 15px; opacity: 0.92; }
	.kpis { display: flex; gap: 22px; }
	.kpis div { text-align: right; }
	.kpis b { display: block; font-family: var(--display); font-weight: 400; font-size: 30px; line-height: 1; }
	.kpis span { font-size: 13px; }
	.wrap { max-width: 1240px; margin: 0 auto; padding: clamp(20px, 3vw, 40px) max(5vw, 16px); }
	.stage { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: clamp(20px, 3vw, 44px); align-items: start; }
	.steps { display: grid; gap: 14px; }
	.step { background: var(--pane); border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; }
	.step h2 { margin: 0 0 8px; font-size: 20px; display: flex; gap: 10px; align-items: center; }
	.step h2 i { font-style: normal; width: 28px; height: 28px; border-radius: 50%; background: var(--navy); color: var(--bg); display: grid; place-items: center; font-size: 15px; flex: none; }
	.chips { display: flex; flex-wrap: wrap; gap: 8px; }
	.tip { margin: 10px 0 0; padding: 10px 12px; border-radius: 10px; background: var(--soft); font-size: 15px; }
	.sugg { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
	.sugg button { font-size: 14px; min-height: 36px; padding: 4px 10px; border-radius: 8px; border: 1px dashed var(--mut); background: none; color: var(--mut); }
	.sugg button:hover { color: var(--ink); border-color: var(--ink); }
	label { font-size: 15px; }
	h2 label { font-size: inherit; }
	.dialbox { position: sticky; top: 16px; display: grid; justify-items: center; gap: 16px; }
	.btns { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
	.hint { font-size: 14px; color: var(--mut); text-align: center; margin: 0; }
	.done { width: min(100%, 440px); background: var(--pane); border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; }
	.done h2 { margin: 0 0 4px; font-size: 22px; }
	.done p { margin: 0 0 10px; color: var(--mut); font-size: 15px; }
	.go.small { font-size: 20px; min-height: 52px; padding: 6px 26px; }
	@media (max-width: 860px) {
		.stage { grid-template-columns: minmax(0, 1fr); }
		.dialbox { position: static; order: -1; }
	}
</style>
