<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { data } from '#lib/data.svelte.ts';
	import { addDays, dayKey, fmtDay, fmtLen, hhmm, nowMin } from '#lib/date.ts';
	import { diffPlans, schedule } from '#lib/scheduler.ts';
	import type { PlanBlock, Task } from '#lib/types.ts';
	import ReplanSheet from '#lib/components/ReplanSheet.svelte';
	import StartSheet from '#lib/components/StartSheet.svelte';
	import SkipSheet from '#lib/components/SkipSheet.svelte';
	import FixedSheet from '#lib/components/FixedSheet.svelte';
	import AiSheet from '#lib/components/AiSheet.svelte';
	import RoutineCard from '#lib/components/RoutineCard.svelte';
	import { tick } from 'svelte';

	let clock = $state(new Date());
	onMount(() => {
		const id = setInterval(() => (clock = new Date()), 30_000);
		return () => clearInterval(id);
	});
	const today = $derived(dayKey(clock));
	const now = $derived(nowMin(clock));

	const taskById = $derived(new Map(data.t.tasks.map((t) => [t.id, t])));
	const goalById = $derived(new Map(data.t.goals.map((g) => [g.id, g])));
	const saved = $derived(data.t.plan_blocks.filter((b) => b.date === today).sort((a, b) => a.start_min - b.start_min || (a.kind === 'fixed' ? -1 : 1)));

	const proposal = $derived(
		schedule({ date: today, now, tasks: data.t.tasks, fixed: data.t.fixed_events, settings: data.settings, current: saved })
	);
	const moves = $derived(diffPlans(saved, proposal.blocks, now));

	// 할 일 위치가 그대로면(고정 일정·버퍼만 달라짐) 조용히 반영, 첫 계획도 조용히 생성
	const sig = (bs: { kind: string; task_id: string | null; fixed_id: string | null; start_min: number; end_min: number }[]) =>
		bs.map((b) => `${b.kind}:${b.task_id ?? b.fixed_id ?? ''}:${b.start_min}-${b.end_min}`).join('|');
	let applying = false;
	$effect(() => {
		if (applying) return;
		const firstPlan = saved.length === 0 && proposal.blocks.length > 0;
		if ((firstPlan || moves.length === 0) && sig(saved) !== sig(proposal.blocks)) {
			applying = true;
			data.replaceDay(today, proposal.blocks).finally(() => (applying = false));
		}
	});

	const focus = $derived(saved.filter((b) => b.kind === 'task').reduce((s, b) => s + b.end_min - b.start_min, 0));
	const buffer = $derived(saved.filter((b) => b.kind === 'buffer').reduce((s, b) => s + b.end_min - b.start_min, 0));
	const skipCount = $derived.by(() => {
		const m = new Map<string, number>();
		for (const o of data.t.obstacles) if (o.task_id) m.set(o.task_id, (m.get(o.task_id) ?? 0) + 1);
		return m;
	});
	/** 저항 예보: 이 일로 '못 했어요'를 남긴 적이 있으면 높음 */
	const heavy = (b: PlanBlock) => !!b.task_id && (skipCount.get(b.task_id) ?? 0) > 0 && b.end_min > now;
	const actionable = $derived(
		saved.find((b) => b.kind === 'task' && b.task_id && taskById.get(b.task_id)?.status === 'todo' && b.end_min > now)?.id ?? null
	);

	const briefing = $derived.by(() => {
		const tasks = saved.filter((b) => b.kind === 'task' && b.task_id);
		if (!tasks.length) return '';
		const per = new Map<string, number>();
		for (const b of tasks) {
			const g = taskById.get(b.task_id!)?.goal_id;
			if (g) per.set(g, (per.get(g) ?? 0) + b.end_min - b.start_min);
		}
		const top = [...per.entries()].sort((a, b) => b[1] - a[1])[0];
		const h = saved.find(heavy);
		let s = top ? `오늘은 ${goalById.get(top[0])?.title ?? '목표'}에 ${fmtLen(top[1])}을 배치했어요.` : `오늘 할 일 ${tasks.length}개를 배치했어요.`;
		if (h) s += ` ${hhmm(h.start_min)} '${h.title}'이 무거울 수 있어 첫 걸음을 미리 정해 두세요.`;
		return s;
	});

	let replanOpen = $state(false);
	let fixedOpen = $state(false);
	let aiOpen = $state(false);
	let startTask = $state<Task | null>(null);
	let skipTask = $state<Task | null>(null);

	/** AI 제안을 사용자가 적용했으면 바로 다시 배치 */
	async function aiApplied() {
		await tick();
		await data.replaceDay(today, proposal.blocks);
	}

	async function applyReplan() {
		await data.replaceDay(today, proposal.blocks);
		replanOpen = false;
	}
	async function toggleDone(t: Task) {
		await data.update('tasks', t.id, t.status === 'done' ? { status: 'todo', done_at: null } : { status: 'done', done_at: new Date().toISOString() });
	}
	async function skip(r: { reason: string; note: string; tomorrow: boolean }) {
		const t = skipTask;
		if (!t) return;
		skipTask = null;
		await data.insert('obstacles', { task_id: t.id, reason: r.reason, note: r.note.trim() });
		if (r.tomorrow) await data.update('tasks', t.id, { defer_until: addDays(today, 1) });
		// 이 일의 블록을 빼고 바로 다시 배치 (사용자가 이미 선택했으므로 확인 없이)
		const rest = saved.filter((b) => b.task_id !== t.id);
		const next = schedule({ date: today, now, tasks: data.t.tasks, fixed: data.t.fixed_events, settings: data.settings, current: rest });
		await data.replaceDay(today, next.blocks);
	}
