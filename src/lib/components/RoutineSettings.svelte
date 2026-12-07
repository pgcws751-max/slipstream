<script lang="ts">
	import { onMount } from 'svelte';
	import { supabase } from '../supabase.ts';
	import { data } from '../data.svelte.ts';
	import { hhmm, parseHHMM } from '../date.ts';
	import { aiProgram } from '../ai.ts';
	import {
		PRESETS,
		STAGES,
		DEFAULT_START,
		createRoutine,
		currentSubscription,
		disablePush,
		enablePush,
		isIos,
		isStandalone,
		missionStartFor,
		programLine,
		pushSupported,
		removeRoutine,
		stageName,
		updateRoutine
	} from '../routine.ts';
	import type { Routine } from '../types.ts';

	const routines = $derived(data.t.routines);

	/* 이름 */
	let name = $state(data.settings.display_name);
	$effect(() => {
		name = data.settings.display_name;
	});
	const saveName = () => data.saveSettings({ ...data.settings, display_name: name.trim().slice(0, 20) });

	/* 푸시 */
	let pushOn = $state(false);
	let pushMsg = $state('');
	let pushBusy = $state(false);
	onMount(async () => {
		pushOn = !!(await currentSubscription());
	});
	async function togglePush() {
		pushBusy = true;
		pushMsg = '';
		if (pushOn) {
			await disablePush();
			pushOn = false;
		} else {
			pushMsg = await enablePush();
			pushOn = !pushMsg;
		}
		pushBusy = false;
	}

	/* AI 추천 */
	let want = $state('');
	let aiBusy = $state(false);
	let aiMsg = $state('');
	async function recommend(r: Routine) {
		aiBusy = true;
		aiMsg = '';
		try {
			const p = await aiProgram(want.trim() || '처음 시작하는 사람에게 맞는 운동', r.minutes);
			await updateRoutine(r, { program: p.items });
			aiMsg = `추천 프로그램 '${p.title}'을 등록했어요.`;
		} catch (e) {
			aiMsg = (e as Error).message;
		}
		aiBusy = false;
	}

	/* 보호자 */
	let gName = $state('');
	let gPhone = $state('');
	let gMsg = $state('');
	async function addGuardian(e: SubmitEvent) {
		e.preventDefault();
		const phone = gPhone.replace(/\D/g, '');
		if (!/^01\d{8,9}$/.test(phone)) return void (gMsg = '휴대폰 번호를 확인해 주세요. (예: 010-1234-5678)');
		await data.insert('guardians', { name: gName.trim() || '보호자', phone, active: true });
		gName = gPhone = gMsg = '';
	}
	const fmtPhone = (p: string) => p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');

	/* 보낸 알림 */
	type Sent = { id: string; kind: string; channel: string; body: string; result: string; created_at: string };
	let sent = $state<Sent[]>([]);
	async function loadSent() {
		if (!supabase || !data.remote) return;
		const { data: rows } = await supabase.from('notify_log').select('id,kind,channel,body,result,created_at').order('created_at', { ascending: false }).limit(12);
		sent = (rows ?? []) as Sent[];
	}
	onMount(loadSent);
	const resultLabel = (r: string) => (r === 'ok' || /^ok(,ok)*$/.test(r) ? '보냄' : r.startsWith('skipped') ? r.replace('skipped: ', '안 보냄: ') : r ? '실패' : '보내는 중');

	const setStage = (r: Routine, d: number) => updateRoutine(r, { mission_days: d as 3 | 7 | 30, mission_start: missionStartFor(r.start_min) });
	const successCount = (r: Routine) => data.t.missions.filter((m) => m.routine_id === r.id && m.status === 'success').length;
</script>

