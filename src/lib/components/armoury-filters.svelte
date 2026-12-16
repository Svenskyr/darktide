<script lang="ts">
	import { openMaxRange, ruleId, type CurioRule, type Filters, type SpreadRule } from '#lib/armoury-filters.js';
	import { CURIO_BLESSINGS, curioBlessing, formatCurioAmount } from '#lib/curios.js';
	import { WEAPONS as PLAYER_WEAPONS } from '#lib/data/weapons.js';
	import { RECOMMENDED_SPREADS } from '#lib/recommended-spreads.js';
	import {
		DUMP_MAX,
		STAT_CAP,
		STAT_NAMES_SORTED,
		statName,
		weaponFamily,
		weaponMark,
		weaponStatIds
	} from '#lib/weapon-stats.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import XIcon from '@lucide/svelte/icons/x';

	let { filters = $bindable() }: { filters: Filters } = $props();

	// Grouped by name without the mark, as the armoury lists them, then marks in
	// template order. Only those in data/weapons.ts: the armoury never sells bots'
	// weapons or unimplemented ones.
	const WEAPONS = Object.keys(PLAYER_WEAPONS)
		.map((t) => ({ template: t, family: weaponFamily(t), mark: weaponMark(t) }))
		.sort((a, b) => a.family.localeCompare(b.family) || a.template.localeCompare(b.template));
	const hasRecommendations = Object.values(RECOMMENDED_SPREADS).some((s) => s.length > 0);

	function addCurioRule() {
		const b = CURIO_BLESSINGS[0];
		filters.curios.push({ id: ruleId(), blessing: b.id, min: b.range[1] });
	}

	function setBlessing(rule: CurioRule, id: string) {
		const b = curioBlessing(id);
		rule.blessing = id;
		if (b) rule.min = Math.min(Math.max(rule.min, b.range[0]), b.range[1]);
	}

	/** A custom spread for a weapon, open as far as a full split allows. */
	function spreadRule(weapon: string): SpreadRule {
		const max = Object.fromEntries((weaponStatIds(weapon) ?? []).map((s) => [s, openMaxRange()]));
		return { id: ruleId(), weapon, max };
	}

	function addSpread() {
		filters.weapons.spreads.push(spreadRule(WEAPONS[0].template));
		filters.weapons.custom = true;
	}

	function removeSpread(i: number) {
		filters.weapons.spreads.splice(i, 1);
		if (!filters.weapons.spreads.length) filters.weapons.custom = false;
	}

	function toggleDump(stat: string, on: boolean) {
		const dumps = filters.weapons.dumps.filter((d) => d !== stat);
		filters.weapons.dumps = on ? [...dumps, stat].sort() : dumps;
	}

	const rangeText = ([lo, hi]: number[]) => (lo === hi ? `${lo}` : `${lo}–${hi}`);
</script>

