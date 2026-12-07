import { describe, expect, it } from 'vitest';
import { advanceMission, dayEvents, missionState } from '../../supabase/functions/_shared/routine.ts';

const r = (days: number, start: string) => ({ mission_days: days, mission_start: start });
const done = (date: string) => ({ date, status: 'done' as const });

describe('missionState', () => {
	it('진행 중: 오늘 아직 안 했으면 active', () => {
		expect(missionState(r(3, '2026-12-07'), [], '2026-12-07')).toMatchObject({ state: 'active', done: 0 });
	});
	it('3일 연속 완료면 성공', () => {
		const m = missionState(r(3, '2026-12-05'), [done('2026-12-05'), done('2026-12-06'), done('2026-12-07')], '2026-12-07');
		expect(m).toMatchObject({ state: 'success', done: 3, decidedOn: '2026-12-07' });
	});
	it('지난 날 기록이 없으면 실패', () => {
		const m = missionState(r(3, '2026-12-05'), [done('2026-12-05')], '2026-12-07');
		expect(m).toMatchObject({ state: 'failed', done: 1, decidedOn: '2026-12-06' });
	});
	it('오늘 missed 기록이면 실패', () => {
		const m = missionState(r(7, '2026-12-07'), [{ date: '2026-12-07', status: 'missed' }], '2026-12-07');
		expect(m.state).toBe('failed');
	});
});

describe('advanceMission', () => {
	it('성공하면 다음 단계, 다음 날부터', () => {
		const a = advanceMission(r(3, '2026-12-05'), [done('2026-12-05'), done('2026-12-06'), done('2026-12-07')], '2026-12-07');
		expect(a?.patch).toEqual({ mission_days: 7, mission_start: '2026-12-08' });
		expect(a?.mission.status).toBe('success');
	});
	it('실패하면 같은 단계를 다음 날부터 다시', () => {
		const a = advanceMission(r(7, '2026-12-05'), [done('2026-12-05')], '2026-12-07');
		expect(a?.patch).toEqual({ mission_days: 7, mission_start: '2026-12-07' });
	});
	it('1달 성공 후에도 1달 유지', () => {
		const logs = Array.from({ length: 30 }, (_, i) => done(`2026-11-${String(i + 1).padStart(2, '0')}`));
		expect(advanceMission(r(30, '2026-11-01'), logs, '2026-11-30')?.patch.mission_days).toBe(30);
	});
	it('진행 중이면 null', () => {
		expect(advanceMission(r(3, '2026-12-07'), [done('2026-12-07')], '2026-12-07')).toBeNull();
	});
});

describe('dayEvents', () => {
	it('10분 전, 시작, 끝, 확인', () => {
		expect(dayEvents({ start_min: 1140, minutes: 30, remind_before: 10 })).toEqual([
			{ kind: 'before', at: 1130 },
			{ kind: 'start', at: 1140 },
			{ kind: 'end', at: 1170 },
			{ kind: 'miss_check', at: 1230 }
		]);
	});
});
