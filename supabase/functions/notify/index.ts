// Slipstream 알림 — pg_cron 이 1분마다 POST 로 호출 (헤더 x-cron-token).
// GET → 웹 푸시 공개키(VAPID) 반환. 키는 처음 요청 때 서버에서 만들어 app_secrets 에 저장.
// 보호자 문자: SOLAPI (비밀 SOLAPI_API_KEY / SOLAPI_API_SECRET / SOLAPI_SENDER). 없으면 건너뜀.
import webpush from 'npm:web-push@3.6.7';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { addDay, advanceMission, dayEvents, missionState, msg, sms, type LogLike, type RoutineLike } from '../_shared/routine.ts';

const cors = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
	'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const WINDOW = 20; // 알림 시각이 지나고 이 시간(분) 안에만 보냄

type Routine = RoutineLike & { id: string; user_id: string; remind_before: number; tz: string; active: boolean };
type Log = LogLike & { id: string; routine_id: string; user_id: string };
type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
type Guardian = { user_id: string; name: string; phone: string };

async function secret(admin: SupabaseClient, name: string) {
	const { data } = await admin.from('app_secrets').select('value').eq('name', name).maybeSingle();
	return (data?.value as string | undefined) ?? null;
}

async function vapid(admin: SupabaseClient): Promise<{ publicKey: string; privateKey: string }> {
	const v = await secret(admin, 'vapid');
	if (v) return JSON.parse(v);
	const keys = webpush.generateVAPIDKeys();
	await admin.from('app_secrets').upsert({ name: 'vapid', value: JSON.stringify(keys) }, { onConflict: 'name', ignoreDuplicates: true });
	return JSON.parse((await secret(admin, 'vapid'))!);
}

function localNow(tz: string) {
	const p = Object.fromEntries(
		new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
			.formatToParts(new Date())
			.map((x) => [x.type, x.value])
	);
	return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** SOLAPI 단건 발송 (HMAC-SHA256 인증). 형식은 SOLAPI 문서 기준 — 첫 실제 발송에서 확인 필요 */
async function sendSms(to: string, text: string): Promise<string> {
	const key = Deno.env.get('SOLAPI_API_KEY');
	const sec = Deno.env.get('SOLAPI_API_SECRET');
	const from = Deno.env.get('SOLAPI_SENDER');
	if (!key || !sec || !from) return 'skipped: 문자 발송 설정 전';
	const date = new Date().toISOString();
	const salt = crypto.randomUUID().replaceAll('-', '');
	const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(sec), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	const signature = hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(date + salt)));
	const res = await fetch('https://api.solapi.com/messages/v4/send', {
		method: 'POST',
		headers: { Authorization: `HMAC-SHA256 apiKey=${key}, date=${date}, salt=${salt}, signature=${signature}`, 'Content-Type': 'application/json' },
		body: JSON.stringify({ message: { to, from: from.replace(/\D/g, ''), text } })
	});
	return res.ok ? 'ok' : `error ${res.status}: ${(await res.text()).slice(0, 300)}`;
}

