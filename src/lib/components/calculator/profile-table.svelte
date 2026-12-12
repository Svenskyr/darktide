<script lang="ts">
	import { ARMOR_NAMES, ARMOR_TYPES, profileSummary, type BuildStats, type WeaponAttack } from '#lib/breakpoints.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';

	let { attacks, build }: { attacks: WeaponAttack[]; build: BuildStats } = $props();

	/** Which hits the armour columns show: crits can carry their own modifiers (crit_mod). */
	let hit = $state<'normal' | 'crit'>('normal');
	const crit = $derived(hit === 'crit');

	const rows = $derived(attacks.map((attack) => ({ attack, summary: profileSummary(attack, build) })));

	const num = (v: number, digits = 2) => (Number.isFinite(v) ? Number(v.toFixed(digits)).toString() : '∞');
	/** Power distribution: values below 2 are fractions the game scales up (x250 attack, x50 impact). */
	const power = (v: number, type: 'attack' | 'impact') => num(v > 0 && v < 2 ? v * (type === 'attack' ? 250 : 50) : v, 0);
</script>

<div class="controls">
	<ToggleGroup.Root type="single" bind:value={() => hit, (v) => v && (hit = v as 'normal' | 'crit')} aria-label="Armour modifiers for">
		<ToggleGroup.Item value="normal">Normal</ToggleGroup.Item>
		<ToggleGroup.Item value="crit">Crit</ToggleGroup.Item>
	</ToggleGroup.Root>
	<span class="muted">armour damage modifiers</span>
</div>

<div class="scroll">
	<table>
		<thead>
			<tr>
				<th rowspan="2">Attack</th>
				<th colspan="2">Power</th>
				<th colspan="2">Cleave</th>
				<th colspan={ARMOR_TYPES.length}>Armour damage modifier{crit ? ' (crit)' : ''}</th>
				<th
					rowspan="2"
					title="How much a crit adds through the boost curve, like finesse does for weakspots (0 to 1). Separate from the crit armour modifiers."
					>Crit boost</th
				>
				<th
					rowspan="2"
					title="The chance the attack crits: class base, plus crit chance from talents, blessings and perks, plus the weapon's own bonus for the action."
					>Crit chance</th
				>
			</tr>
			<tr>
				<th title="Attack power">Atk</th>
				<th title="Impact power">Imp</th>
				<th title="Max hit mass for damage">Atk</th>
				<th title="Max hit mass for stagger">Imp</th>
				{#each ARMOR_TYPES as armor (armor)}
					<th>{ARMOR_NAMES[armor]}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as { attack, summary: s } (attack.action + (attack.special ? ':special' : ''))}
				<tr>
					<th scope="row" title={attack.profileName}>
						{attack.label}
						{#if attack.pellets}<span class="muted">per pellet</span>{/if}
					</th>
					<td>
						{power(s.power.attack, 'attack')}{#if s.power.far}<span class="far">→{power(s.power.far.attack, 'attack')}</span>{/if}
					</td>
					<td>
						{power(s.power.impact, 'impact')}{#if s.power.far}<span class="far">→{power(s.power.far.impact, 'impact')}</span>{/if}
					</td>
					<td>{num(s.cleave.attack)}</td>
					<td>{num(s.cleave.impact)}</td>
					{#each ARMOR_TYPES as armor (armor)}
						{@const adm = s.adm[armor]}
						{@const near = crit ? adm.crit : adm.near}
						{@const far = crit ? adm.critFar : adm.far}
						<td
							class={{ weak: near < 0.5, changed: crit && Math.abs(adm.crit - adm.near) > 1e-9 }}
							title="Normal: {num(adm.near)}{adm.far !== undefined ? `→${num(adm.far)}` : ''} · Crit: {num(adm.crit)}{adm.critFar !== undefined ? `→${num(adm.critFar)}` : ''} · Finesse boost on weakspot: {num(s.finesseBoost[armor])}"
						>
							{num(near)}{#if far !== undefined && far !== near}<span class="far">→{num(far)}</span>{/if}
						</td>
					{/each}
					<td>{num(s.critBoost)}</td>
					<td title={s.critChance.forced ? `${s.critChance.forced === 'guaranteed' ? 'Guaranteed' : 'Prevented'} by an active buff` : undefined}>
						{num(s.critChance.chance * 100, 1)}%{#if s.critChance.forced}*{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
{#if rows.some((r) => r.summary.ranges)}
	{@const r = rows.find((r) => r.summary.ranges)!.summary.ranges!}
	<p class="muted">Ranged values go from close ({num(r.min, 1)} m) → far ({num(r.max, 1)} m).</p>
{/if}

<style>
	.scroll {
		overflow-x: auto;
	}
	table {
		border-collapse: collapse;
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
		width: 100%;
	}
	th,
	td {
		padding: 0.25rem 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: right;
		white-space: nowrap;
	}
	thead th {
		font-weight: 500;
		color: var(--muted-foreground);
		text-align: center;
	}
	tbody th {
		text-align: left;
		font-weight: 500;
	}
	.far {
		color: var(--muted-foreground);
	}
	.weak {
		color: var(--muted-foreground);
	}
	/* A crit modifier that differs from the normal one. */
	.changed {
		color: var(--foreground);
		font-weight: 600;
		background: oklch(0.8 0.12 85 / 0.25);
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.5rem;
	}
	.controls .muted {
		margin: 0;
	}
	.muted {
		color: var(--muted-foreground);
		font-size: 0.75rem;
		font-weight: 400;
		margin: 0.25rem 0 0;
	}
	tbody th .muted {
		margin-left: 0.25rem;
	}
</style>
