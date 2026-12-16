<script lang="ts">
	import {
		buildCode,
		loadoutFromCode,
		loadoutOf,
		loadProfiles,
		sameLoadout,
		saveProfile,
		saveProfiles,
		withLoadout,
		type Profile
	} from '#lib/calculator-profiles.js';
	import type { CalculatorState } from '#lib/calculator-state.js';
	import { Button } from '#lib/components/ui/button/index.js';

	let { calc = $bindable() }: { calc: CalculatorState } = $props();

	let profiles = $state<Profile[]>(loadProfiles());
	const setProfiles = (next: Profile[]) => {
		profiles = next;
		saveProfiles(next);
	};

	// The profile last loaded or saved, and whether the build still matches it.
	let selectedId = $state<string | null>(null);
	const selected = $derived(profiles.find((p) => p.id === selectedId));
	const modified = $derived(!!selected && !sameLoadout(selected, calc));

	let name = $state('');

	function load(id: string) {
		const p = profiles.find((p) => p.id === id);
		if (!p) return;
		calc = withLoadout(calc, p);
		selectedId = id;
		name = p.name;
	}

	function save() {
		const next = saveProfile(profiles, name, loadoutOf(calc));
		setProfiles(next);
		selectedId = next.find((p) => p.name === (name.trim() || 'Untitled'))!.id;
	}

	function remove() {
		if (!selected || !confirm(`Delete the profile "${selected.name}"?`)) return;
		setProfiles(profiles.filter((p) => p.id !== selected.id));
		selectedId = null;
	}

	const code = $derived(buildCode(calc));
	let copied = $state(false);
	async function copyCode() {
		await navigator.clipboard.writeText(code);
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}

	let pasted = $state('');
	let pasteError = $state(false);
	function importCode() {
		const loadout = loadoutFromCode(pasted);
		pasteError = !loadout;
		if (!loadout) return;
		calc = withLoadout(calc, loadout);
		selectedId = null;
		pasted = '';
	}
</script>

<div class="profiles">
	<div class="row">
		<select
			aria-label="Saved profiles"
			value={selectedId ?? ''}
			disabled={!profiles.length}
			onchange={(e) => load(e.currentTarget.value)}
		>
			<option value="" disabled>{profiles.length ? 'Load a profile…' : 'No saved profiles'}</option>
			{#each profiles as p (p.id)}
				<option value={p.id}>{p.name}</option>
			{/each}
		</select>
		<Button variant="ghost" size="sm" disabled={!selected} onclick={remove}>Delete</Button>
	</div>
	{#if modified}<p class="muted">Changed since loaded.</p>{/if}

	<form class="row" onsubmit={(e) => (e.preventDefault(), save())}>
		<input type="text" placeholder="Profile name" aria-label="Profile name" bind:value={name} />
		<Button type="submit" variant="outline" size="sm">
			{profiles.some((p) => p.name === name.trim()) ? 'Overwrite' : 'Save'}
		</Button>
	</form>

	<div class="row">
		<code class="code" title="Build code: class, talents, weapons and active buffs">{code}</code>
		<Button variant="outline" size="sm" onclick={copyCode}>{copied ? 'Copied' : 'Copy code'}</Button>
	</div>
	<form class="row" onsubmit={(e) => (e.preventDefault(), importCode())}>
		<input
			type="text"
			placeholder="Paste a build code"
			aria-label="Build code"
			aria-invalid={pasteError}
			bind:value={pasted}
			oninput={() => (pasteError = false)}
		/>
		<Button type="submit" variant="outline" size="sm" disabled={!pasted.trim()}>Load</Button>
	</form>
	{#if pasteError}<p class="error">That isn't a build code.</p>{/if}
</div>

<style>
	.profiles {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		font-size: 0.875rem;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.row > select,
	.row > input,
	.code {
		flex: 1;
		min-width: 0;
	}
	.code {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.75rem;
		color: var(--muted-foreground);
		user-select: all;
	}
	input[aria-invalid='true'] {
		border-color: oklch(0.65 0.2 25);
	}
	p {
		margin: 0;
		font-size: 0.8125rem;
	}
	.muted {
		color: var(--muted-foreground);
	}
	.error {
		color: oklch(0.65 0.2 25);
	}
</style>
