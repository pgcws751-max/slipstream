// Slipstream AI — 목표 쪼개기(breakdown)와 AI 비서(chat).
// 배포: Supabase Edge Function "ai" (verify_jwt=false, 함수 안에서 사용자 확인).
// 비밀: ANTHROPIC_API_KEY 는 대시보드 Edge Functions → Secrets 에 저장.
import Anthropic from 'npm:@anthropic-ai/sdk@1.17.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

const MODEL = 'claude-opus-5-5';
const DAILY_LIMIT = 50;

const cors = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
	'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const TONE = `너는 Slipstream의 조력자다. 철학은 "의지보다 설계": 실패는 의지가 아니라 설계 부족 탓이다.
다그치지 않고, 미리 길을 닦아두는 동료처럼 짧고 따뜻하게 한국어로 말한다. 죄책감을 주는 표현은 쓰지 않는다.`;

const BREAKDOWN_SCHEMA = {
	type: 'object',
	properties: {
		milestones: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					title: { type: 'string' },
					due_date: { type: ['string', 'null'], description: 'YYYY-MM-DD' },
					tasks: {
						type: 'array',
						items: {
							type: 'object',
							properties: {
								title: { type: 'string' },
								minutes: { type: 'integer', description: '5~240분' },
								first_step: { type: 'string', description: '2분 안에 시작할 수 있는 아주 작은 첫 동작' }
							},
							required: ['title', 'minutes', 'first_step'],
							additionalProperties: false
						}
					}
				},
				required: ['title', 'due_date', 'tasks'],
				additionalProperties: false
			}
		}
	},
	required: ['milestones'],
	additionalProperties: false
};

const PROGRAM_SCHEMA = {
	type: 'object',
	properties: {
		title: { type: 'string' },
		items: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					name: { type: 'string' },
					minutes: { type: 'integer' },
					detail: { type: 'string', description: '횟수·세트·강도를 구체적으로' }
				},
				required: ['name', 'minutes', 'detail'],
				additionalProperties: false
			}
		}
	},
	required: ['title', 'items'],
	additionalProperties: false
};

const obj = (properties: Record<string, unknown>) => ({
	type: 'object' as const,
	properties,
	required: Object.keys(properties),
	additionalProperties: false
});

const TOOLS = [
	{
		name: 'add_task',
		description: '새 할 일을 추가한다. 추가되면 앱이 오늘 빈 시간에 자동 배치한다.',
		input_schema: obj({
			title: { type: 'string' },
			minutes: { type: 'integer', description: '예상 소요 분 (5~240)' },
			due_date: { type: ['string', 'null'], description: 'YYYY-MM-DD 또는 null' },
			first_step: { type: 'string', description: '바로 시작할 수 있는 작은 첫 동작' },
			goal_id: { type: ['string', 'null'], description: '연결할 목표 id 또는 null' }
		})
	},
	{
		name: 'defer_task',
		description: '할 일을 특정 날짜까지 미룬다 (그날부터 다시 배치).',
		input_schema: obj({ task_id: { type: 'string' }, until: { type: 'string', description: 'YYYY-MM-DD' } })
	},
	{
		name: 'complete_task',
		description: '할 일을 완료로 표시한다.',
		input_schema: obj({ task_id: { type: 'string' } })
	},
	{
		name: 'add_fixed_event',
		description: '고정 일정(회의, 약속 등)을 추가한다. date가 null이면 매일 반복.',
		input_schema: obj({
			title: { type: 'string' },
			start: { type: 'string', description: 'HH:MM' },
			end: { type: 'string', description: 'HH:MM' },
			date: { type: ['string', 'null'], description: 'YYYY-MM-DD 또는 null(매일)' }
		})
	},
	{
		name: 'remove_fixed_event',
		description: '고정 일정을 삭제한다 (예: 일정이 취소됨). 그 시간은 자동으로 할 일로 채워진다.',
		input_schema: obj({ fixed_id: { type: 'string' } })
	}
].map((t) => ({ ...t, strict: true }));

type Msg = { role: 'user' | 'assistant'; content: string };

Deno.serve(async (req: Request) => {
	if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
	if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

	const authHeader = req.headers.get('Authorization') ?? '';
	const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
		global: { headers: { Authorization: authHeader } }
	});
	const { data: u } = await sb.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''));
	if (!u?.user) return json({ error: '로그인이 필요해요.' }, 401);

	const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
	if (!apiKey) return json({ error: 'AI 키가 아직 설정되지 않았어요. (Supabase Edge Function 비밀 ANTHROPIC_API_KEY)' }, 503);

	let body: { action?: string; [k: string]: unknown };
	try {
		body = await req.json();
	} catch {
		return json({ error: '요청 형식이 잘못됐어요.' }, 400);
	}
	const kind = body.action === 'breakdown' || body.action === 'chat' || body.action === 'program' ? body.action : null;
	if (!kind) return json({ error: 'action은 breakdown, chat, program 중 하나여야 해요.' }, 400);

	// 하루 사용 한도
	const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
	const { count } = await sb.from('ai_calls').select('id', { count: 'exact', head: true }).gte('created_at', since);
	if ((count ?? 0) >= DAILY_LIMIT) return json({ error: `오늘 AI 사용 한도(${DAILY_LIMIT}회)를 다 썼어요. 내일 다시 만나요.` }, 429);
	await sb.from('ai_calls').insert({ kind });

	const client = new Anthropic({ apiKey });
	try {
		if (kind === 'breakdown') {
			const title = String(body.title ?? '').slice(0, 200);
			const today = String(body.today ?? '');
			const due = body.due_date ? String(body.due_date) : null;
			const context = String(body.context ?? '').slice(0, 4000);
			if (!title) return json({ error: '목표를 적어주세요.' }, 400);
			const res = await client.beta.messages.create({
				model: MODEL,
				max_tokens: 16000,
				betas: ['server-side-fallback-2026-07-01'],
				fallbacks: 'default',
				output_config: { effort: 'medium', format: { type: 'json_schema', schema: BREAKDOWN_SCHEMA } },
				system: `${TONE}