<div class="filters">
	<section class="group">
		<header>
			<h4>Curios</h4>
			<p class="muted">Show curios whose blessing is at least as strong as any of these.</p>
		</header>
		{#each filters.curios as rule, i (rule.id)}
			{@const b = curioBlessing(rule.blessing)}
			<div class="rule">
				<select
					aria-label="Blessing"
					value={rule.blessing}
					onchange={(e) => setBlessing(rule, e.currentTarget.value)}
				>
					{#each CURIO_BLESSINGS as option (option.id)}
						<option value={option.id}>{option.name}</option>
					{/each}
				</select>
				{#if b && b.range[0] < b.range[1]}
					<Slider
						aria-label="Minimum amount"
						min={b.range[0]}
						max={b.range[1]}
						step={1}
						bind:value={() => [rule.min], (v) => (rule.min = v[0])}
					/>
				{/if}
				<span class="amount">{b ? formatCurioAmount(b, rule.min) : ''}</span>
				<Button variant="ghost" size="icon" aria-label="Remove filter" onclick={() => filters.curios.splice(i, 1)}>
					<XIcon />
				</Button>
			</div>
		{/each}
		<div>
			<Button variant="outline" size="sm" onclick={addCurioRule}>
				<PlusIcon data-icon="inline-start" />Add curio filter
			</Button>
		</div>
	</section>

	<section class="group">
		<header>
			<h4>Weapons</h4>
			<p class="muted">
				Show weapons that top out at a full split ({STAT_CAP}/{STAT_CAP}/{STAT_CAP}/{STAT_CAP}/{DUMP_MAX})
				with one of these stats at {DUMP_MAX}.
			</p>
		</header>
		<div class="dumps">
			<div class="checks">
				<label
					title={hasRecommendations
						? `Each weapon's recommended spread, or any full split with Mobility at ${DUMP_MAX}`
						: 'No weapon has a recommended spread yet'}
				>
					<input type="checkbox" bind:checked={filters.weapons.recommended} />
					Recommended
				</label>
				<label>
					<input type="checkbox" bind:checked={filters.weapons.any} />
					Any
				</label>
				<label title={filters.weapons.spreads.length ? undefined : 'Add a custom spread below first'}>
					<input type="checkbox" bind:checked={filters.weapons.custom} disabled={!filters.weapons.spreads.length} />
					Custom
				</label>
			</div>
			<div class="checks stat-checks">
				{#each STAT_NAMES_SORTED as stat (stat)}
					<label>
						<input
							type="checkbox"
							checked={filters.weapons.any || filters.weapons.dumps.includes(stat)}
							disabled={filters.weapons.any}
							onchange={(e) => toggleDump(stat, e.currentTarget.checked)}
						/>
						{stat}
					</label>
				{/each}
			</div>
		</div>

		<details class="custom" open={filters.weapons.spreads.length > 0}>
			<summary>Custom spreads ({filters.weapons.spreads.length})</summary>
			<p class="muted">
				Your preferred maxes for weapons that want something other than a full split, such as a 72/68
				split. Tick Custom to show weapons that match one.
			</p>
			{#each filters.weapons.spreads as rule, i (rule.id)}
				<div class="rule weapon-rule">
					<div class="rule-head">
						<select
							aria-label="Weapon"
							class="weapon-select"
							value={rule.weapon}
							onchange={(e) => (filters.weapons.spreads[i] = spreadRule(e.currentTarget.value))}
						>
							{#each WEAPONS as w (w.template)}
								<option value={w.template}>{w.family}{w.mark ? ` (${w.mark})` : ''}</option>
							{/each}
						</select>
						<Button
							variant="ghost"
							size="icon"
							aria-label="Remove filter"
							onclick={() => removeSpread(i)}
						>
							<XIcon />
						</Button>
					</div>
					<div class="spread">
						{#each Object.keys(rule.max) as stat (stat)}
							<span class="stat-name">{statName(stat)}</span>
							<Slider aria-label="{statName(stat)} max" min={DUMP_MAX} max={STAT_CAP} step={1} bind:value={rule.max[stat]} />
							<span class="range">{rangeText(rule.max[stat])}</span>
						{/each}
					</div>
				</div>
			{/each}
			<div>
				<Button variant="outline" size="sm" onclick={addSpread}>
					<PlusIcon data-icon="inline-start" />Add custom spread
				</Button>
			</div>
		</details>
	</section>
</div>

<style>
	.filters {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr));
		gap: 1.5rem;
	}
	.group {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		min-width: 0;
	}
	h4 {
		margin: 0;
		font-size: 0.875rem;
		font-weight: 600;
	}
	header p {
		margin: 0.25rem 0 0;
		font-size: 0.8125rem;
	}
	.rule {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.75rem;
	}
	.rule > :global(.ui-slider) {
		flex: 1 1 6rem;
	}
	.weapon-rule {
		flex-direction: column;
		align-items: stretch;
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
	}
	.rule-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.weapon-select {
		flex: 1 1 10rem;
		min-width: 0;
	}
	.amount {
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.spread {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 0.375rem 1rem;
		font-size: 0.8125rem;
	}
	.dumps {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 1.5rem;
	}
	.checks {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
		font-size: 0.875rem;
	}
	.checks label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		break-inside: avoid;
	}
	.stat-checks {
		display: block;
		columns: 9rem auto;
	}
	.stat-checks label + label {
		margin-top: 0.375rem;
	}
	input[type='checkbox'] {
		accent-color: var(--primary);
	}
	.custom > :not(summary) {
		margin-top: 0.75rem;
	}
	.custom p {
		margin-bottom: 0;
		font-size: 0.8125rem;
	}
	summary {
		cursor: pointer;
		font-size: 0.875rem;
		font-weight: 500;
	}
	.stat-name {
		white-space: nowrap;
	}
	.range {
		min-width: 3.25rem;
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	select {
		height: 2rem;
		padding-inline: 0.5rem;
		border: 1px solid var(--input);
		border-radius: var(--radius-md);
		background: var(--background);
		color: inherit;
		font: inherit;
		font-size: 0.875rem;
		box-shadow: var(--shadow-xs);
	}
	select:focus-visible {
		outline: none;
		border-color: var(--ring);
		box-shadow: 0 0 0 3px color-mix(in oklch, var(--ring) 50%, transparent);
	}
	.muted {
		color: var(--muted-foreground);
	}
</style>
