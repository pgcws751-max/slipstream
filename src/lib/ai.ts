/** AI 호출 (Supabase Edge Function "ai"). 로그인해야 쓸 수 있어요. */
import { supabase } from './supabase.ts';
import { data } from './data.svelte.ts';
import { hhmm } from './date.ts';
import { goalStat } from './planner.ts';

export type AiMilestone = { title: string; due_date: string | null; tasks: { title: string; minutes: number; first_step: string }[] };
export type AiAction =
	| { name: 'add_task'; input: { title: string; minutes: number; due_date: string | null; first_step: string; goal_id: string | null } }
	| { name: 'defer_task'; input: { task_id: string; until: string } }
	| { name: 'complete_task'; input: { task_id: string } }
	| { name: 'add_fixed_event'; input: { title: string; start: string; end: string; date: string | null } }
	| { name: 'remove_fixed_event'; input: { fixed_id: string } };
export type ChatMsg = { role: 'user' | 'assistant'; content: string };

export const aiReady = () => !!(supabase && data.user);

async function call<T>(body: Record<string, unknown>): Promise<T> {
	if (!supabase || !data.user) throw new Error('AI는 로그인한 뒤에 쓸 수 있어요. 계획 탭 아래 계정에서 로그인해 주세요.');
	const { data: res, error } = await supabase.functions.invoke('ai', { body });
	if (error) {
		let msg = error.message;
		try {
			const ctx = (error as { context?: Response }).context;
			const j = ctx ? await ctx.json() : null;
			if (j?.error) msg = j.error;
		} catch {
			/* 본문 없음 */
		}
		throw new Error(msg);
	}
	if (res?.error) throw new Error(res.error);
	return res as T;
}

const clampMin = (m: number) => Math.min(240, Math.max(5, Math.round((Number(m) || 30) / 5) * 5));

export async function aiBreakdown(title: string, today: string, due: string | null): Promise<AiMilestone[]> {
	const s = data.settings;
	const others = data.t.goals.filter((g) => !g.archived).map((g) => `- ${g.title}${g.due_date ? ` (마감 ${g.due_date})` : ''}`);
	const context = `하루 ${hhmm(s.day_start)}~${hhmm(s.day_end)}, 집중 한도 ${s.focus_max}분\n진행 중인 목표:\n${others.join('\n') || '없음'}`;
	const res = await call<{ milestones: AiMilestone[] }>({ action: 'breakdown', title, today, due_date: due, context });
	const valid = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
	return (res.milestones ?? [])
		.filter((m) => m.title && m.tasks?.length)
		.map((m) => ({
			title: m.title.slice(0, 120),
			due_date: valid(m.due_date) && (!due || m.due_date! <= due) ? m.due_date : due,
			tasks: m.tasks.filter((t) => t.title).map((t) => ({ title: t.title.slice(0, 200), minutes: clampMin(t.minutes), first_step: (t.first_step ?? '').slice(0, 200) }))
		}));
}

/** AI 비서에게 보낼 지금 상태 (필요한 것만) */
export function snapshot(today: string, nowMin: number) {
	const t = data.t;
	const s = data.settings;
	const active = t.goals.filter((g) => !g.archived);
	const obstacleCount = (id: string) => t.obstacles.filter((o) => o.task_id === id).length;
	return JSON.stringify({
		today,
		now: hhmm(nowMin),
		settings: { day: `${hhmm(s.day_start)}-${hhmm(s.day_end)}`, focus_max_min: s.focus_max },
		plan_today: t.plan_blocks
			.filter((b) => b.date === today)
			.sort((a, b) => a.start_min - b.start_min)
			.map((b) => ({ kind: b.kind, title: b.title, time: `${hhmm(b.start_min)}-${hhmm(b.end_min)}`, task_id: b.task_id, fixed_id: b.fixed_id })),
		todo: t.tasks
			.filter((x) => x.status === 'todo')
			.slice(0, 80)
			.map((x) => ({ id: x.id, title: x.title, minutes: x.minutes, due: x.due_date, defer_until: x.defer_until, first_step: x.first_step, goal_id: x.goal_id, obstacles: obstacleCount(x.id) || undefined })),
		done_today: t.tasks.filter((x) => x.done_at && x.done_at.slice(0, 10) === today).map((x) => x.title),
		fixed_events: t.fixed_events.map((f) => ({ id: f.id, title: f.title, time: `${hhmm(f.start_min)}-${hhmm(f.end_min)}`, date: f.date ?? '매일' })),
		goals: active.map((g) => {
			const st = goalStat(g, t.milestones, t.tasks, today, s, active.length);
			return { id: g.id, title: g.title, due: g.due_date, progress_pct: st.pct, remaining_min: st.remaining, current_step: st.currentMilestone?.title ?? null, alert: st.alert || undefined };
		}),
		recent_obstacles: t.obstacles.slice(0, 15).map((o) => ({ reason: o.reason, note: o.note || undefined, at: o.created_at.slice(0, 10) }))
	});
}

