/** 목표 진행률, 지연 조기 경보, 목표 쪼개기 템플릿 (순수 함수) */
import { addDays, daysBetween, fmtShort } from './date.ts';
import type { Goal, Milestone, Settings, Task } from './types.ts';

export type GoalStat = {
	total: number;
	done: number;
	pct: number;
	remaining: number;
	alert: string;
	currentMilestone: Milestone | null;
};

export function milestoneDone(m: Milestone, tasks: Task[]) {
	const ts = tasks.filter((t) => t.milestone_id === m.id);
	return ts.length > 0 && ts.every((t) => t.status === 'done');
}

export function goalStat(goal: Goal, milestones: Milestone[], tasks: Task[], today: string, settings: Settings, activeGoals: number): GoalStat {
	const ts = tasks.filter((t) => t.goal_id === goal.id);
	const total = ts.reduce((s, t) => s + t.minutes, 0);
	const done = ts.filter((t) => t.status === 'done').reduce((s, t) => s + t.minutes, 0);
	const remaining = total - done;
	const ms = milestones.filter((m) => m.goal_id === goal.id).sort((a, b) => a.position - b.position);
	const currentMilestone = ms.find((m) => !milestoneDone(m, tasks)) ?? null;

	let alert = '';
	const late = ms.find((m) => m.due_date && m.due_date < today && !milestoneDone(m, tasks));
	if (late) {
		alert = `'${late.title}'이(가) ${daysBetween(late.due_date!, today)}일 늦어지고 있어요.`;
	}
	if (goal.due_date && remaining > 0) {
		const daysLeft = daysBetween(today, goal.due_date) + 1;
		if (daysLeft <= 0) alert = `마감(${fmtShort(goal.due_date)})이 지났어요. 남은 일 ${Math.round(remaining / 60)}시간을 다시 계획해 보세요.`;
		else {
			const need = Math.ceil(remaining / daysLeft);
			const share = Math.floor(settings.focus_max / Math.max(1, activeGoals));
			if (need > share)
				alert = `${alert ? alert + ' ' : ''}마감까지 하루 평균 ${need}분이 필요한데, 지금 나눠 쓸 수 있는 시간은 ${share}분이에요. 집중 한도를 늘리거나 일을 줄여야 해요.`;
		}
	}
	return { total, done, pct: total ? Math.round((done / total) * 100) : 0, remaining, alert, currentMilestone };
}

/**
 * 목표 쪼개기 (템플릿). 마감까지 기간을 준비 / 본 작업 / 마무리로 나눠 마일스톤과 첫 할 일을 제안.
 * 로그인 전이거나 AI 호출이 실패하면 이 템플릿을 씁니다 (AI 쪼개기: ai.ts aiBreakdown).
 */
export function breakdown(title: string, today: string, due: string | null) {
	const span = due ? Math.max(3, daysBetween(today, due)) : 28;
	const at = (r: number) => addDays(today, Math.max(1, Math.round(span * r)));
	const end = due ?? addDays(today, span);
	return [
		{ title: '준비', due_date: at(0.2), tasks: [{ title: `${title}: 해야 할 일 목록 만들기`, minutes: 30, first_step: '메모장 열고 떠오르는 것 3개 적기' }, { title: '필요한 자료·도구 모으기', minutes: 45, first_step: '자료 폴더 하나 만들기' }] },
		{ title: '본 작업', due_date: at(0.75), tasks: [{ title: '첫 결과물 초안', minutes: 60, first_step: '제목과 목차만 대충 쓰기' }] },
		{ title: '마무리', due_date: end, tasks: [{ title: '검토하고 다듬기', minutes: 45, first_step: '처음부터 한 번 훑어 읽기' }] }
	];
}
