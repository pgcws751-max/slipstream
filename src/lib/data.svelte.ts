import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase.ts';
import { addDays, dayKey } from './date.ts';
import type { Draft } from './scheduler.ts';
import { DEFAULT_SETTINGS, type FixedEvent, type Goal, type Guardian, type Milestone, type Mission, type Obstacle, type PlanBlock, type Routine, type RoutineLog, type Settings, type Start, type Task } from './types.ts';

export type Tables = {
	goals: Goal[];
	milestones: Milestone[];
	tasks: Task[];
	fixed_events: FixedEvent[];
	plan_blocks: PlanBlock[];
	obstacles: Obstacle[];
	starts: Start[];
	routines: Routine[];
	routine_logs: RoutineLog[];
	missions: Mission[];
	guardians: Guardian[];
};
export type TableName = keyof Tables;
type Row<T extends TableName> = Tables[T][number];

/** 외래 키 순서 (로그인 시 기기 데이터를 옮길 때) */
const ORDER: TableName[] = ['goals', 'milestones', 'tasks', 'fixed_events', 'plan_blocks', 'obstacles', 'starts', 'routines', 'routine_logs', 'missions', 'guardians'];
const LOCAL_KEY = 'slipstream:data:v2';
const SETTINGS_KEY = 'slipstream:settings';

const empty = (): Tables => ({ goals: [], milestones: [], tasks: [], fixed_events: [], plan_blocks: [], obstacles: [], starts: [], routines: [], routine_logs: [], missions: [], guardians: [] });

function readLocal<T>(key: string, fallback: T): T {
	try {
		const raw = localStorage.getItem(key);
		return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
	} catch {
		return fallback;
	}
}
function writeLocal(key: string, v: unknown) {
	try {
		localStorage.setItem(key, JSON.stringify(v));
	} catch {
		/* 저장 불가: 메모리로만 동작 */
	}
}

/**
 * 앱 데이터 저장소.
 * 로그인 전: 이 기기 localStorage. 로그인 후: Supabase (RLS로 본인 행만).
 * 처음 로그인하면 기기 데이터를 계정으로 옮깁니다.
 */
class Data {
	t = $state<Tables>(empty());
	settings = $state<Settings>({ ...DEFAULT_SETTINGS });
	user = $state<User | null>(null);
	ready = $state(false);
	error = $state('');
	/** 로그인 후 서버 데이터를 다 받아왔는지 */
	synced = $state(false);

	get remote() {
		return !!(supabase && this.user);
	}

	async init() {
		this.loadLocal();
		if (supabase) {
			const { data } = await supabase.auth.getSession();
			await this.setUser(data.session?.user ?? null);
			supabase.auth.onAuthStateChange((_e, session) => {
				const u = session?.user ?? null;
				if (u?.id !== this.user?.id) void this.setUser(u);
			});
		}
		this.ready = true;
	}

	private loadLocal() {
		this.t = readLocal(LOCAL_KEY, empty());
		this.settings = readLocal(SETTINGS_KEY, { ...DEFAULT_SETTINGS });
	}

	private persist() {
		if (!this.remote) writeLocal(LOCAL_KEY, $state.snapshot(this.t));
	}

	private async setUser(u: User | null) {
		this.user = u;
		this.synced = false;
		if (!u) return this.loadLocal();
		await this.migrateLocal();
		await this.fetchAll();
	}

	private async migrateLocal() {
		const local = readLocal(LOCAL_KEY, empty());
		if (!supabase || ORDER.every((k) => !local[k].length)) return;
		for (const k of ORDER) {
			if (!local[k].length) continue;
			const { error } = await supabase.from(k).upsert(local[k] as never[]);
			if (error) {
				this.error = '기기 데이터를 계정으로 옮기지 못했어요: ' + error.message;
				return;
			}
		}
		await supabase.from('settings').upsert(readLocal(SETTINGS_KEY, { ...DEFAULT_SETTINGS }));
		writeLocal(LOCAL_KEY, empty());
	}