export function aiChat(messages: ChatMsg[], today: string, nowMin: number) {
	return call<{ text: string; actions: AiAction[]; truncated?: boolean }>({ action: 'chat', messages, snapshot: snapshot(today, nowMin) });
}

const taskTitle = (id: string) => data.t.tasks.find((x) => x.id === id)?.title;
const fixedTitle = (id: string) => data.t.fixed_events.find((x) => x.id === id)?.title;
const okTime = (s: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(s);
const toMin = (s: string) => {
	const [h, m] = s.split(':').map(Number);
	return h * 60 + m;
};

/** 제안 카드에 보일 문장. 적용할 수 없는 제안이면 null */
export function describe(a: AiAction): string | null {
	switch (a.name) {
		case 'add_task':
			return a.input.title ? `할 일 추가: ${a.input.title} (${clampMin(a.input.minutes)}분)` : null;
		case 'defer_task':
			return taskTitle(a.input.task_id) ? `미루기: ${taskTitle(a.input.task_id)} → ${a.input.until}부터` : null;
		case 'complete_task':
			return taskTitle(a.input.task_id) ? `완료: ${taskTitle(a.input.task_id)}` : null;
		case 'add_fixed_event':
			return okTime(a.input.start) && okTime(a.input.end) && toMin(a.input.end) > toMin(a.input.start)
				? `고정 일정 추가: ${a.input.title} ${a.input.start}~${a.input.end}${a.input.date ? ` (${a.input.date})` : ' (매일)'}`
				: null;
		case 'remove_fixed_event':
			return fixedTitle(a.input.fixed_id) ? `고정 일정 삭제: ${fixedTitle(a.input.fixed_id)}` : null;
	}
	return null;
}

export async function applyAction(a: AiAction) {
	const day = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
	switch (a.name) {
		case 'add_task': {
			const goal = a.input.goal_id && data.t.goals.some((g) => g.id === a.input.goal_id) ? a.input.goal_id : null;
			await data.insert('tasks', { goal_id: goal, milestone_id: null, title: a.input.title.slice(0, 200), minutes: clampMin(a.input.minutes), due_date: day(a.input.due_date), priority: 2, status: 'todo', first_step: (a.input.first_step ?? '').slice(0, 200), defer_until: null, done_at: null });
			return;
		}
		case 'defer_task':
			return data.update('tasks', a.input.task_id, { defer_until: day(a.input.until) });
		case 'complete_task':
			return data.update('tasks', a.input.task_id, { status: 'done', done_at: new Date().toISOString() });
		case 'add_fixed_event':
			await data.insert('fixed_events', { title: a.input.title.slice(0, 120), start_min: toMin(a.input.start), end_min: toMin(a.input.end), date: day(a.input.date) });
			return;
		case 'remove_fixed_event':
			return data.remove('fixed_events', a.input.fixed_id);
	}
}

export async function aiProgram(request: string, minutes: number) {
	const res = await call<{ title: string; items: { name: string; minutes: number; detail: string }[] }>({ action: 'program', request, minutes });
	const items = (res.items ?? [])
		.filter((i) => i.name)
		.map((i) => ({ name: i.name.slice(0, 40), minutes: Math.min(120, Math.max(1, Math.round(Number(i.minutes) || 5))), detail: (i.detail ?? '').slice(0, 200) }));
	if (!items.length) throw new Error('AI가 프로그램을 만들지 못했어요. 다시 시도해 주세요.');
	return { title: (res.title || '추천 운동').slice(0, 40), items };
}
