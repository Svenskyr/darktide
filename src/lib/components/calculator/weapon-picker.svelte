<script lang="ts">
	import { BLESSINGS, PERKS, blessingName, markBlessings, slotPerks } from '#lib/buffs.js';
	import {
		CALCULATOR_MARKS,
		MAX_BLESSINGS,
		MAX_PERKS,
		SLOT_NAMES,
		weaponSlot,
		withMark,
		type WeaponLoadout,
		type WeaponSlot
	} from '#lib/calculator-state.js';
	import SearchSelect, { type SearchOption } from '#lib/components/search-select.svelte';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import { canEquip } from '#lib/weapon-classes.js';
	import { STAT_CAP, statName, weaponFamily, weaponMark, weaponStatIds } from '#lib/weapon-stats.js';

	let {
		weapon = $bindable(),
		slot,
		archetype
	}: {
		weapon: WeaponLoadout;
		slot: WeaponSlot;
		/** The class, for which weapons are offered. */
		archetype: string;
	} = $props();

	const RANKS = ['I', 'II', 'III', 'IV'];

	// By name without the mark and then mark, as the armoury lists them.
	const MARKS = CALCULATOR_MARKS.map((m) => ({ mark: m, family: weaponFamily(m), version: weaponMark(m), slot: weaponSlot(m) })).sort(
		(a, b) => a.family.localeCompare(b.family) || a.mark.localeCompare(b.mark)
	);

	// The slot's weapons the class can equip, and the chosen one even if it
	// can't: a shared or saved build can hold another class's weapon.
	const weapons = $derived<SearchOption[]>(
		MARKS.filter((m) => m.slot === slot && (canEquip(archetype, m.mark) || m.mark === weapon.weapon)).map((m) => ({
			value: m.mark,
			label: `${m.family}${m.version ? ` (${m.version})` : ''}`
		}))
	);

	const statIds = $derived(weaponStatIds(weapon.weapon) ?? []);
	const perks = $derived(slotPerks(slot));
	const blessings = $derived(
		markBlessings(weapon.weapon).sort(([a], [b]) => blessingName(a).localeCompare(blessingName(b)))
	);

	/** Perks and blessings not already taken in another slot. */
	const freePerks = (i: number): SearchOption[] =>
		perks
			.filter(([id]) => !weapon.perks.some((p, j) => j !== i && p.id === id))
			.map(([id, p]) => ({ value: id, label: p.name }));
	const freeBlessings = (i: number): SearchOption[] =>
		blessings
			.filter(([id]) => !weapon.blessings.some((b, j) => j !== i && b.id === id))
			.map(([id]) => ({ value: id, label: `${blessingName(id)}${BLESSINGS[id].nameGuessed ? '*' : ''}` }));

	function setPerk(i: number, id: string) {
		const next = [...weapon.perks];
		if (id) next[i] = { id, tier: next[i]?.tier ?? 4 };
		else next.splice(i, 1);
		weapon.perks = next.filter(Boolean);
	}

	function setBlessing(i: number, id: string) {
		const next = [...weapon.blessings];
		if (id) next[i] = { id, rank: next[i]?.rank ?? 4 };
		else next.splice(i, 1);
		weapon.blessings = next.filter(Boolean);
	}

	/** A blessing's values at a rank, from what its description quotes: "+4% damage, 5 stacks". */
	function blessingValues(id: string, rank: number) {
		const values = BLESSINGS[id]?.formatValues ?? {};
		return Object.entries(values)
			.map(([k, v]) => (v[rank - 1] ? `${k.replace(/_/g, ' ')} ${v[rank - 1]}` : ''))
			.filter(Boolean)
			.join(', ');
	}
</script>

<div class="weapon">
	<SearchSelect
		label="{SLOT_NAMES[slot]} weapon"
		value={weapon.weapon}
		options={weapons}
		onchange={(v) => (weapon = withMark(weapon, v))}
	/>

	<div class="stats">
		{#each statIds as id (id)}
			<span class="stat-name">{statName(id)}</span>
			<Slider
				aria-label="{SLOT_NAMES[slot]} {statName(id)}"
				min={0}
				max={STAT_CAP}
				step={1}
				bind:value={() => [weapon.stats[id] ?? STAT_CAP], (v) => (weapon.stats[id] = v[0])}
			/>
			<span class="value">{weapon.stats[id] ?? STAT_CAP}%</span>
		{/each}
	</div>

	<fieldset>
		<legend>Perks</legend>
		{#each Array.from({ length: MAX_PERKS }, (_, i) => i) as i (i)}
			{@const perk = weapon.perks[i]}
			{#if i <= weapon.perks.length}
				<div class="pick">
					<SearchSelect
						label="{SLOT_NAMES[slot]} perk {i + 1}"
						value={perk?.id ?? ''}
						options={freePerks(i)}
						none="None"
						onchange={(v) => setPerk(i, v)}
					/>
					{#if perk}
						<select
							aria-label="{SLOT_NAMES[slot]} perk {i + 1} tier"
							value={perk.tier}
							onchange={(e) => (weapon.perks[i].tier = Number(e.currentTarget.value))}
						>
							{#each PERKS[perk.id].tiers as tier, t (t)}
								<option value={t + 1}>{tier.value}</option>
							{/each}
						</select>
					{/if}
				</div>
			{/if}
		{/each}
	</fieldset>

	<fieldset>
		<legend>Blessings</legend>
		{#if !blessings.length}
			<p class="muted">No damage blessings for this weapon.</p>
		{/if}
		{#each Array.from({ length: blessings.length ? MAX_BLESSINGS : 0 }, (_, i) => i) as i (i)}
			{@const blessing = weapon.blessings[i]}
			{#if i <= weapon.blessings.length}
				<div class="pick">
					<SearchSelect
						label="{SLOT_NAMES[slot]} blessing {i + 1}"
						value={blessing?.id ?? ''}
						options={freeBlessings(i)}
						none="None"
						onchange={(v) => setBlessing(i, v)}
					/>
					{#if blessing}
						<select
							aria-label="{SLOT_NAMES[slot]} blessing {i + 1} rank"
							value={blessing.rank}
							onchange={(e) => (weapon.blessings[i].rank = Number(e.currentTarget.value))}
						>
							{#each RANKS as r, n (r)}
								<option value={n + 1}>{r}</option>
							{/each}
						</select>
					{/if}
				</div>
				{#if blessing}
					<p class="muted values">{blessingValues(blessing.id, blessing.rank)}</p>
				{/if}
			{/if}
		{/each}
		{#if blessings.some(([id]) => BLESSINGS[id].nameGuessed)}
			<p class="muted note">* Name inferred from another weapon's blessing with the same effect.</p>
		{/if}
	</fieldset>
</div>

<style>
	.weapon {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.stats {
		display: grid;
		grid-template-columns: minmax(6rem, auto) 1fr 2.75rem;
		align-items: center;
		gap: 0.25rem 0.75rem;
		font-size: 0.875rem;
	}
	.value {
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	fieldset {
		border: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
	}
	legend {
		font-weight: 500;
		font-size: 0.875rem;
		margin-bottom: 0.25rem;
	}
	.pick {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.375rem;
	}
	.pick > :only-child {
		grid-column: 1 / -1;
	}
	.pick {
		min-width: 0;
	}
	.muted {
		color: var(--muted-foreground);
		font-size: 0.75rem;
		margin: 0;
	}
	.values {
		margin-top: -0.125rem;
	}
</style>