목표를 2~5개의 단계(마일스톤)로, 각 단계를 2~6개의 할 일로 쪼갠다.
- 할 일 하나는 한 번 앉아서 끝낼 수 있는 크기(보통 15~90분, 최대 240분).
- 제목은 동사로 끝나는 구체적인 행동 ("자료 3개 찾기", "목차 초안 쓰기").
- first_step 은 2분 안에 할 수 있는 시작 동작 ("문서 파일 열고 제목만 쓰기").
- 단계 due_date 는 오늘(${today})부터 마감(${due ?? '없음'})까지 고르게 나눈다. 마감이 없으면 적당한 기간을 잡거나 null.`,
				messages: [
					{
						role: 'user',
						content: `목표: ${title}\n오늘: ${today}\n마감: ${due ?? '없음'}${context ? `\n참고(현재 하루 설정/다른 목표):\n${context}` : ''}`
					}
				]
			});
			if (res.stop_reason === 'refusal') return json({ error: '이 목표는 AI가 도와드리기 어려워요.' }, 422);
			if (res.stop_reason === 'max_tokens') return json({ error: '답이 너무 길어져 중단됐어요. 목표를 조금 좁혀 주세요.' }, 422);
			const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
			return json(JSON.parse(text));
		}

		if (kind === 'program') {
			const request = String(body.request ?? '').slice(0, 300);
			const minutes = Math.min(240, Math.max(10, Number(body.minutes) || 30));
			const res = await client.beta.messages.create({
				model: MODEL,
				max_tokens: 8000,
				betas: ['server-side-fallback-2026-07-01'],
				fallbacks: 'default',
				output_config: { effort: 'low', format: { type: 'json_schema', schema: PROGRAM_SCHEMA } },
				system: `${TONE}
