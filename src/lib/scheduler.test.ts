import { describe, expect, it } from 'vitest';
import { schedule, diffPlans } from './scheduler.ts';
import { DEFAULT_SETTINGS, type FixedEvent, type Task } from './types.ts';

const D = '2026-12-07';
let n = 0;
const task = (p: Partial<Task>): Task => ({
	id: 't' + ++n,
	goal_id: null,
	milestone_id: null,
	title: 'task' + n,
	minutes: 30,
	due_date: null,
	priority: 2,
	status: 'todo',
	first_step: '',
	defer_until: null,
	done_at: null,
	created_at: `2026-12-01T00:00:${String(n).padStart(2, '0')}Z`,
	...p
});
const fixed = (title: string, s: number, e: number, date: string | null = null): FixedEvent => ({ id: 'f' + title, title, start_min: s, end_min: e, date, created_at: '' });
const S = { ...DEFAULT_SETTINGS, day_start: 540, day_end: 1080, focus_max: 600, buffer_every: 90, buffer_min: 15 };
const tasksOf = (r: ReturnType<typeof schedule>) => r.blocks.filter((b) => b.kind === 'task').map((b) => [b.title, b.start_min, b.end_min]);

describe('schedule', () => {
	it('고정 일정을 피해 빈 시간에 순서대로 채운다', () => {
		const a = task({ title: 'A', minutes: 60 });
		const b = task({ title: 'B', minutes: 60 });
		const r = schedule({ date: D, now: 0, tasks: [a, b], fixed: [fixed('회의', 600, 660)], settings: S });
		expect(tasksOf(r)).toEqual([
			['A', 540, 600],
			['B', 660, 720]
		]);
		expect(r.unplaced).toEqual([]);
	});

	it('마감이 빠른 일, 마감 지난 일을 먼저 둔다', () => {
		const later = task({ title: 'later', due_date: '2026-12-20' });
		const soon = task({ title: 'soon', due_date: '2026-12-09' });
		const overdue = task({ title: 'overdue', due_date: '2026-12-05' });
		const none = task({ title: 'none' });
		const r = schedule({ date: D, now: 0, tasks: [none, later, soon, overdue], fixed: [], settings: S });
		expect(tasksOf(r).map((x) => x[0])).toEqual(['overdue', 'soon', 'later', 'none']);
	});

	it('90분 연속이면 버퍼를 넣는다', () => {
		const ts = [task({ minutes: 45 }), task({ minutes: 45 }), task({ minutes: 30 })];
		const r = schedule({ date: D, now: 0, tasks: ts, fixed: [], settings: S });
		expect(r.blocks.map((b) => [b.kind, b.start_min])).toEqual([
			['task', 540],
			['task', 585],
			['buffer', 630],
			['task', 645]
		]);
	});

	it('하루 집중 한도를 넘기지 않지만 오늘 마감인 일은 넣는다', () => {
		const s = { ...S, focus_max: 60 };
		const a = task({ title: 'a', minutes: 60 });
		const b = task({ title: 'b', minutes: 30 });
		const due = task({ title: 'due', minutes: 30, due_date: D });
		const r = schedule({ date: D, now: 0, tasks: [a, b, due], fixed: [], settings: s });
		expect(tasksOf(r).map((x) => x[0])).toEqual(['due', 'b']);
		expect(r.unplaced.map((t) => t.title)).toEqual(['a']);
	});

	it('미룬 일, 완료한 일은 배치하지 않는다', () => {
		const d = task({ title: 'deferred', defer_until: '2026-12-08' });
		const done = task({ title: 'done', status: 'done' });
		const r = schedule({ date: D, now: 0, tasks: [d, done], fixed: [], settings: S });
		expect(tasksOf(r)).toEqual([]);
	});

	it('들어갈 자리가 없는 긴 일은 unplaced', () => {
		const big = task({ title: 'big', minutes: 480 });
		const r = schedule({ date: D, now: 0, tasks: [big], fixed: [fixed('점심', 720, 780)], settings: S });
		expect(r.unplaced.map((t) => t.title)).toEqual(['big']);
	});
});

describe('재배치', () => {
	it('회의가 늘어나면 뒤 일정을 밀고, 진행 중인 블록은 지킨다', () => {
		const a = task({ title: '자료 정리', minutes: 45 });
		const b = task({ title: '초안', minutes: 60 });
		const meeting = fixed('회의', 600, 660);
		const first = schedule({ date: D, now: 540, tasks: [a, b], fixed: [meeting], settings: S });
		expect(tasksOf(first)).toEqual([
			['자료 정리', 540, 585],
			['초안', 660, 720]
		]);
		// 회의가 30분 늘어남, 지금 10:40
		const longer = { ...meeting, end_min: 690 };
		const next = schedule({ date: D, now: 640, tasks: [a, b], fixed: [longer], settings: S, current: first.blocks });
		// 자료 정리는 완료 표시가 없어 다시 배치된다
		expect(tasksOf(next)).toEqual([
			['자료 정리', 690, 735],
			['초안', 735, 795]
		]);
		const moves = diffPlans(first.blocks, next.blocks, 640);
		expect(moves.map((m) => [m.title, m.from, m.to, m.why])).toEqual([
			['자료 정리', 540, 690, '끝내지 못해서 다시 배치'],
			['초안', 660, 735, '앞 일정이 밀려서']
		]);
	});

	it('완료한 지난 블록은 남기고, 못 끝낸 지난 블록은 다시 배치한다', () => {
		const a = task({ title: 'A', minutes: 30 });
		const b = task({ title: 'B', minutes: 30 });
		const first = schedule({ date: D, now: 540, tasks: [a, b], fixed: [], settings: S });
		const aDone = { ...a, status: 'done' as const };
		const next = schedule({ date: D, now: 610, tasks: [aDone, b], fixed: [], settings: S, current: first.blocks });
		expect(tasksOf(next)).toEqual([
			['A', 540, 570],
			['B', 610, 640]
		]);
		expect(diffPlans(first.blocks, next.blocks, 610)[0]).toMatchObject({ title: 'B', from: 570, to: 610, why: '끝내지 못해서 다시 배치' });
	});

	it('입력이 같으면 변경 없음', () => {
		const ts = [task({ minutes: 30 }), task({ minutes: 60 })];
		const first = schedule({ date: D, now: 540, tasks: ts, fixed: [fixed('점심', 720, 780)], settings: S });
		const again = schedule({ date: D, now: 550, tasks: ts, fixed: [fixed('점심', 720, 780)], settings: S, current: first.blocks });
		expect(diffPlans(first.blocks, again.blocks, 550)).toEqual([]);
	});
});
