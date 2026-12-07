/** 운동 루틴: 만들기/기록/푸시 구독. 판정·메시지 로직은 supabase/functions/_shared/routine.ts (서버와 공용) */
import { supabase } from './supabase.ts';
import { data } from './data.svelte.ts';
import { addDays, dayKey, nowMin } from './date.ts';
import { PRESETS, type ProgramItem } from '../../supabase/functions/_shared/routine.ts';
import type { Routine } from './types.ts';

export * from '../../supabase/functions/_shared/routine.ts';

/** notify 함수가 만든 웹 푸시 공개키 (공개값) */
export const VAPID_PUBLIC = 'BNhBEoOIBur3PEL_1B_hUGX6QfvHPKpoWvZ-ns3RTxm3h6qK1BDnWy68BXFSkrVWPp6t2VrMDz5RjO_LoEK5MXk';
export const DEFAULT_START = 19 * 60;

/** 시작 시각이 이미 지났으면 미션은 내일부터 */
export const missionStartFor = (start_min: number) => (nowMin(new Date()) < start_min ? dayKey(new Date()) : addDays(dayKey(new Date()), 1));

export async function createRoutine(p: { title: string; start_min: number; minutes: number; program: ProgramItem[] }) {
	const f = await data.insert('fixed_events', { title: p.title, start_min: p.start_min, end_min: Math.min(1440, p.start_min + p.minutes), date: null });
	return data.insert('routines', {
		...p,
		remind_before: 10,
		mission_days: 3,
		mission_start: missionStartFor(p.start_min),
		tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Seoul',
		fixed_id: f.id,
		active: true
	});
}

export async function updateRoutine(r: Routine, patch: Partial<Routine>) {
	await data.update('routines', r.id, patch);
	const n = { ...r, ...patch };
	if (r.fixed_id && ('start_min' in patch || 'minutes' in patch || 'title' in patch))
		await data.update('fixed_events', r.fixed_id, { title: n.title, start_min: n.start_min, end_min: Math.min(1440, n.start_min + n.minutes) });
}

export async function removeRoutine(r: Routine) {
	if (r.fixed_id) await data.remove('fixed_events', r.fixed_id);
	await data.remove('routines', r.id);
}

/** 로그인 후 루틴이 하나도 없으면 추천 프로그램으로 한 번 만들어 둠 */
export async function ensureRoutine() {
	if (!data.remote || !data.synced || data.t.routines.length) return;
	const key = `slipstream:routine-seeded:${data.user!.id}`;
	if (localStorage.getItem(key)) return;
	localStorage.setItem(key, '1');
	await createRoutine({ title: '운동', start_min: DEFAULT_START, minutes: 30, program: PRESETS[0].items });
}

/** 오늘 기록 남기기 (시작/완료/못 함) */
export async function logToday(r: Routine, status: 'started' | 'done' | 'missed') {
	const date = dayKey(new Date());
	const now = new Date().toISOString();
	const cur = data.t.routine_logs.find((l) => l.routine_id === r.id && l.date === date);
	const patch = { status, ...(status === 'started' ? { started_at: now } : {}), ...(status === 'done' ? { done_at: now } : {}) };
	if (cur) await data.update('routine_logs', cur.id, patch);
	else await data.insert('routine_logs', { routine_id: r.id, date, started_at: null, done_at: null, ...patch });
}

/* ---------- 웹 푸시 ---------- */
export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isIos = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
export const isStandalone = () => typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);

function b64ToBytes(b64: string) {
	const pad = '='.repeat((4 - (b64.length % 4)) % 4);
	const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
	return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function currentSubscription() {
	if (!pushSupported()) return null;
	const reg = await navigator.serviceWorker.getRegistration();
	return (await reg?.pushManager.getSubscription()) ?? null;
}

export async function enablePush(): Promise<string> {
	if (!pushSupported()) return isIos() && !isStandalone() ? '아이폰은 사파리 공유 버튼 → "홈 화면에 추가" 후, 홈 화면 아이콘으로 열어서 켜 주세요.' : '이 브라우저는 푸시 알림을 지원하지 않아요.';
	if (!supabase || !data.user) return '로그인한 뒤에 켤 수 있어요.';
	const perm = await Notification.requestPermission();
	if (perm !== 'granted') return '알림 권한이 꺼져 있어요. 브라우저/폰 설정에서 이 사이트 알림을 허용해 주세요.';
	const reg = await navigator.serviceWorker.ready;
	const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) }));
	const j = sub.toJSON();
	const { error } = await supabase.from('push_subs').upsert({ endpoint: sub.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth }, { onConflict: 'endpoint' });
	if (error) return '알림을 등록하지 못했어요: ' + error.message;
	return '';
}

export async function disablePush() {
	const sub = await currentSubscription();
	if (!sub) return;
	await supabase?.from('push_subs').delete().eq('endpoint', sub.endpoint);
	await sub.unsubscribe();
}