너는 운동 코치다. 집이나 동네에서 장비 없이 할 수 있는 ${minutes}분 운동 프로그램을 짠다.
- 준비운동으로 시작하고 정리운동으로 끝낸다. 항목은 3~6개, minutes 합계는 정확히 ${minutes}.
- detail 에는 횟수·세트·속도 등 바로 따라 할 수 있게 적는다.
- 통증·질환을 말하면 무리 없는 동작으로 바꾸고, 통증이 있으면 멈추라고 detail 에 적는다. 의학적 진단은 하지 않는다.
- title 은 짧게 (예: "무릎 편한 걷기 루틴").`,
				messages: [{ role: 'user', content: `요청: ${request}` }]
			});
			if (res.stop_reason === 'refusal') return json({ error: '이 요청은 AI가 도와드리기 어려워요.' }, 422);
			if (res.stop_reason === 'max_tokens') return json({ error: '답이 너무 길어져 중단됐어요. 다시 시도해 주세요.' }, 422);
			const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
			return json(JSON.parse(text));
		}

		// chat
		const history = (Array.isArray(body.messages) ? (body.messages as Msg[]) : [])
			.filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
			.slice(-20)
			.map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
		if (!history.length || history[history.length - 1].role !== 'user') return json({ error: '메시지가 없어요.' }, 400);
		while (history[0]?.role !== 'user') history.shift();
		const snapshot = String(body.snapshot ?? '').slice(0, 30000);

		const res = await client.beta.messages.create({
			model: MODEL,
			max_tokens: 8000,
			betas: ['server-side-fallback-2026-07-01'],
			fallbacks: 'default',
			output_config: { effort: 'low' },
			tools: TOOLS,
			system: `${TONE}
너는 사용자의 하루 계획을 함께 보는 AI 비서다. 아래는 지금 앱 상태다(JSON). id는 도구에 그대로 쓴다.
- 질문에는 상태를 근거로 2~5문장으로 답한다. 시간은 HH:MM 으로 말한다.
- "오늘 뭐부터 하지?" → 지금 이후 첫 할 일과 그 first_step 을 권한다. 저항(걸림돌) 기록이 많은 일이면 5분만 해보자고 제안한다.
- 일정이 바뀌었다고 하면(취소, 추가, 미루기) 알맞은 도구를 호출해 변경을 제안한다. 사용자가 앱에서 "적용"을 눌러야 반영되니 "적용을 누르면 다시 배치할게요"처럼 말한다.
- 목표 진행을 물으면 goals 의 진행률/경고를 근거로 답하고, 늦어지면 다그치지 말고 조정안을 낸다.
- 상태에 없는 사실은 지어내지 않는다.

<state>
${snapshot}
</state>`,
			messages: history
		});
		if (res.stop_reason === 'refusal') return json({ text: '이 요청은 도와드리기 어려워요.', actions: [] });
		const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
		const actions = res.content.flatMap((b) => (b.type === 'tool_use' ? [{ name: b.name, input: b.input }] : []));
		return json({ text, actions, truncated: res.stop_reason === 'max_tokens' });
	} catch (e) {
		if (e instanceof Anthropic.RateLimitError) return json({ error: 'AI가 잠시 바빠요. 조금 뒤 다시 시도해 주세요.' }, 429);
		if (e instanceof Anthropic.AuthenticationError) return json({ error: 'AI 키가 올바르지 않아요. Supabase 비밀 ANTHROPIC_API_KEY 를 확인해 주세요.' }, 503);
		if (e instanceof Anthropic.APIError) return json({ error: `AI 오류 (${e.status ?? '?'}): ${e.message}` }, 502);
		console.error(e);
		return json({ error: 'AI 응답을 처리하지 못했어요.' }, 500);
	}
});
