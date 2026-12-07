<script lang="ts">
	import { data } from '#lib/data.svelte.ts';
	import { fmtLen, fmtShort } from '#lib/date.ts';
	import { goalStat, milestoneDone } from '#lib/planner.ts';
	import type { Goal, Task } from '#lib/types.ts';
	import QuickAdd from './QuickAdd.svelte';

	type Props = { goal: Goal; today: string; active: number; todayTitles: string[]; open: boolean; ontoggle: () => void };
	let { goal, today, active, todayTitles, open, ontoggle }: Props = $props();

	const ms = $derived(data.t.milestones.filter((m) => m.goal_id === goal.id).sort((a, b) => a.position - b.position));
	const tasks = $derived(data.t.tasks.filter((t) => t.goal_id === goal.id));
	const st = $derived(goalStat(goal, data.t.milestones, data.t.tasks, today, data.settings, active));
	const loose = $derived(tasks.filter((t) => !t.milestone_id || !ms.some((m) => m.id === t.milestone_id)));

	async function addTask(msId: string | null, title: string, minutes: number) {
		const m = ms.find((x) => x.id === msId);
		await data.insert('tasks', { goal_id: goal.id, milestone_id: msId, title, minutes, due_date: m?.due_date ?? goal.due_date, priority: 2, status: 'todo', first_step: '', defer_until: null, done_at: null });
	}
	async function addMs(title: string) {
		await data.insert('milestones', { goal_id: goal.id, title, due_date: goal.due_date, position: ms.length });
	}
	const toggle = (t: Task) => data.update('tasks', t.id, t.status === 'done' ? { status: 'todo', done_at: null } : { status: 'done', done_at: new Date().toISOString() });
	const MINS = [15, 30, 45, 60, 90, 120];
</script>

