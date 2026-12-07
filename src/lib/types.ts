export type Goal = { id: string; title: string; due_date: string | null; archived: boolean; created_at: string };
export type Milestone = { id: string; goal_id: string; title: string; due_date: string | null; position: number; created_at: string };
export type Task = {
	id: string;
	goal_id: string | null;
	milestone_id: string | null;
	title: string;
	minutes: number;
	due_date: string | null;
	priority: 1 | 2 | 3;
	status: 'todo' | 'done';
	first_step: string;
	defer_until: string | null;
	done_at: string | null;
	created_at: string;
};
/** date가 null이면 매일 */
export type FixedEvent = { id: string; title: string; start_min: number; end_min: number; date: string | null; created_at: string };
export type BlockKind = 'task' | 'fixed' | 'buffer';
export type PlanBlock = {
	id: string;
	date: string;
	kind: BlockKind;
	task_id: string | null;
	fixed_id: string | null;
	title: string;
	start_min: number;
	end_min: number;
	created_at: string;
};
export type Obstacle = { id: string; task_id: string | null; reason: string; note: string; created_at: string };
export type Start = {
	id: string;
	task_id: string | null;
	task: string;
	feel: string | null;
	first_step: string;
	before: number;
	after: number | null;
	minutes: number;
	started_at: string;
};
export type Settings = { day_start: number; day_end: number; focus_max: number; buffer_every: number; buffer_min: number; display_name: string };

export const DEFAULT_SETTINGS: Settings = { day_start: 420, day_end: 1320, focus_max: 240, buffer_every: 90, buffer_min: 15, display_name: '' };

export type { ProgramItem } from '../../supabase/functions/_shared/routine.ts';
import type { ProgramItem } from '../../supabase/functions/_shared/routine.ts';
export type Routine = {
	id: string;
	title: string;
	start_min: number;
	minutes: number;
	remind_before: number;
	program: ProgramItem[];
	mission_days: 3 | 7 | 30;
	mission_start: string;
	tz: string;
	fixed_id: string | null;
	active: boolean;
	created_at: string;
};
export type RoutineLog = { id: string; routine_id: string; date: string; status: 'started' | 'done' | 'missed'; started_at: string | null; done_at: string | null; created_at: string };
export type Mission = { id: string; routine_id: string; days: number; start_date: string; end_date: string; status: 'success' | 'failed'; created_at: string };
export type Guardian = { id: string; name: string; phone: string; active: boolean; created_at: string };
