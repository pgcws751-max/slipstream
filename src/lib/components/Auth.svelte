<script lang="ts">
	import { supabase } from '#lib/supabase.ts';
	import { data } from '#lib/data.svelte.ts';
	import { resolve } from '$app/paths';

	let email = $state('');
	let status = $state<'idle' | 'sending' | 'sent' | 'error'>('idle');
	let msg = $state('');

	async function send(e: SubmitEvent) {
		e.preventDefault();
		if (!supabase) return;
		status = 'sending';
		const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: new URL(resolve('/'), location.origin).href } });
		if (error) {
			status = 'error';
			msg = error.message;
		} else status = 'sent';
	}
</script>

{#if !supabase}
	<p class="note">Supabase 설정이 없어 이 기기에만 저장합니다.</p>
{:else if data.user}
	<p class="note">{data.user.email} 계정에 저장 중 · <button class="link" onclick={() => data.signOut()}>로그아웃</button></p>
{:else if status === 'sent'}
	<p class="note">{email} 로 로그인 링크를 보냈어요. 메일의 링크를 누르면 이 기기의 기록이 계정으로 옮겨져요.</p>
{:else}
	<form class="auth" onsubmit={send}>
		<label for="email">지금은 이 기기에만 저장돼요. 이메일로 로그인하면 기기를 바꿔도 이어져요.</label>
		<div class="row">
			<input id="email" type="email" required autocomplete="email" placeholder="me@example.com" bind:value={email} />
			<button class="ghost" disabled={status === 'sending'}>{status === 'sending' ? '보내는 중' : '링크 받기'}</button>
		</div>
		{#if status === 'error'}<p class="err">{msg}</p>{/if}
	</form>
{/if}

<style>
	.note { font-size: 14px; color: var(--mut); margin: 0; }
	.link { background: none; border: 0; padding: 0; color: var(--navy); text-decoration: underline; font-size: 14px; }
	.auth { display: grid; gap: 6px; font-size: 14px; color: var(--mut); }
	.auth .row { flex-wrap: nowrap; }
	.auth input { flex: 1; }
	.err { color: var(--red); margin: 0; }
	@media (max-width: 420px) { .auth .row { flex-wrap: wrap; } }
</style>