{#snippet taskList(list: Task[], msId: string | null)}
	<ul class="tasks">
		{#each list as t (t.id)}
			<li class:done={t.status === 'done'}>
				<input type="checkbox" checked={t.status === 'done'} onchange={() => toggle(t)} aria-label="{t.title} 완료" />
				<input class="tt" type="text" value={t.title} maxlength="120" aria-label="할 일 이름" onchange={(e) => data.update('tasks', t.id, { title: e.currentTarget.value.trim() || t.title })} />
				<select value={t.minutes} aria-label="예상 시간" onchange={(e) => data.update('tasks', t.id, { minutes: +e.currentTarget.value })}>
					{#each [...new Set([...MINS, t.minutes])].sort((a, b) => a - b) as m (m)}<option value={m}>{m}분</option>{/each}
				</select>
				<button class="x" aria-label="{t.title} 삭제" onclick={() => data.remove('tasks', t.id)}>×</button>
			</li>
		{/each}
	</ul>
	<QuickAdd placeholder="할 일 추가" onadd={(t, m) => addTask(msId, t, m)} />
{/snippet}

<article class="goal">
	<header>
		<h2>{goal.title}</h2>
		<span class="due">{goal.due_date ? `${fmtShort(goal.due_date)} 마감` : '마감 없음'}</span>
	</header>
	<div class="bar"><div class="track"><div style:width="{st.pct}%" class:hot={!!st.alert}></div></div><b>{st.pct}%</b></div>
	{#if st.alert}<p class="alert"><b>지연 조기 경보</b> · {st.alert}</p>{/if}

	{#if !open}
		<ul class="ms">
			{#each ms as m (m.id)}
				{@const done = milestoneDone(m, data.t.tasks)}
				<li class:done class:cur={st.currentMilestone?.id === m.id}><i></i><span>{m.title}</span><small>{done ? '완료' : m.due_date ? fmtShort(m.due_date) : ''}</small></li>
			{/each}
		</ul>
	{:else}
		<div class="edit">
			<div class="two">
				<label class="field">목표<input type="text" value={goal.title} maxlength="120" onchange={(e) => data.update('goals', goal.id, { title: e.currentTarget.value.trim() || goal.title })} /></label>
				<label class="field">마감<input type="date" value={goal.due_date ?? ''} onchange={(e) => data.update('goals', goal.id, { due_date: e.currentTarget.value || null })} /></label>
			</div>
			{#each ms as m (m.id)}
				<section class="msed">
					<div class="mh">
						<input class="mt" type="text" value={m.title} maxlength="120" aria-label="마일스톤 이름" onchange={(e) => data.update('milestones', m.id, { title: e.currentTarget.value.trim() || m.title })} />
						<input type="date" value={m.due_date ?? ''} aria-label="마일스톤 마감" onchange={(e) => data.update('milestones', m.id, { due_date: e.currentTarget.value || null })} />
						<button class="x" aria-label="{m.title} 삭제" onclick={() => data.remove('milestones', m.id)}>×</button>
					</div>
					{@render taskList(tasks.filter((t) => t.milestone_id === m.id), m.id)}
				</section>
			{/each}
			{#if loose.length}
				<section class="msed"><div class="mh"><b>마일스톤 없음</b></div>{@render taskList(loose, null)}</section>
			{/if}
			<QuickAdd placeholder="마일스톤 추가" withMinutes={false} onadd={(t) => addMs(t)} />
			<button class="del" onclick={() => data.remove('goals', goal.id)}>목표 삭제</button>
		</div>
	{/if}

	<footer>
		<span>오늘 배치: {todayTitles.length ? todayTitles.join(' · ') : '없음'}</span>
		<button class="link" aria-expanded={open} onclick={ontoggle}>{open ? '접기' : `편집 · 남은 ${fmtLen(st.remaining)}`}</button>
	</footer>
</article>

<style>
	.goal { border-radius: 16px; background: var(--pane); padding: 14px 16px; display: grid; gap: 10px; }
	header { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; }
	h2 { margin: 0; font-family: inherit; font-size: 18px; font-weight: 700; overflow-wrap: anywhere; }
	.due { font-size: 13px; color: var(--mut); white-space: nowrap; }
	.bar { display: flex; align-items: center; gap: 10px; }
	.track { flex: 1; height: 8px; border-radius: 4px; background: var(--line); overflow: hidden; }
	.track div { height: 100%; background: var(--navy); border-radius: 4px; }
	.track div.hot { background: var(--red); }
	.bar b { font-family: var(--display); font-weight: 400; font-size: 18px; width: 3em; text-align: right; }
	.alert { margin: 0; font-size: 14px; line-height: 1.45; background: var(--soft); border-radius: 10px; padding: 8px 10px; }
	.ms { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
	.ms li { display: flex; align-items: center; gap: 10px; font-size: 15px; color: var(--mut); }
	.ms i { width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--line); flex: none; }
	.ms span { flex: 1; }
	.ms small { font-size: 13px; white-space: nowrap; }
	.ms li.done i { background: var(--navy); border-color: var(--navy); }
	.ms li.cur { color: var(--ink); }
	.ms li.cur i { border-color: var(--red); }
	footer { border-top: 1px solid var(--line); padding-top: 8px; display: flex; justify-content: space-between; gap: 10px; font-size: 13px; color: var(--navy); align-items: center; }
	.link { background: none; border: 0; color: var(--mut); text-decoration: underline; font-size: 13px; min-height: 36px; white-space: nowrap; }
	.edit { display: grid; gap: 12px; }
	.two { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 8px; }
	.msed { background: var(--bg); border-radius: 12px; padding: 8px; display: grid; gap: 6px; }
	.mh { display: flex; gap: 6px; align-items: center; }
	.mh .mt { font-weight: 700; }
	.mh input[type='date'] { width: 8.6em; flex: none; font-size: 14px; padding: 8px 6px; }
	.tasks { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
	.tasks li { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto 40px; gap: 6px; align-items: center; }
	.tasks input[type='checkbox'] { width: 20px; height: 20px; flex: none; accent-color: var(--navy); }
	.tasks .tt { padding: 8px 10px; }
	.tasks li.done .tt { text-decoration: line-through; color: var(--mut); }
	select { width: auto; flex: none; padding: 8px 4px; font-size: 14px; }
	.x { width: 40px; height: 40px; flex: none; border: 0; background: none; color: var(--mut); font-size: 20px; border-radius: 8px; }
	.del { justify-self: start; border: 0; background: none; color: var(--red); font-size: 14px; text-decoration: underline; min-height: 40px; }
	@media (max-width: 420px) { .two { grid-template-columns: minmax(0, 1fr); } }
</style>