Deno.serve(async (req: Request) => {
	if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
	const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

	if (req.method === 'GET') return json({ publicKey: (await vapid(admin)).publicKey });
	if (req.method !== 'POST') return json({ error: 'method' }, 405);

	const token = await secret(admin, 'cron_token');
	if (!token || req.headers.get('x-cron-token') !== token) return json({ error: 'forbidden' }, 403);

	const keys = await vapid(admin);
	webpush.setVapidDetails('https://pgcws751-max.github.io/slipstream/', keys.publicKey, keys.privateKey);

	const { data: routines } = await admin.from('routines').select('*').eq('active', true);
	if (!routines?.length) return json({ ok: true, routines: 0 });
	const userIds = [...new Set(routines.map((r) => r.user_id))];
	const routineIds = routines.map((r) => r.id);
	const since = addDay(new Date().toISOString().slice(0, 10), -40);
	const [logsR, subsR, guardR, setR, sentR] = await Promise.all([
		admin.from('routine_logs').select('id,routine_id,user_id,date,status').in('routine_id', routineIds).gte('date', since),
		admin.from('push_subs').select('*').in('user_id', userIds),
		admin.from('guardians').select('user_id,name,phone').eq('active', true).in('user_id', userIds),
		admin.from('settings').select('user_id,display_name').in('user_id', userIds),
		admin.from('notify_log').select('routine_id,date,kind,channel').in('routine_id', routineIds).gte('date', addDay(since, 38))
	]);
	const logs = (logsR.data ?? []) as Log[];
	const subs = (subsR.data ?? []) as Sub[];
	const guardians = (guardR.data ?? []) as Guardian[];
	const names = new Map((setR.data ?? []).map((s) => [s.user_id as string, (s.display_name as string) || '사용자']));
	const sent = new Set((sentR.data ?? []).map((s) => `${s.routine_id}|${s.date}|${s.kind}|${s.channel}`));
	const out: string[] = [];

	/** 한 번만 보내기: 기록을 먼저 넣고(중복이면 건너뜀) 보낸 뒤 결과를 남김 */
	async function once(r: Routine, date: string, kind: string, channel: 'push' | 'sms', body: string, send: () => Promise<string>) {
		const k = `${r.id}|${date}|${kind}|${channel}`;
		if (sent.has(k)) return;
		sent.add(k);
		const { data: row, error } = await admin.from('notify_log').insert({ user_id: r.user_id, routine_id: r.id, date, kind, channel, body }).select('id').single();
		if (error || !row) return; // 다른 실행이 이미 보냄
		let result: string;
		try {
			result = await send();
		} catch (e) {
			result = 'error: ' + (e as Error).message;
		}
		await admin.from('notify_log').update({ result }).eq('id', row.id);
		out.push(`${kind}/${channel}: ${result}`);
	}

	async function push(r: Routine, date: string, kind: string, m: { title: string; body: string }) {
		const mine = subs.filter((s) => s.user_id === r.user_id);
		await once(r, date, kind, 'push', `${m.title} — ${m.body}`, async () => {
			if (!mine.length) return 'skipped: 푸시 구독 없음';
			const res = await Promise.all(
				mine.map(async (s) => {
					try {
						await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ ...m, tag: `${r.id}-${kind}` }), { TTL: 3600 });
						return 'ok';
					} catch (e) {
						const code = (e as { statusCode?: number }).statusCode;
						if (code === 404 || code === 410) await admin.from('push_subs').delete().eq('id', s.id);
						return `error ${code ?? ''}`;
					}
				})
			);
			return res.join(',');
		});
	}

	async function text(r: Routine, date: string, kind: string, body: string) {
		const gs = guardians.filter((g) => g.user_id === r.user_id);
		await once(r, date, kind, 'sms', body, async () => {
			if (!gs.length) return 'skipped: 보호자 없음';
			return (await Promise.all(gs.map((g) => sendSms(g.phone, body)))).join(',');
		});
	}

	for (const r of routines as Routine[]) {
		const { date, min } = localNow(r.tz || 'Asia/Seoul');
		const name = names.get(r.user_id) ?? '사용자';
		const mine = logs.filter((l) => l.routine_id === r.id);
		const log = mine.find((l) => l.date === date);
		const program = Array.isArray(r.program) ? r.program : [];
		const rr: Routine = { ...r, program };

		// 1) 시간 알림 (미션 시작 전 날은 건너뜀)
		if (date >= r.mission_start) {
			for (const ev of dayEvents(rr)) {
				if (min < ev.at || min >= ev.at + WINDOW) continue;
				if (ev.kind === 'before' && !log) await push(rr, date, 'before', msg.before(rr, r.start_min - ev.at));
				if (ev.kind === 'start' && !log) await push(rr, date, 'start', msg.start(rr));
				if (ev.kind === 'end' && log?.status !== 'done' && log?.status !== 'missed') await push(rr, date, 'end', msg.end(rr));
				if (ev.kind === 'miss_check' && (!log || log.status === 'started')) {
					if (log) await admin.from('routine_logs').update({ status: 'missed' }).eq('id', log.id);
					else await admin.from('routine_logs').insert({ user_id: r.user_id, routine_id: r.id, date, status: 'missed' });
					const nl = { id: log?.id ?? '', routine_id: r.id, user_id: r.user_id, date, status: 'missed' as const };
					mine.splice(0, mine.length, ...mine.filter((l) => l.date !== date), nl);
					await push(rr, date, 'missed', { title: '오늘 운동을 놓쳤어요', body: `${msg.effort(rr, min)} ${msg.next(rr)}` });
				}
			}
		}

		// 2) 기록에 따른 보호자 문자
		const today = mine.find((l) => l.date === date);
		if (today?.status === 'started') await text(rr, date, 'started', sms.started(name, rr));
		if (today?.status === 'done') await text(rr, date, 'done', sms.done(name, rr, missionState(rr, mine, date)));
		if (today?.status === 'missed') await text(rr, date, 'missed', sms.missed(name, rr));

		// 3) 미션 판정
		const adv = advanceMission(rr, mine, date);
		if (adv) {
			const { error } = await admin
				.from('routines')
				.update(adv.patch)
				.eq('id', r.id)
				.eq('mission_start', r.mission_start)
				.eq('mission_days', r.mission_days);
			if (!error) {
				await admin.from('missions').insert({ user_id: r.user_id, routine_id: r.id, ...adv.mission });
				const kind = `mission:${adv.mission.start_date}:${adv.mission.days}`;
				if (adv.mission.status === 'success') {
					await push(rr, date, kind, { title: '미션 성공!', body: msg.missionSuccess(adv.mission.days) });
					await text(rr, date, kind, sms.missionSuccess(name, adv.mission.days));
				} else {
					await push(rr, date, kind, { title: '다시 도전해요', body: msg.missionFailed(adv.mission.days, adv.state.done) });
					await text(rr, date, kind, sms.missionFailed(name, adv.mission.days));
				}
			}
		}
	}
	return json({ ok: true, routines: routines.length, sent: out });
});
