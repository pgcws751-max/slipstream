<script lang="ts">
	import { data } from '#lib/data.svelte.ts';
	import { addDays, dayKey, hhmm, parseHHMM } from '#lib/date.ts';
	import { breakdown } from '#lib/planner.ts';
	import { aiBreakdown, aiReady, type AiMilestone } from '#lib/ai.ts';
	import GoalCard from '#lib/components/GoalCard.svelte';
	import QuickAdd from '#lib/components/QuickAdd.svelte';
	import Auth from '#lib/components/Auth.svelte';
	import RoutineSettings from '#lib/components/RoutineSettings.svelte';
	import { fmtLen } from '#lib/date.ts';
	import type { Settings } from '#lib/types.ts';

	const today = dayKey(new Date());
	const goals = $derived(data.t.goals.filter((g) => !g.archived));
	const loose = $derived(data.t.tasks.filter((t) => !t.goal_id));
	const todayBlocks = $derived(data.t.plan_blocks.filter((b) => b.date === today && b.kind === 'task'));
	const titlesFor = (goalId: string) =>
		todayBlocks.filter((b) => data.t.tasks.find((t) => t.id === b.task_id)?.goal_id === goalId).map((b) => b.title);

	let title = $state('');
	let due = $state(addDays(today, 28));
	let openId = $state<string | null>(null);
	let busy = $state(false);
	let note = $state('');
	const useAi = $derived(aiReady());

	async function split(e: SubmitEvent) {
		e.preventDefault();
		if (!title.trim() || busy) return;
		busy = true;
		note = '';
		let plan: AiMilestone[] = breakdown(title.trim(), today, due || null);
		if (useAi) {
			try {
				const res = await aiBreakdown(title.trim(), today, due || null);
				if (res.length) plan = res;
				else note = 'AI가 빈 답을 줘서 기본 틀로 쪼갰어요.';
			} catch (err) {
				note = `AI 쪼개기를 못 해서 기본 틀로 쪼갰어요. (${(err as Error).message})`;
			}
		}
		const g = await data.insert('goals', { title: title.trim(), due_date: due || null, archived: false });
		for (const [i, m] of plan.entries()) {
			const ms = await data.insert('milestones', { goal_id: g.id, title: m.title, due_date: m.due_date, position: i });
			for (const t of m.tasks)
				await data.insert('tasks', { goal_id: g.id, milestone_id: ms.id, title: t.title, minutes: t.minutes, due_date: m.due_date, priority: 2, status: 'todo', first_step: t.first_step, defer_until: null, done_at: null });
		}
		title = '';
		openId = g.id;
		busy = false;
	}

	// 하루 설정
	let s = $state<Settings>({ ...data.settings });
	$effect(() => {
		s = { ...data.settings };
	});
	const dirty = $derived(JSON.stringify(s) !== JSON.stringify(data.settings));
	const setTime = (k: 'day_start' | 'day_end', v: string) => (s[k] = parseHHMM(v));
</script>

<header class="page-h">
	<div>
		<div class="sub">진행 중인 목표 {goals.length}개</div>
		<h1>계획</h1>
	</div>
</header>

