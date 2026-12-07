<script lang="ts">
	type Props = { placeholder: string; withMinutes?: boolean; onadd: (title: string, minutes: number) => unknown };
	let { placeholder, withMinutes = true, onadd }: Props = $props();
	let title = $state('');
	let minutes = $state(30);
	const MINS = [15, 30, 45, 60, 90, 120];

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (!title.trim()) return;
		await onadd(title.trim(), minutes);
		title = '';
	}
</script>

<form onsubmit={submit}>
	<input type="text" maxlength="120" {placeholder} aria-label={placeholder} bind:value={title} />
	{#if withMinutes}<select aria-label="예상 시간" bind:value={minutes}>{#each MINS as m (m)}<option value={m}>{m}분</option>{/each}</select>{/if}
	<button class="btn" aria-label={placeholder}>+</button>
</form>

<style>
	form { display: flex; gap: 6px; }
	select { width: auto; flex: none; padding: 8px 4px; font-size: 14px; }
	.btn { padding: 0 14px; border-radius: 10px; flex: none; }
</style>
