<script lang="ts">
	import { BLESSINGS, PERKS, blessingName, markBlessings, slotPerks } from '#lib/buffs.js';
	import {
		CALCULATOR_MARKS,
		MAX_BLESSINGS,
		MAX_PERKS,
		weaponSlot,
		withWeapon,
		type CalculatorState
	} from '#lib/calculator-state.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import { STAT_CAP, statName, weaponFamily, weaponMark, weaponStatIds } from '#lib/weapon-stats.js';

	let { calc = $bindable() }: { calc: CalculatorState } = $props();

	const RANKS = ['I', 'II', 'III', 'IV'];

	// Grouped by slot, then by name without the mark, as the armoury lists them.
	const MARKS = CALCULATOR_MARKS.map((m) => ({ mark: m, family: weaponFamily(m), version: weaponMark(m), slot: weaponSlot(m) })).sort(
		(a, b) => a.family.localeCompare(b.family) || a.mark.localeCompare(b.mark)
	);
	const GROUPS = [
		{ slot: 'melee', label: 'Melee', marks: MARKS.filter((m) => m.slot === 'melee') },
		{ slot: 'ranged', label: 'Ranged', marks: MARKS.filter((m) => m.slot === 'ranged') }
	];

	const statIds = $derived(weaponStatIds(calc.weapon) ?? []);
	const perks = $derived(slotPerks(weaponSlot(calc.weapon)));
	const blessings = $derived(
		markBlessings(calc.weapon).sort(([a], [b]) => blessingName(a).localeCompare(blessingName(b)))
	);

	/** Perks and blessings not already taken in another slot. */
	const freePerks = (i: number) => perks.filter(([id]) => !calc.perks.some((p, j) => j !== i && p.id === id));
	const freeBlessings = (i: number) => blessings.filter(([id]) => !calc.blessings.some((b, j) => j !== i && b.id === id));

	function setPerk(i: number, id: string) {
		const next = [...calc.perks];
		if (id) next[i] = { id, tier: next[i]?.tier ?? 4 };
		else next.splice(i, 1);
		calc.perks = next.filter(Boolean);
	}

	function setBlessing(i: number, id: string) {
		const next = [...calc.blessings];
		if (id) next[i] = { id, rank: next[i]?.rank ?? 4 };
		else next.splice(i, 1);
		calc.blessings = next.filter(Boolean);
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
	<select
		aria-label="Weapon"
		value={calc.weapon}
		onchange={(e) => (calc = withWeapon(calc, e.currentTarget.value))}
	>
		{#each GROUPS as group (group.slot)}
			<optgroup label={group.label}>
				{#each group.marks as m (m.mark)}
					<option value={m.mark}>{m.family}{m.version ? ` (${m.version})` : ''}</option>
				{/each}
			</optgroup>
		{/each}
	</select>

	<div class="stats">
		{#each statIds as id (id)}
			<span class="stat-name">{statName(id)}</span>
			<Slider
				aria-label={statName(id)}
				min={0}
				max={STAT_CAP}
				step={1}
				bind:value={() => [calc.stats[id] ?? STAT_CAP], (v) => (calc.stats[id] = v[0])}
			/>
			<span class="value">{calc.stats[id] ?? STAT_CAP}%</span>
		{/each}
	</div>

	<fieldset>
		<legend>Perks</legend>
		{#each Array.from({ length: MAX_PERKS }, (_, i) => i) as i (i)}
			{@const perk = calc.perks[i]}
			{#if i <= calc.perks.length}
				<div class="pick">
					<select aria-label="Perk {i + 1}" value={perk?.id ?? ''} onchange={(e) => setPerk(i, e.currentTarget.value)}>
						<option value="">None</option>
						{#each freePerks(i) as [id, p] (id)}
							<option value={id}>{p.name}</option>
						{/each}
					</select>
					{#if perk}
						<select
							aria-label="Perk {i + 1} tier"
							value={perk.tier}
							onchange={(e) => (calc.perks[i].tier = Number(e.currentTarget.value))}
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
			{@const blessing = calc.blessings[i]}
			{#if i <= calc.blessings.length}
				<div class="pick">
					<select
						aria-label="Blessing {i + 1}"
						value={blessing?.id ?? ''}
						onchange={(e) => setBlessing(i, e.currentTarget.value)}
					>
						<option value="">None</option>
						{#each freeBlessings(i) as [id] (id)}
							<option value={id}>{blessingName(id)}{BLESSINGS[id].nameGuessed ? '*' : ''}</option>
						{/each}
					</select>
					{#if blessing}
						<select
							aria-label="Blessing {i + 1} rank"
							value={blessing.rank}
							onchange={(e) => (calc.blessings[i].rank = Number(e.currentTarget.value))}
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
	.pick select:only-child {
		grid-column: 1 / -1;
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