<form class="split" onsubmit={split}>
	<label for="gt">새 목표를 적으면 마일스톤과 할 일로 쪼개 드려요</label>
	<input id="gt" type="text" maxlength="120" placeholder="예: 1월까지 포트폴리오 사이트 완성" bind:value={title} />
	<div class="row">
		<label class="field due">마감<input type="date" min={today} bind:value={due} /></label>
		<button class="btn red" disabled={!title.trim() || busy}>{busy ? (useAi ? 'AI가 쪼개는 중…' : '쪼개는 중…') : useAi ? 'AI로 쪼개기' : '쪼개기'}</button>
	</div>
	{#if note}<p class="hint warn" role="status">{note}</p>{/if}
	<p class="muted hint">
		{#if useAi}AI가 단계별 마일스톤과 바로 시작할 수 있는 할 일로 나눠 드려요. 편집에서 자유롭게 고치세요.
		{:else}준비 · 본 작업 · 마무리로 나눠 드려요. 로그인하면 AI가 목표에 맞게 쪼개 줘요.{/if}
	</p>
</form>

<div class="list">
	{#each goals as g (g.id)}
		<GoalCard goal={g} {today} active={goals.length} todayTitles={titlesFor(g.id)} open={openId === g.id} ontoggle={() => (openId = openId === g.id ? null : g.id)} />
	{:else}
		<p class="muted">아직 목표가 없어요. 위에 하나 적어 보세요.</p>
	{/each}

	<section class="box">
		<h2>목표 없는 할 일</h2>
		<ul>
			{#each loose as t (t.id)}
				<li class:done={t.status === 'done'}>
					<input type="checkbox" checked={t.status === 'done'} aria-label="{t.title} 완료" onchange={() => data.update('tasks', t.id, t.status === 'done' ? { status: 'todo', done_at: null } : { status: 'done', done_at: new Date().toISOString() })} />
					<span>{t.title}</span><small>{fmtLen(t.minutes)}</small>
					<button class="x" aria-label="{t.title} 삭제" onclick={() => data.remove('tasks', t.id)}>×</button>
				</li>
			{/each}
		</ul>
		<QuickAdd placeholder="할 일 추가" onadd={(title, minutes) => data.insert('tasks', { goal_id: null, milestone_id: null, title, minutes, due_date: null, priority: 2, status: 'todo', first_step: '', defer_until: null, done_at: null })} />
	</section>

	<section class="box">
		<h2>운동 루틴 · 알림</h2>
		<RoutineSettings />
	</section>

	<section class="box">
		<h2>하루 설정</h2>
		<div class="grid">
			<label class="field">하루 시작<input type="time" step="300" value={hhmm(s.day_start)} onchange={(e) => setTime('day_start', e.currentTarget.value)} /></label>
			<label class="field">하루 끝<input type="time" step="300" value={hhmm(s.day_end)} onchange={(e) => setTime('day_end', e.currentTarget.value)} /></label>
			<label class="field">하루 집중 한도(분)<input type="number" min="30" max="900" step="15" bind:value={s.focus_max} /></label>
			<label class="field">버퍼(분)<input type="number" min="0" max="60" step="5" bind:value={s.buffer_min} /></label>
			<label class="field">버퍼 간격(분 연속 작업 후)<input type="number" min="30" max="480" step="15" bind:value={s.buffer_every} /></label>
		</div>
		<button class="btn" disabled={!dirty || s.day_end <= s.day_start} onclick={() => data.saveSettings(s)}>설정 저장</button>
	</section>

	<section class="box"><h2>계정</h2><Auth /></section>
</div>

<style>
	.split { border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; display: grid; gap: 8px; margin-bottom: 14px; }
	.split > label { font-size: 14px; color: var(--mut); }
	.split .row { align-items: flex-end; flex-wrap: nowrap; }
	.due { flex: 1; }
	.hint { margin: 0; font-size: 13px; }
	.warn { color: var(--red); }
	.list { display: grid; gap: 14px; }
	.box { border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; display: grid; gap: 8px; }
	.box h2 { margin: 0; font-size: 18px; }
	.box ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
	.box li { display: flex; gap: 8px; align-items: center; }
	.box li span { flex: 1; overflow-wrap: anywhere; }
	.box li small { color: var(--mut); white-space: nowrap; }
	.box li.done span { text-decoration: line-through; color: var(--mut); }
	.box input[type='checkbox'] { width: 20px; height: 20px; accent-color: var(--navy); }
	.x { width: 40px; height: 40px; border: 0; background: none; color: var(--mut); font-size: 20px; border-radius: 8px; }
	.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
	.box > .btn { justify-self: start; }
</style>