{#if !data.remote}
	<p class="muted">운동 루틴·알림·보호자 문자는 로그인한 뒤에 쓸 수 있어요.</p>
{:else}
	<label class="field">내 이름 (보호자 문자에 표시)
		<span class="row"><input type="text" maxlength="20" placeholder="예: 민수" bind:value={name} /><button class="btn" disabled={name.trim() === data.settings.display_name} onclick={saveName}>저장</button></span>
	</label>

	{#each routines as r (r.id)}
		<div class="routine">
			<div class="grid">
				<label class="field">이름<input type="text" maxlength="30" value={r.title} onchange={(e) => updateRoutine(r, { title: e.currentTarget.value.trim() || '운동' })} /></label>
				<label class="field">시작 시각<input type="time" step="300" value={hhmm(r.start_min)} onchange={(e) => updateRoutine(r, { start_min: parseHHMM(e.currentTarget.value) })} /></label>
				<label class="field">운동 시간(분)<input type="number" min="5" max="240" step="5" value={r.minutes} onchange={(e) => updateRoutine(r, { minutes: Math.min(240, Math.max(5, Number(e.currentTarget.value) || 30)) })} /></label>
				<label class="field">미리 알림(분 전)<input type="number" min="0" max="120" step="5" value={r.remind_before} onchange={(e) => updateRoutine(r, { remind_before: Math.min(120, Math.max(0, Number(e.currentTarget.value) || 0)) })} /></label>
			</div>

			<div class="sec">
				<h3>운동 프로그램</h3>
				<p class="muted small">{programLine(r.program) || '아직 없어요'}</p>
				<div class="chips">
					{#each PRESETS as p (p.key)}
						<button class="chip" aria-pressed={programLine(r.program) === programLine(p.items)} onclick={() => updateRoutine(r, { program: p.items })} title={p.for}>{p.title}</button>
					{/each}
				</div>
				<div class="row">
					<input type="text" maxlength="200" placeholder="AI 추천: 몸 상태나 원하는 운동 (예: 무릎이 약해요, 뱃살 빼고 싶어요)" bind:value={want} />
					<button class="btn" disabled={aiBusy} onclick={() => recommend(r)}>{aiBusy ? '추천 중…' : 'AI 추천'}</button>
				</div>
				{#if aiMsg}<p class="small" role="status">{aiMsg}</p>{/if}
			</div>

			<div class="sec">
				<h3>미션 단계</h3>
				<div class="chips">
					{#each STAGES as d (d)}
						<button class="chip" aria-pressed={r.mission_days === d} onclick={() => setStage(r, d)}>{stageName(d)}</button>
					{/each}
				</div>
				<p class="muted small">매일 빠짐없이 하면 성공 → 다음 단계로 올라가요. 하루 놓치면 같은 단계를 다시 시작해요. 지금까지 성공 {successCount(r)}번.</p>
			</div>

			<button class="ghost danger" onclick={() => confirm(`'${r.title}' 루틴을 지울까요? 기록도 함께 지워져요.`) && removeRoutine(r)}>루틴 삭제</button>
		</div>
	{:else}
		<button class="btn red" onclick={() => createRoutine({ title: '운동', start_min: DEFAULT_START, minutes: 30, program: PRESETS[0].items })}>운동 루틴 만들기 (추천 프로그램)</button>
	{/each}

	<div class="sec">
		<h3>폰 알림</h3>
		<p class="muted small">시작 {routines[0]?.remind_before ?? 10}분 전 · 시작 · 끝 · 못 했을 때 알려 드려요.</p>
		{#if isIos() && !isStandalone()}
			<p class="small warn">아이폰: 사파리 아래 공유 버튼 → "홈 화면에 추가" → 홈 화면의 Slipstream 아이콘으로 열고 여기서 알림을 켜 주세요.</p>
		{/if}
		<button class="btn" class:red={!pushOn} disabled={pushBusy || !pushSupported()} onclick={togglePush}>{pushOn ? '이 기기 알림 끄기' : '이 기기 알림 켜기'}</button>
		{#if pushMsg}<p class="small warn" role="status">{pushMsg}</p>{/if}
	</div>

	<div class="sec">
		<h3>보호자 문자</h3>
		<p class="muted small">시작 · 완료 · 못 함 · 미션 결과를 보호자에게 문자로 보내요. 보호자에게 먼저 동의를 받아 주세요.</p>
		<ul>
			{#each data.t.guardians as g (g.id)}
				<li>
					<input type="checkbox" checked={g.active} aria-label="{g.name}에게 보내기" onchange={() => data.update('guardians', g.id, { active: !g.active })} />
					<span>{g.name} · {fmtPhone(g.phone)}</span>
					<button class="x" aria-label="{g.name} 삭제" onclick={() => data.remove('guardians', g.id)}>×</button>
				</li>
			{/each}
		</ul>
		<form class="row" onsubmit={addGuardian}>
			<input type="text" maxlength="20" placeholder="이름 (예: 엄마)" bind:value={gName} style="max-width: 8em" />
			<input type="tel" inputmode="numeric" maxlength="13" placeholder="010-0000-0000" bind:value={gPhone} />
			<button class="btn" disabled={!gPhone.trim()}>추가</button>
		</form>
		{#if gMsg}<p class="small warn">{gMsg}</p>{/if}
	</div>

	<div class="sec">
		<h3>보낸 알림 <button class="link" onclick={loadSent}>새로고침</button></h3>
		{#if sent.length}
			<ul class="sent">
				{#each sent as s (s.id)}
					<li><small>{new Date(s.created_at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · {s.channel === 'sms' ? '문자' : '푸시'} · {resultLabel(s.result)}</small><span>{s.body}</span></li>
				{/each}
			</ul>
		{:else}
			<p class="muted small">아직 보낸 알림이 없어요.</p>
		{/if}
	</div>
{/if}

<style>
	.routine { display: grid; gap: 12px; }
	.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
	.sec { display: grid; gap: 6px; border-top: 1px solid var(--line); padding-top: 10px; }
	h3 { margin: 0; font-size: 16px; display: flex; justify-content: space-between; align-items: center; }
	.small { font-size: 13px; margin: 0; }
	.warn { color: var(--red); }
	.chips { display: flex; flex-wrap: wrap; gap: 6px; }
	.row { display: flex; gap: 8px; align-items: center; }
	.row input { flex: 1; min-width: 0; font: inherit; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--bg); color: var(--ink); }
	ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
	li { display: flex; gap: 8px; align-items: center; }
	li span { flex: 1; overflow-wrap: anywhere; }
	input[type='checkbox'] { width: 20px; height: 20px; accent-color: var(--navy); }
	.x { width: 40px; height: 40px; border: 0; background: none; color: var(--mut); font-size: 20px; border-radius: 8px; }
	.sent li { display: grid; gap: 2px; border-bottom: 1px solid var(--line); padding: 6px 0; }
	.sent small { color: var(--mut); }
	.sent span { font-size: 14px; }
	.link { border: 0; background: none; color: var(--navy); text-decoration: underline; font-size: 13px; }
	.danger { justify-self: start; color: var(--red); }
	.sec > .btn { justify-self: start; }
</style>
