import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { dayKey } from './date';
import type { Feel } from './feels';

export type Start = {
	id: string;
	task: string;
	feel: Feel | null;
	first_step: string;
	before: number;
	after: number | null;
	minutes: number;
	started_at: string;
};

const LOCAL_KEY = 'slipstream:starts';
const PREFS_KEY = 'slipstream:prefs';

function readLocal<T>(key: string, fallback: T): T {
	try {
		const raw = localStorage.getItem(key);
		return raw ? (JSON.parse(raw) as T) : fallback;
	} catch {
		return fallback;
	}
}
function writeLocal(key: string, v: unknown) {
	try {
		localStorage.setItem(key, JSON.stringify(v));
	} catch {
		/* 저장 불가(사파리 개인정보 모드 등): 메모리로만 동작 */
	}
}

/**
 * 출발 기록 저장소.
 * 로그인 전: 이 기기 localStorage. 로그인 후: Supabase `starts` 테이블.
 * 처음 로그인하면 기기에 있던 기록을 계정으로 옮깁니다.
 */
class Starts {
	list = $state<Start[]>([]);
	user = $state<User | null>(null);
	ready = $state(false);
	error = $state('');
	prefs = $state<{ feel: Feel | null; minutes: number }>({ feel: null, minutes: 5 });

	get remote() {
		return !!(supabase && this.user);
	}

	async init() {
		this.prefs = readLocal(PREFS_KEY, this.prefs);
		this.list = readLocal<Start[]>(LOCAL_KEY, []);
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

	savePrefs() {
		writeLocal(PREFS_KEY, this.prefs);
	}

	private async setUser(u: User | null) {
		this.user = u;
		if (!u) {
			this.list = readLocal<Start[]>(LOCAL_KEY, []);
			return;
		}
		await this.migrateLocal();
		await this.fetch();
	}

	private async migrateLocal() {
		const local = readLocal<Start[]>(LOCAL_KEY, []);
		if (!supabase || !local.length) return;
		const rows = local.map(({ id: _id, ...r }) => r);
		const { error } = await supabase.from('starts').insert(rows);
		if (error) this.error = '기기 기록을 계정으로 옮기지 못했어요: ' + error.message;
		else writeLocal(LOCAL_KEY, []);
	}

	async fetch() {
		if (!supabase) return;
		const since = new Date();
		since.setDate(since.getDate() - 90);
		const { data, error } = await supabase
			.from('starts')
			.select('id,task,feel,first_step,before,after,minutes,started_at')
			.gte('started_at', since.toISOString())
			.order('started_at', { ascending: false })
			.limit(500);
		if (error) this.error = '기록을 불러오지 못했어요: ' + error.message;
		else {
			this.error = '';
			this.list = data as Start[];
		}
	}

	private persistLocal() {
		if (!this.remote) writeLocal(LOCAL_KEY, this.list);
	}

	async add(s: Omit<Start, 'id' | 'started_at' | 'after'>): Promise<string> {
		const row: Start = { ...s, id: crypto.randomUUID(), after: null, started_at: new Date().toISOString() };
		this.list = [row, ...this.list];
		this.persistLocal();
		if (this.remote && supabase) {
			const { error } = await supabase.from('starts').insert(row);
			if (error) this.error = '저장하지 못했어요: ' + error.message;
		}
		return row.id;
	}

	async patch(id: string, p: Partial<Pick<Start, 'after' | 'minutes'>>) {
		this.list = this.list.map((s) => (s.id === id ? { ...s, ...p } : s));
		this.persistLocal();
		if (this.remote && supabase) {
			const { error } = await supabase.from('starts').update(p).eq('id', id);
			if (error) this.error = '수정하지 못했어요: ' + error.message;
		}
	}

	async remove(id: string) {
		this.list = this.list.filter((s) => s.id !== id);
		this.persistLocal();
		if (this.remote && supabase) {
			const { error } = await supabase.from('starts').delete().eq('id', id);
			if (error) this.error = '삭제하지 못했어요: ' + error.message;
		}
	}

	/* ---- 파생 값 ---- */
	byDay = $derived.by(() => {
		const m: Record<string, number> = {};
		for (const s of this.list) {
			const k = dayKey(new Date(s.started_at));
			m[k] = (m[k] ?? 0) + 1;
		}
		return m;
	});

	today = $derived(this.byDay[dayKey(new Date())] ?? 0);

	streak = $derived.by(() => {
		const d = new Date();
		if (!this.byDay[dayKey(d)]) d.setDate(d.getDate() - 1);
		let n = 0;
		while (this.byDay[dayKey(d)]) {
			n++;
			d.setDate(d.getDate() - 1);
		}
		return n;
	});

	drop = $derived.by(() => {
		const done = this.list.filter((s) => s.after != null);
		if (!done.length) return null;
		const avg = done.reduce((a, s) => a + (s.before - (s.after ?? 0)), 0) / done.length;
		return { avg, n: done.length };
	});

	feelCounts = $derived.by(() => {
		const c: Record<string, number> = {};
		for (const s of this.list) if (s.feel) c[s.feel] = (c[s.feel] ?? 0) + 1;
		return Object.entries(c).sort((a, b) => b[1] - a[1]);
	});
}

export const starts = new Starts();
