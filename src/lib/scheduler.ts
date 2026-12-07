/**
 * 하루 자동 배치 / 재배치. 순수 함수만 둡니다 (테스트: scheduler.test.ts).
 *
 * 규칙
 * - 하루 창(day_start~day_end)에서 고정 일정과 이미 지난/진행 중인 블록을 뺀 빈 시간에 할 일을 채운다.
 * - 우선순위: 마감 지남/오늘 마감 → 마감 빠른 순 → 중요도 → 등록 순.
 * - 하루 집중 한도(focus_max)를 넘기지 않는다. 오늘 마감인 일은 한도를 넘어도 넣는다.
 * - 쉬지 않고 buffer_every분 이상 일하면 buffer_min분 버퍼를 넣는다.
 * - 할 일은 쪼개지 않는다. 들어갈 자리가 없으면 unplaced로 돌려준다.
 */
import type { FixedEvent, PlanBlock, Settings, Task, BlockKind } from './types.ts';

export type Draft = {
	kind: BlockKind;
	title: string;
	start_min: number;
	end_min: number;
	task_id: string | null;
	fixed_id: string | null;
};

export type ScheduleInput = {
	date: string;
	/** 이 시각 이전에는 새로 배치하지 않음 */
	now: number;
	tasks: Task[];
	fixed: FixedEvent[];
	settings: Settings;
	/** 이미 저장된 오늘 계획 (재배치할 때) */
	current?: Pick<PlanBlock, 'kind' | 'title' | 'start_min' | 'end_min' | 'task_id' | 'fixed_id'>[];
};

export type ScheduleResult = { blocks: Draft[]; unplaced: Task[] };

const STEP = 5;
const ceilStep = (m: number) => Math.ceil(m / STEP) * STEP;

export function fixedFor(date: string, fixed: FixedEvent[]) {
	return fixed.filter((f) => f.date === null || f.date === date);
}

export function sortTasks(tasks: Task[], date: string) {
	const rank = (t: Task) => (t.due_date && t.due_date <= date ? 0 : 1);
	return [...tasks].sort(
		(a, b) =>
			rank(a) - rank(b) ||
			(a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') ||
			a.priority - b.priority ||
			a.created_at.localeCompare(b.created_at)
	);
}

export function schedule(input: ScheduleInput): ScheduleResult {
	const { date, tasks, settings } = input;
	const now = ceilStep(Math.max(input.now, settings.day_start));
	const doneIds = new Set(tasks.filter((t) => t.status === 'done').map((t) => t.id));

	// 1) 지켜야 할 블록: 고정 일정 + 이미 시작한(지난) 블록 중 완료됐거나 아직 진행 중인 것
	const kept: Draft[] = [];
	for (const b of input.current ?? []) {
		if (b.kind === 'fixed') continue; // 고정 일정은 아래에서 원본으로 다시 넣음
		// 완료한 일은 일찍 끝냈어도 그 자리에 기록으로 남김
		if (b.kind === 'task' && b.task_id && doneIds.has(b.task_id)) {
			kept.push({ ...b });
			continue;
		}
		const started = b.start_min < now;
		if (!started) continue;
		if (b.kind === 'buffer') {
			if (b.end_min <= now) kept.push({ ...b });
			continue;
		}
		if (b.task_id && b.end_min > now) kept.push({ ...b });
	}
	const fixedBlocks: Draft[] = fixedFor(date, input.fixed).map((f) => ({
		kind: 'fixed',
		title: f.title,
		start_min: f.start_min,
		end_min: f.end_min,
		task_id: null,
		fixed_id: f.id
	}));
	const busy = [...kept, ...fixedBlocks].sort((a, b) => a.start_min - b.start_min);

	// 2) 빈 구간
	const free: [number, number][] = [];
	let cur = now;
	for (const b of busy) {
		if (b.end_min <= cur) continue;
		if (b.start_min > cur) free.push([cur, Math.min(b.start_min, settings.day_end)]);
		cur = Math.max(cur, b.end_min);
	}
	if (cur < settings.day_end) free.push([cur, settings.day_end]);

	// 3) 후보
	const keptIds = new Set(kept.map((b) => b.task_id));
	let pool = sortTasks(
		tasks.filter((t) => t.status === 'todo' && !keptIds.has(t.id) && !(t.defer_until && t.defer_until > date)),
		date
	);
	let used = kept.filter((b) => b.kind === 'task').reduce((s, b) => s + (b.end_min - b.start_min), 0);

	const placed: Draft[] = [];
	for (const [s, e] of free) {
		let t = s;
		let run = 0;
		for (;;) {
			const room = e - t;
			const idx = pool.findIndex((task) => {
				if (task.minutes > room) return false;
				const urgent = !!task.due_date && task.due_date <= date;
				return urgent || used + task.minutes <= settings.focus_max;
			});
			if (idx < 0) break;
			const task = pool[idx];
			pool = pool.filter((_, i) => i !== idx);
			placed.push({ kind: 'task', title: task.title, start_min: t, end_min: t + task.minutes, task_id: task.id, fixed_id: null });
			t += task.minutes;
			run += task.minutes;
			used += task.minutes;
			if (settings.buffer_min > 0 && run >= settings.buffer_every && e - t >= settings.buffer_min) {
				placed.push({ kind: 'buffer', title: '버퍼', start_min: t, end_min: t + settings.buffer_min, task_id: null, fixed_id: null });
				t += settings.buffer_min;
				run = 0;
			}
		}
	}

	const blocks = [...kept, ...fixedBlocks, ...placed].sort((a, b) => a.start_min - b.start_min || (a.kind === 'fixed' ? -1 : 1));
	return { blocks, unplaced: pool };
}

export type Move = {
	task_id: string;
	title: string;
	from: number | null;
	to: number | null;
	why: string;
};

/** 저장된 계획(old)과 새 제안(next)의 할 일 차이. 지금 이후 블록만 비교 */
export function diffPlans(old: Draft[], next: Draft[], now: number): Move[] {
	const o = new Map(old.filter((b) => b.kind === 'task' && b.task_id).map((b) => [b.task_id!, b]));
	const n = new Map(next.filter((b) => b.kind === 'task' && b.task_id).map((b) => [b.task_id!, b]));
	const moves: Move[] = [];
	for (const [id, b] of n) {
		const prev = o.get(id);
		if (!prev) moves.push({ task_id: id, title: b.title, from: null, to: b.start_min, why: '빈 시간에 새로 배치' });
		else if (prev.start_min !== b.start_min)
			moves.push({
				task_id: id,
				title: b.title,
				from: prev.start_min,
				to: b.start_min,
				why: prev.end_min <= now ? '끝내지 못해서 다시 배치' : b.start_min > prev.start_min ? '앞 일정이 밀려서' : '빈 시간이 생겨 앞당김'
			});
	}
	for (const [id, b] of o) {
		if (n.has(id) || b.end_min <= now) {
			if (!n.has(id) && b.end_min <= now) moves.push({ task_id: id, title: b.title, from: b.start_min, to: null, why: '끝내지 못했고 오늘은 자리가 없어 다음 날로' });
			continue;
		}
		moves.push({ task_id: id, title: b.title, from: b.start_min, to: null, why: '오늘 시간이 부족해 다음 날로' });
	}
	return moves.sort((a, b) => (a.from ?? a.to ?? 0) - (b.from ?? b.to ?? 0));
}
