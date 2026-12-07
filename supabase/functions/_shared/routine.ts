/**
 * 운동 루틴 공용 로직 (앱과 Edge Function "notify"가 함께 씀). 순수 함수만, 의존성 없음.
 * 테스트: src/lib/routine.test.ts
 */

export type ProgramItem = { name: string; minutes: number; detail: string };
export type RoutineLike = { title: string; start_min: number; minutes: number; mission_days: number; mission_start: string; program: ProgramItem[] };
export type LogLike = { date: string; status: 'started' | 'done' | 'missed' };

export const STAGES = [3, 7, 30] as const;
export const stageName = (d: number) => (d === 3 ? '3일 미션' : d === 7 ? '1주 미션' : '1달 미션');
export const nextStage = (d: number) => (d === 3 ? 7 : 30);

const pad = (n: number) => String(n).padStart(2, '0');
export const hm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
export function addDay(day: string, n: number) {
	const d = new Date(day + 'T00:00:00Z');
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

/* ---------- 미션 ---------- */
export type MissionState = {
	target: number;
	done: number;
	/** active: 진행 중 / success: 목표 달성 / failed: 하루 놓침 */
	state: 'active' | 'success' | 'failed';
	/** 성공/실패가 정해진 날 */
	decidedOn: string | null;
};

/**
 * mission_start 부터 매일 해야 함. 지난 날에 완료 기록이 없으면 놓친 것으로 본다.
 * 오늘은 아직 끝나지 않았으므로 missed 기록이 있을 때만 실패.
 */
export function missionState(r: Pick<RoutineLike, 'mission_days' | 'mission_start'>, logs: LogLike[], today: string): MissionState {
	const by = new Map(logs.map((l) => [l.date, l.status]));
	let done = 0;
	for (let d = r.mission_start; d <= today; d = addDay(d, 1)) {
		const s = by.get(d);
		if (s === 'done') {
			done++;
			if (done >= r.mission_days) return { target: r.mission_days, done, state: 'success', decidedOn: d };
			continue;
		}
		if (s === 'missed' || d < today) return { target: r.mission_days, done, state: 'failed', decidedOn: d };
	}
	return { target: r.mission_days, done, state: 'active', decidedOn: null };
}

/** 성공/실패가 정해졌으면 기록할 미션과 루틴 변경(다음 미션)을 돌려준다 */
export function advanceMission(r: Pick<RoutineLike, 'mission_days' | 'mission_start'>, logs: LogLike[], today: string) {
	const m = missionState(r, logs, today);
	if (m.state === 'active' || !m.decidedOn) return null;
	const success = m.state === 'success';
	return {
		mission: { days: r.mission_days, start_date: r.mission_start, end_date: m.decidedOn, status: m.state as 'success' | 'failed' },
		patch: { mission_days: success ? nextStage(r.mission_days) : r.mission_days, mission_start: addDay(m.decidedOn, 1) },
		state: m
	};
}

/* ---------- 하루 알림 시각 ---------- */
export type EventKind = 'before' | 'start' | 'end' | 'miss_check';
/** 완료가 없으면 끝나고 이만큼 뒤에 '못 함'으로 처리 */
export const MISS_GRACE = 60;
export function dayEvents(r: Pick<RoutineLike, 'start_min' | 'minutes'> & { remind_before: number }): { kind: EventKind; at: number }[] {
	const end = r.start_min + r.minutes;
	const ev: { kind: EventKind; at: number }[] = [];
	if (r.remind_before > 0) ev.push({ kind: 'before', at: Math.max(0, r.start_min - r.remind_before) });
	ev.push({ kind: 'start', at: r.start_min }, { kind: 'end', at: Math.min(1439, end) }, { kind: 'miss_check', at: Math.min(1439, end + MISS_GRACE) });
	return ev;
}

/* ---------- 메시지 ---------- */
const pick = <T>(xs: T[], seed: number) => xs[Math.abs(seed) % xs.length];

export const programLine = (p: ProgramItem[]) => p.map((i) => `${i.name} ${i.minutes}분`).join(' → ');

export const msg = {
	before: (r: RoutineLike, inMin: number) => ({
		title: `${inMin}분 뒤 ${r.title}`,
		body: `${hm(r.start_min)}부터 ${r.minutes}분. ${programLine(r.program) || '가볍게 몸 풀 준비를 해 두세요.'}`
	}),
	start: (r: RoutineLike) => ({ title: `${r.title} 시작할 시간!`, body: `지금부터 ${r.minutes}분. 앱에서 '시작'을 누르고 첫 동작만 해 봐요.` }),
	end: (r: RoutineLike) => ({ title: `${r.minutes}분 끝!`, body: `다 했으면 '완료'를 눌러 기록해 주세요.` }),
	praise: (r: RoutineLike, m: MissionState, seed = 0) =>
		pick(
			[
				`수고했어요! 오늘 ${r.title} 완료.`,
				`해냈어요! 오늘도 몸이 고마워할 거예요.`,
				`멋져요, 약속을 지켰어요. 푹 쉬어요.`
			],
			seed
		) + (m.state === 'active' ? ` ${stageName(m.target)} ${m.done}/${m.target}일째.` : ''),
	effort: (r: RoutineLike, seed = 0) =>
		pick(
			[
				`오늘 ${r.title}은 놓쳤어요. 내일은 꼭 해 봐요. 5분만 시작해도 충분해요!`,
				`오늘은 쉬어 갔네요. 조금만 더 힘내서 내일 다시 도전해요!`,
				`괜찮아요, 다시 하면 돼요. 내일은 시작 버튼부터 눌러 봐요!`
			],
			seed
		),
	next: (r: RoutineLike) => `다음 운동: 내일 ${hm(r.start_min)}`,
	missionSuccess: (days: number) => `${stageName(days)} 성공! 정말 대단해요. 다음은 ${stageName(nextStage(days))}에 도전해요.`,
	missionFailed: (days: number, done: number) =>
		`${stageName(days)}은 ${done}일에서 멈췄어요. 포기하지 말고 내일부터 다시 ${stageName(days)}에 도전해요. 조금만 더 노력하면 돼요!`
};

/** 보호자 문자 (짧게) */
export const sms = {
	started: (name: string, r: RoutineLike) => `[Slipstream] ${name}님이 ${r.title}(${r.minutes}분)을 시작했어요.`,
	done: (name: string, r: RoutineLike, m: MissionState) =>
		`[Slipstream] ${name}님이 오늘 ${r.title}을 완료했어요.${m.state === 'active' ? ` ${stageName(m.target)} ${m.done}/${m.target}일` : ''} 칭찬해 주세요!`,
	missed: (name: string, r: RoutineLike) => `[Slipstream] ${name}님이 오늘 ${r.title}을 하지 못했어요. 응원 한마디 부탁드려요.`,
	missionSuccess: (name: string, days: number) => `[Slipstream] ${name}님이 ${stageName(days)}에 성공했어요! 축하해 주세요.`,
	missionFailed: (name: string, days: number) => `[Slipstream] ${name}님의 ${stageName(days)}이 중단됐어요. 다시 도전하도록 응원해 주세요.`
};

/* ---------- 추천 프로그램 (30분) ---------- */
export const PRESETS: { key: string; title: string; for: string; items: ProgramItem[] }[] = [
	{
		key: 'walk',
		title: '빠르게 걷기',
		for: '처음 시작할 때 추천',
		items: [
			{ name: '준비 스트레칭', minutes: 5, detail: '목·어깨·발목 돌리기' },
			{ name: '빠르게 걷기', minutes: 20, detail: '약간 숨이 찰 정도, 대화는 가능한 속도' },
			{ name: '정리 스트레칭', minutes: 5, detail: '종아리·허벅지 늘이기' }
		]
	},
	{
		key: 'body',
		title: '맨몸 근력',
		for: '집에서, 근력을 키우고 싶을 때',
		items: [
			{ name: '워밍업', minutes: 5, detail: '제자리 걷기, 팔 돌리기' },
			{ name: '서킷 3세트', minutes: 20, detail: '스쿼트 15 · 무릎 푸시업 10 · 플랭크 30초 · 런지 10, 세트 사이 1분 휴식' },
			{ name: '스트레칭', minutes: 5, detail: '전신 천천히 늘이기' }
		]
	},
	{
		key: 'gentle',
		title: '관절 편한 실내 운동',
		for: '무릎·허리가 부담될 때',
		items: [
			{ name: '앉아서 몸풀기', minutes: 5, detail: '의자에 앉아 목·어깨·손목 돌리기' },
			{ name: '의자 운동', minutes: 15, detail: '의자 스쿼트 10 · 앉아 다리 들기 10 · 벽 푸시업 10, 3세트' },
			{ name: '제자리 걷기', minutes: 5, detail: '팔을 크게 흔들며' },
			{ name: '호흡 스트레칭', minutes: 5, detail: '깊게 숨 쉬며 천천히 늘이기' }
		]
	}
];
