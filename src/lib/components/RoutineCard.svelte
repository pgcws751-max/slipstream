<script lang="ts">
	import { resolve } from '$app/paths';
	import { data } from '../data.svelte.ts';
	import { dayKey, nowMin } from '../date.ts';
	import { hm, logToday, missionState, msg, stageName } from '../routine.ts';
	import type { Routine } from '../types.ts';

	let { clock }: { clock: Date } = $props();

	let tick = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => (tick = Date.now()), 1000);
		return () => clearInterval(id);
	});

	const today = $derived(dayKey(clock));
	const routines = $derived(data.t.routines.filter((r) => r.active));
	const logOf = (r: Routine) => data.t.routine_logs.find((l) => l.routine_id === r.id && l.date === today);
	const logsOf = (r: Routine) => data.t.routine_logs.filter((l) => l.routine_id === r.id);
	const seed = $derived(new Date(clock).getDate());

	function elapsed(r: Routine) {
		const l = logOf(r);
		if (!l?.started_at) return 0;
		return Math.max(0, Math.floor((tick - new Date(l.started_at).getTime()) / 1000));
	}
	function currentItem(r: Routine, sec: number) {
		let acc = 0;
		for (const [i, it] of r.program.entries()) {
			acc += it.minutes * 60;
			if (sec < acc) return i;
		}
		return r.program.length - 1;
	}
	const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
</script>

{#if !data.remote}
	<section class="card">
		<h2>오늘의 운동</h2>
		<p class="muted">로그인하면 추천 운동 30분이 매일 등록되고, 시작 전·시작·끝 알림과 미션(3일 → 1주 → 1달)이 진행돼요.
			<a href={resolve('/plan')}>계획 탭 → 계정에서 로그인</a></p>
	</section>
{/if}

{#each routines as r (r.id)}
	{@const log = logOf(r)}
	{@const m = missionState(r, logsOf(r), today)}
	{@const sec = elapsed(r)}
	<section class="card" class:done={log?.status === 'done'}>
		<div class="top">
			<div>
				<div class="sub">오늘의 운동 · {hm(r.start_min)} · {r.minutes}분</div>
				<h2>{r.title}</h2>
			</div>
			<div class="mission" aria-label="{stageName(m.target)} {m.done}/{m.target}일">
				<small>{stageName(m.target)}</small>
				{#if m.target <= 7}
					<div class="dots">{#each Array(m.target) as _, i (i)}<i class:on={i < m.done}></i>{/each}</div>
				{:else}
					<div class="bar"><b style="width:{(m.done / m.target) * 100}%"></b></div>
				{/if}
				<small>{m.done}/{m.target}일</small>
			</div>
		</div>

		<ol class="prog">
			{#each r.program as it, i (i)}
				<li class:now={log?.status === 'started' && currentItem(r, sec) === i}>
					<span>{it.name}</span><small>{it.minutes}분</small>
					{#if it.detail}<em>{it.detail}</em>{/if}
				</li>
			{/each}
		</ol>

		{#if !log}
			{#if nowMin(clock) < r.start_min}
				<p class="muted note">{hm(r.start_min)}에 시작해요. {r.remind_before}분 전에 알려 드릴게요.</p>
			{:else}
				<p class="note">시작할 시간이 지났어요. 지금이라도 5분만 시작해 볼까요?</p>
			{/if}
			<div class="row">
				<button class="btn red" onclick={() => logToday(r, 'started')}>시작</button>
				<button class="ghost" onclick={() => logToday(r, 'missed')}>오늘은 못 해요</button>
			</div>
		{:else if log.status === 'started'}
			<div class="timer" aria-live="off">
				<b>{mmss(Math.min(sec, r.minutes * 60))}</b> / {r.minutes}:00
				{#if sec >= r.minutes * 60}<span class="ok">시간 다 됐어요!</span>{/if}
			</div>
			<div class="row">
				<button class="btn red" onclick={() => logToday(r, 'done')}>완료</button>
				<button class="ghost" onclick={() => logToday(r, 'missed')}>못 했어요</button>
			</div>
		{:else if log.status === 'done'}
			<p class="praise" role="status">{msg.praise(r, m, seed)}</p>
			{#if m.state === 'success'}<p class="praise big">{msg.missionSuccess(m.target)}</p>{/if}
			<p class="muted note">{msg.next(r)}</p>
		{:else}
			<p class="effort" role="status">{msg.effort(r, seed)}</p>
			{#if m.state === 'failed'}<p class="effort">{msg.missionFailed(m.target, m.done)}</p>{/if}
			<p class="muted note">{msg.next(r)}</p>
			<button class="ghost" onclick={() => logToday(r, 'started')}>그래도 지금 해 볼래요</button>
		{/if}
	</section>
{/each}

<style>
	.card { border: 1px solid var(--line); border-radius: 16px; padding: 14px 16px; display: grid; gap: 10px; margin-bottom: 14px; }
	.card.done { border-color: var(--navy); }
	.card h2 { margin: 0; font-size: 22px; }
	.sub { color: var(--mut); font-size: 13px; }
	.top { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; }
	.mission { display: grid; gap: 4px; justify-items: end; min-width: 92px; }
	.mission small { color: var(--mut); font-size: 12px; }
	.dots { display: flex; gap: 4px; }
	.dots i { width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--red); }
	.dots i.on { background: var(--red); }
	.bar { width: 92px; height: 8px; background: var(--pane); border-radius: 4px; overflow: hidden; }
	.bar b { display: block; height: 100%; background: var(--red); }
	.prog { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; counter-reset: s; }
	.prog li { display: grid; grid-template-columns: 1fr auto; gap: 0 8px; padding: 6px 10px; border-radius: 10px; background: var(--pane); }
	.prog li.now { background: var(--red); color: #fff; }
	.prog li.now small, .prog li.now em { color: #fff; }
	.prog small { color: var(--mut); }
	.prog em { grid-column: 1 / -1; font-style: normal; font-size: 13px; color: var(--mut); }
	.note { margin: 0; font-size: 14px; }
	.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
	.timer { font-size: 15px; color: var(--mut); }
	.timer b { font-family: var(--display); font-size: 34px; color: var(--ink); }
	.ok { color: var(--red); margin-left: 6px; }
	.praise { margin: 0; color: var(--navy); font-weight: 700; }
	.praise.big { font-size: 18px; }
	.effort { margin: 0; color: var(--red); font-weight: 700; }
</style>