</script>

<header class="page-h">
	<div>
		<div class="sub">{fmtDay(today)}</div>
		<h1>오늘</h1>
	</div>
	<div class="tot">집중 <b>{fmtLen(focus)}</b><br />버퍼 <b>{fmtLen(buffer)}</b></div>
</header>

<RoutineCard {clock} />

{#if briefing}
	<section class="brief" aria-label="브리핑">
		<div class="k">{now < 720 ? '아침 브리핑' : now < 1080 ? '오후 브리핑' : '저녁 정리'}</div>
		<p>{briefing}</p>
	</section>
{/if}

{#if moves.length}
	<button class="banner" onclick={() => (replanOpen = true)}>
		<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
		<span><b>일정이 달라졌어요.</b><br />{moves[0].title}: {moves[0].why}{moves.length > 1 ? ` 외 ${moves.length - 1}건` : ''}</span>
		<em>재배치 보기</em>
	</button>
{/if}

{#if !saved.length}
	<section class="empty">
		<h2>아직 배치할 일이 없어요</h2>
		<p>계획 탭에서 목표를 쪼개면, 할 일이 오늘의 빈 시간에 자동으로 들어와요.</p>
		<a class="btn" href={resolve('/plan')}>목표 쪼개러 가기</a>
	</section>
{:else}
	<ol class="tl">
		{#each saved as b (b.id)}
			{@const t = b.task_id ? taskById.get(b.task_id) : undefined}
			{@const done = t?.status === 'done'}
			{@const isNow = b.start_min <= now && now < b.end_min}
			<li class="row {b.kind}" class:done class:past={b.end_min <= now && !done && b.kind !== 'task'} class:now={isNow}>
				<span class="time">{hhmm(b.start_min)}</span>
				<span class="rail" aria-hidden="true"><i></i></span>
				<div class="card">
					<div class="top">
						{#if t}
							<button class="chk" aria-pressed={done} aria-label="{t.title} {done ? '완료 취소' : '완료'}" onclick={() => toggleDone(t)}>
								{#if done}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>{/if}
							</button>
						{/if}
						<span class="title">{b.title}</span>
						<span class="len">{fmtLen(b.end_min - b.start_min)}</span>
					</div>
					{#if t?.goal_id && goalById.get(t.goal_id)}<div class="goal">→ {goalById.get(t.goal_id)?.title}</div>{/if}
					{#if heavy(b) && !done}<div class="fc">저항 예보 높음{t?.first_step ? ` · 첫 걸음: ${t.first_step}` : ' · 첫 걸음을 정해 두세요'}</div>{/if}
					{#if b.id === actionable && t}
						<div class="acts">
							<button class="go sm" onclick={() => (startTask = t)}>출발</button>
							<button class="ghost" onclick={() => (skipTask = t)}>못 했어요</button>
						</div>
					{/if}
				</div>
			</li>
		{/each}
	</ol>
	{#if proposal.unplaced.length}<p class="muted small">오늘 자리가 없는 일 {proposal.unplaced.length}개는 다음 날로 넘어가요.</p>{/if}
{/if}

<div class="tools">
	<button class="ghost" onclick={() => (fixedOpen = true)}>+ 고정 일정</button>
</div>

<button class="ai" aria-label="AI에게 묻기" onclick={() => (aiOpen = true)}>
	<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2" /></svg>
</button>

<ReplanSheet open={replanOpen} {moves} unplaced={proposal.unplaced.length} onapply={applyReplan} onclose={() => (replanOpen = false)} />
<StartSheet task={startTask} onclose={() => (startTask = null)} />
<SkipSheet task={skipTask} onclose={() => (skipTask = null)} ondone={skip} />
<FixedSheet open={fixedOpen} onclose={() => (fixedOpen = false)} onsaved={() => {}} />
<AiSheet open={aiOpen} {today} {now} onclose={() => (aiOpen = false)} onapplied={aiApplied} />

<style>
	.tot { text-align: right; font-size: 13px; color: var(--mut); }
	.tot b { color: var(--ink); }
	.brief { background: var(--navy); color: var(--bg); border-radius: 16px; padding: 14px 16px; margin-bottom: 12px; }
	.brief .k { font-size: 13px; opacity: 0.8; }
	.brief p { margin: 4px 0 0; line-height: 1.5; }
	.banner { width: 100%; display: flex; gap: 12px; align-items: center; text-align: left; background: var(--soft); color: var(--ink); border: 0; border-radius: 14px; padding: 12px 14px; margin-bottom: 12px; font-size: 14px; line-height: 1.4; }
	.banner svg { color: var(--red); flex: none; }
	.banner span { flex: 1; }
	.banner em { font-style: normal; font-weight: 700; color: var(--red); white-space: nowrap; }
	.empty { background: var(--pane); border-radius: 16px; padding: 20px; display: grid; gap: 8px; justify-items: start; }
	.empty h2 { margin: 0; font-size: 22px; }
	.empty p { margin: 0; color: var(--mut); }
	.empty .btn { display: inline-flex; align-items: center; text-decoration: none; }
	.tl { list-style: none; margin: 0; padding: 0; }
	.row { display: grid; grid-template-columns: 52px 20px minmax(0, 1fr); column-gap: 8px; }
	.time { font-family: var(--display); font-size: 17px; padding-top: 10px; white-space: nowrap; }
	.rail { display: flex; flex-direction: column; align-items: center; }
	.rail i { width: 12px; height: 12px; margin-top: 15px; border-radius: 50%; background: var(--bg); border: 2px solid var(--line); }
	.rail::after { content: ''; flex: 1; width: 2px; background: var(--line); }
	.card { margin: 4px 0 6px; padding: 8px 12px; border-radius: 12px; background: var(--pane); border: 1px solid transparent; }
	.fixed .card, .buffer .card { background: var(--bg); border-color: var(--line); }
	.buffer .title { color: var(--mut); }
	.top { display: flex; gap: 8px; align-items: center; }
	.title { flex: 1; font-weight: 500; overflow-wrap: anywhere; }
	.len { font-size: 13px; color: var(--mut); white-space: nowrap; }
	.goal { font-size: 13px; color: var(--navy); margin-top: 2px; }
	.fc { margin-top: 6px; font-size: 13px; color: light-dark(#a3301b, #ffb3a3); background: var(--soft); border-radius: 8px; padding: 6px 8px; }
	.chk { width: 24px; height: 24px; flex: none; border-radius: 50%; border: 2px solid var(--mut); background: var(--bg); color: var(--bg); display: grid; place-items: center; padding: 0; position: relative; }
	.chk::before { content: ''; position: absolute; inset: -10px; }
	.chk[aria-pressed='true'] { background: var(--navy); border-color: var(--navy); }
	.done .title { text-decoration: line-through; color: var(--mut); }
	.done .time, .past .time { color: var(--mut); }
	.done .rail i { background: var(--navy); border-color: var(--navy); }
	.now .rail i { background: var(--red); border-color: var(--red); }
	.now .card { background: var(--bg); border-color: var(--red); }
	.acts { display: flex; gap: 8px; margin-top: 8px; }
	.go.sm { flex: 1; font-size: 18px; min-height: 44px; padding: 4px 16px; }
	.small { font-size: 14px; }
	.tools { margin-top: 16px; display: flex; gap: 8px; }
	.ai { position: fixed; right: max(20px, calc(50% - 260px)); bottom: calc(84px + env(safe-area-inset-bottom, 0px)); width: 56px; height: 56px; border-radius: 50%; border: 0; background: var(--ink); color: var(--bg); display: grid; place-items: center; box-shadow: 0 6px 16px rgb(0 0 0 / 0.18); z-index: 15; }
</style>