	async fetchAll() {
		if (!supabase) return;
		const since = addDays(dayKey(new Date()), -14);
		const q = {
			goals: supabase.from('goals').select('*').order('created_at'),
			milestones: supabase.from('milestones').select('*').order('position'),
			tasks: supabase.from('tasks').select('*').order('created_at'),
			fixed_events: supabase.from('fixed_events').select('*').order('start_min'),
			plan_blocks: supabase.from('plan_blocks').select('*').gte('date', since).order('start_min'),
			obstacles: supabase.from('obstacles').select('*').order('created_at', { ascending: false }).limit(300),
			starts: supabase.from('starts').select('*').order('started_at', { ascending: false }).limit(300),
			routines: supabase.from('routines').select('*').order('created_at'),
			routine_logs: supabase.from('routine_logs').select('*').gte('date', addDays(dayKey(new Date()), -60)).order('date'),
			missions: supabase.from('missions').select('*').order('created_at', { ascending: false }).limit(100),
			guardians: supabase.from('guardians').select('*').order('created_at')
		};
		const next = empty();
		const res = await Promise.all(ORDER.map((k) => q[k]));
		for (const [i, k] of ORDER.entries()) {
			const { data, error } = res[i];
			if (error) {
				this.error = '불러오지 못했어요: ' + error.message;
				return;
			}
			(next[k] as unknown[]) = data ?? [];
		}
		const s = await supabase.from('settings').select('day_start,day_end,focus_max,buffer_every,buffer_min,display_name').maybeSingle();
		if (s.data) this.settings = { ...DEFAULT_SETTINGS, ...(s.data as Settings) };
		this.t = next;
		this.error = '';
		this.synced = true;
	}

	private async remoteDo(label: string, p: PromiseLike<{ error: { message: string } | null }>) {
		const { error } = await p;
		if (error) this.error = `${label}하지 못했어요: ${error.message}`;
	}

	/* ---- 일반 CRUD ---- */
	async insert<T extends TableName>(table: T, partial: Omit<Row<T>, 'id' | 'created_at'> & Partial<Pick<Row<T>, 'id'>>): Promise<Row<T>> {
		const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...partial } as unknown as Row<T>;
		(this.t[table] as Row<T>[]) = [...(this.t[table] as Row<T>[]), row];
		this.persist();
		if (this.remote) await this.remoteDo('저장', supabase!.from(table).insert(row as never));
		return row;
	}

	async update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>) {
		(this.t[table] as Row<T>[]) = (this.t[table] as Row<T>[]).map((r) => (r.id === id ? { ...r, ...patch } : r));
		this.persist();
		if (this.remote) await this.remoteDo('수정', supabase!.from(table).update(patch as never).eq('id', id));
	}

	async remove<T extends TableName>(table: T, id: string) {
		(this.t[table] as Row<T>[]) = (this.t[table] as Row<T>[]).filter((r) => r.id !== id);
		// 로컬에서도 외래 키 동작 흉내 (원격은 DB가 처리)
		if (table === 'goals') {
			this.t.milestones = this.t.milestones.filter((m) => m.goal_id !== id);
			const gone = new Set(this.t.tasks.filter((x) => x.goal_id === id).map((x) => x.id));
			this.t.tasks = this.t.tasks.filter((x) => x.goal_id !== id);
			this.t.plan_blocks = this.t.plan_blocks.filter((b) => !b.task_id || !gone.has(b.task_id));
		}
		if (table === 'milestones') this.t.tasks = this.t.tasks.map((x) => (x.milestone_id === id ? { ...x, milestone_id: null } : x));
		if (table === 'tasks') this.t.plan_blocks = this.t.plan_blocks.filter((b) => b.task_id !== id);
		if (table === 'fixed_events') this.t.plan_blocks = this.t.plan_blocks.filter((b) => b.fixed_id !== id);
		this.persist();
		if (this.remote) await this.remoteDo('삭제', supabase!.from(table).delete().eq('id', id));
	}

	/** 그날 계획을 통째로 교체 */
	async replaceDay(date: string, drafts: Draft[]) {
		const now = new Date().toISOString();
		const rows: PlanBlock[] = drafts.map((d) => ({ ...d, id: crypto.randomUUID(), date, created_at: now }));
		this.t.plan_blocks = [...this.t.plan_blocks.filter((b) => b.date !== date), ...rows];
		this.persist();
		if (this.remote && supabase) {
			await this.remoteDo('계획을 저장', supabase.from('plan_blocks').delete().eq('date', date));
			if (rows.length) await this.remoteDo('계획을 저장', supabase.from('plan_blocks').insert(rows));
		}
	}

	async saveSettings(s: Settings) {
		this.settings = { ...s };
		if (this.remote && supabase) await this.remoteDo('설정을 저장', supabase.from('settings').upsert({ ...s, updated_at: new Date().toISOString() }));
		else writeLocal(SETTINGS_KEY, s);
	}

	async signOut() {
		await supabase?.auth.signOut();
	}
}

export const data = new Data();
