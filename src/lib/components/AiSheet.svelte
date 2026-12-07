<script lang="ts">
	import Sheet from './Sheet.svelte';
	import { aiChat, aiReady, applyAction, describe, type AiAction, type ChatMsg } from '../ai.ts';

	type Props = { open: boolean; today: string; now: number; onclose: () => void; onapplied: () => unknown };
	let { open, today, now, onclose, onapplied }: Props = $props();

	type Proposal = { action: AiAction; label: string; state: 'new' | 'done' | 'skip' };
	type Turn = ChatMsg & { proposals?: Proposal[] };

	const SUGGEST = ['오늘 뭐부터 하지?', '오후 일정 취소됐어', '이번 달 목표 어떻게 돼가?'];
	let turns = $state<Turn[]>([]);
	let input = $state('');
	let busy = $state(false);
	let error = $state('');
	let log = $state<HTMLElement>();

	const ready = $derived(aiReady());

	/** 서버로 보내는 대화: 글만. 제안은 문장으로 요약해 둔다 */
	const history = (): ChatMsg[] =>
		turns.map((t) => {
			const extra = t.proposals?.length ? `\n[제안: ${t.proposals.map((p) => `${p.label} (${p.state === 'done' ? '적용함' : p.state === 'skip' ? '안 함' : '대기'})`).join('; ')}]` : '';
			return { role: t.role, content: (t.content || '(제안만 함)') + extra };
		});

	async function send(text: string) {
		const q = text.trim();
		if (!q || busy) return;
		error = '';
		input = '';
		turns.push({ role: 'user', content: q });
		busy = true;
		scroll();
		try {
			const res = await aiChat(history(), today, now);
			const proposals = res.actions.flatMap((action) => {
				const label = describe(action);
				return label ? [{ action, label, state: 'new' as const }] : [];
			});
			turns.push({ role: 'assistant', content: res.text + (res.truncated ? ' …' : ''), proposals });
		} catch (e) {
			turns.pop();
			input = q;
			error = (e as Error).message;
		} finally {
			busy = false;
			scroll();
		}
	}

	async function apply(p: Proposal) {
		await applyAction(p.action);
		p.state = 'done';
		await onapplied();
	}
	async function applyAll(t: Turn) {
		for (const p of t.proposals ?? []) if (p.state === 'new') {
			await applyAction(p.action);
			p.state = 'done';
		}
		await onapplied();
	}

	function scroll() {
		queueMicrotask(() => log?.scrollTo({ top: log.scrollHeight, behavior: 'smooth' }));
	}
</script>

<Sheet {open} title="AI 비서" {onclose}>
	{#if !ready}
		<p class="muted">AI 비서는 로그인한 뒤에 쓸 수 있어요. 계획 탭 맨 아래 <b>계정</b>에서 이메일로 로그인해 주세요.</p>
	{:else}
		<div class="log" bind:this={log} aria-live="polite">
			{#if !turns.length}
				<p class="muted">오늘 계획과 목표를 보고 답해요. 일정이 바뀌면 말만 하세요, 다시 배치해 드릴게요.</p>
			{/if}
			{#each turns as t, i (i)}
				<div class="msg {t.role}">
					{#if t.content}<p>{t.content}</p>{/if}
					{#if t.proposals?.length}
						<ul class="props">
							{#each t.proposals as p, j (j)}
								<li class:done={p.state !== 'new'}>
									<span>{p.label}</span>
									{#if p.state === 'new'}
										<button class="chip" onclick={() => apply(p)}>적용</button>
										<button class="chip ghosty" onclick={() => (p.state = 'skip')}>안 함</button>
									{:else}
										<small>{p.state === 'done' ? '적용함' : '안 함'}</small>
									{/if}
								</li>
							{/each}
						</ul>
						{#if t.proposals.filter((p) => p.state === 'new').length > 1}
							<button class="btn red all" onclick={() => applyAll(t)}>모두 적용하고 다시 배치</button>
						{/if}
					{/if}
				</div>
			{/each}
			{#if busy}<div class="msg assistant"><p class="muted">생각하는 중…</p></div>{/if}
		</div>

		{#if error}<p class="err" role="alert">{error}</p>{/if}

		{#if !turns.length}
			<div class="sugg">
				{#each SUGGEST as s (s)}<button class="chip" onclick={() => send(s)} disabled={busy}>{s}</button>{/each}
			</div>
		{/if}

		<form
			class="ask"
			onsubmit={(e) => {
				e.preventDefault();
				send(input);
			}}
		>
			<input type="text" maxlength="500" placeholder="무엇이든 물어보세요" aria-label="AI에게 보낼 말" bind:value={input} disabled={busy} />
			<button class="btn red" disabled={busy || !input.trim()}>보내기</button>
		</form>
	{/if}
</Sheet>

<style>
	.log { display: grid; gap: 10px; max-height: 52svh; overflow-y: auto; padding-right: 2px; }
	.msg { max-width: 88%; display: grid; gap: 8px; }
	.msg p { margin: 0; padding: 10px 12px; border-radius: 14px; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; }
	.msg.user { justify-self: end; }
	.msg.user p { background: var(--navy); color: #fff; border-bottom-right-radius: 4px; }
	.msg.assistant p { background: var(--pane); border-bottom-left-radius: 4px; }
	.msg.assistant p.muted { background: none; }
	.props { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
	.props li { display: flex; gap: 6px; align-items: center; border: 1px solid var(--line); border-radius: 12px; padding: 6px 8px 6px 12px; }
	.props li span { flex: 1; font-size: 14px; }
	.props li.done span { color: var(--mut); }
	.props small { color: var(--mut); }
	.ghosty { background: none; }
	.all { justify-self: start; }
	.sugg { display: flex; flex-wrap: wrap; gap: 6px; }
	.ask { display: flex; gap: 8px; }
	.ask input { flex: 1; min-width: 0; font: inherit; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--bg); color: var(--ink); }
	.err { margin: 0; color: var(--red); font-size: 14px; }
</style>
