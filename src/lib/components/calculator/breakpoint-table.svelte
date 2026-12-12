<script lang="ts">
	import {
		ARMOR_NAMES,
		attackHit,
		type BuildStats,
		type Hit,
		type HitOptions,
		type HitZoneChoice,
		type WeaponAttack
	} from '#lib/breakpoints.js';
	import type { Enemy } from '#lib/enemies.js';
	import { displayName, type enemyGroups } from '#lib/enemy-groups.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';

	let {
		attacks,
		build,
		groups,
		options,
		crit = $bindable(false),
		onadd
	}: {
		attacks: WeaponAttack[];
		build: BuildStats;
		/** The enemies to list, by group (enemyGroups). */
		groups: ReturnType<typeof enemyGroups>;
		/** Adds the inspected hit to the chain. */
		onadd?: (hit: { attack: WeaponAttack; zone: HitZoneChoice; crit: boolean }) => void;
		/** Everything but the enemy and zone. */
		options: Omit<HitOptions, 'enemy' | 'zone' | 'build' | 'crit'>;
		/** Whether every hit crits. */
		crit?: boolean;
	} = $props();

	/** Which hit zones get columns; at least one. */
	let zones = $state<HitZoneChoice[]>(['body', 'head']);
	const ZONE_NAMES: Record<HitZoneChoice, string> = { body: 'Body', head: 'Head' };

	// Distance only counts for ranged attacks: a bayonet is always at close range.
	const hit = (attack: WeaponAttack, enemy: Enemy, zone: HitZoneChoice) =>
		attackHit(attack, { ...options, crit, distance: attack.attackType === 'ranged' ? options.distance : 0, build, enemy, zone });

	/** Whether Hyper-Critical can change a cell: a crit with the talent and a melee attack. */
	const instakillPossible = $derived(
		crit && !!build.keywords?.has('melee_crit_instakill') && attacks.some((a) => a.attackType === 'melee')
	);

	/** Shading by hits to kill: one-shots stand out. */
	const tier = (hits: number) => (hits === 1 ? 't1' : hits === 2 ? 't2' : hits === 3 ? 't3' : hits <= 5 ? 't4' : 't5');
	const show = (hits: number) => (Number.isFinite(hits) ? String(hits) : '—');
	const num = (v: number, d = 1) => Number(v.toFixed(d)).toString();
	const armorName = (a: string) => ARMOR_NAMES[a as keyof typeof ARMOR_NAMES] ?? a.replace(/_/g, ' ');

	let detail = $state<{ attack: WeaponAttack; enemy: Enemy; zone: HitZoneChoice; hit: Hit } | null>(null);
	let open = $state(false);
	function inspect(attack: WeaponAttack, enemy: Enemy, zone: HitZoneChoice, h: Hit) {
		detail = { attack, enemy, zone, hit: h };
		open = true;
	}
</script>

<div class="controls">
	<ToggleGroup.Root
		type="multiple"
		bind:value={() => zones, (v) => v.length && (zones = (['body', 'head'] as const).filter((z) => v.includes(z)))}
		aria-label="Hit zones"
	>
		<ToggleGroup.Item value="body">Body</ToggleGroup.Item>
		<ToggleGroup.Item value="head">Head</ToggleGroup.Item>
	</ToggleGroup.Root>
	<ToggleGroup.Root type="multiple" bind:value={() => (crit ? ['crit'] : []), (v) => (crit = v.includes('crit'))}>
		<ToggleGroup.Item value="crit" aria-label="Critical hits">Crit</ToggleGroup.Item>
	</ToggleGroup.Root>
</div>

<div class="scroll">
	<table>
		<thead>
			<tr>
				<th rowspan="2" class="enemy">Enemy</th>
				<th rowspan="2" title="Max health on this difficulty">HP</th>
				{#each attacks as a (a.action + (a.special ? ':s' : ''))}
					<th colspan={zones.length} title={a.profileName}>{a.label}</th>
				{/each}
			</tr>
			<tr>
				{#each attacks as a (a.action + (a.special ? ':s' : ''))}
					{#each zones as zone (zone)}
						<th class="zone">{ZONE_NAMES[zone]}</th>
					{/each}
				{/each}
			</tr>
		</thead>
		{#each groups as g (g.id)}
			<tbody>
				<tr class="group"><th colspan={2 + attacks.length * zones.length}>{g.label}</th></tr>
				{#each g.enemies as enemy (enemy.id)}
					{@const first = hit(attacks[0], enemy, 'body')}
					<tr>
						<th class="enemy" scope="row">{displayName(enemy.id)}</th>
						<td class="hp">{first ? num(first.health, 0) : ''}</td>
						{#each attacks as a (a.action + (a.special ? ':s' : ''))}
							{#each zones as zone (zone)}
								{@const h = hit(a, enemy, zone)}
								{#if h}
									<td class="cell {tier(h.hits)}">
										<button
											type="button"
											onclick={() => inspect(a, enemy, zone, h)}
											title="{num(h.result.damage)} damage · {armorName(h.result.armorType)}{h.result.isWeakspot ? ' weakspot' : ''} · {h.result.efficiency}{h.instakill
												? ' · Hyper-Critical kills on the last hit'
												: ''}"
										>
											{show(h.hits)}{#if h.instakill}<span class="instakill">†</span>{/if}
										</button>
									</td>
								{:else}
									<td class="cell none">·</td>
								{/if}
							{/each}
						{/each}
					</tr>
				{/each}
			</tbody>
		{/each}
	</table>
</div>
<p class="muted">
	Hits to kill from full health. Hover for damage and armour; click for the full calculation.
	{#if instakillPossible}† Hyper-Critical kills on the last hit.{/if}
</p>

<Dialog.Root bind:open>
	<Dialog.Content class="steps-dialog">
		{#if detail}
			{@const r = detail.hit.result}
			<Dialog.Header>
				<Dialog.Title>{detail.attack.label} → {displayName(detail.enemy.id)} ({detail.zone})</Dialog.Title>
				<Dialog.Description>
					{num(r.damage, 2)} damage · {armorName(r.armorType)}{r.isWeakspot ? ', weakspot' : ''} · {show(detail.hit.hits)} hits
					to kill {num(detail.hit.health, 0)} HP{detail.hit.instakill ? ', the last by Hyper-Critical' : ''}
				</Dialog.Description>
			</Dialog.Header>
			<div class="steps-scroll">
				<table class="steps">
					<thead>
						<tr><th>Step</th><th>Value</th><th>Damage</th></tr>
					</thead>
					<tbody>
						{#each r.steps as s, i (i)}
							<tr title={s.source}>
								<td>{s.step}</td>
								<td>{num(s.value, 4)}</td>
								<td>{s.damage === undefined ? '' : num(s.damage, 2)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if Object.keys(r.terms).length}
					<h4>Buff terms</h4>
					<ul class="terms">
						{#each Object.entries(r.terms) as [k, v] (k)}
							<li><code>{k}</code> {v > 0 ? '+' : ''}{num(v * 100, 1)}%</li>
						{/each}
					</ul>
				{/if}
			</div>
			{#if onadd}
				{@const d = detail}
				<Dialog.Footer>
					<Button
						size="sm"
						onclick={() => {
							onadd({ attack: d.attack, zone: d.zone, crit });
							open = false;
						}}
					>
						Add to chain
					</Button>
				</Dialog.Footer>
			{/if}
		{/if}
	</Dialog.Content>
</Dialog.Root>

<style>
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.5rem;
		font-size: 0.875rem;
	}
	.scroll {
		overflow: auto;
		max-height: 75vh;
	}
	table {
		border-collapse: collapse;
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.125rem 0.375rem;
		text-align: center;
		white-space: nowrap;
	}
	thead th {
		position: sticky;
		top: 0;
		background: var(--background);
		font-weight: 500;
		z-index: 1;
	}
	thead tr:nth-child(2) th {
		top: 1.5rem;
	}
	.zone {
		color: var(--muted-foreground);
		font-size: 0.6875rem;
		font-weight: 400;
	}
	.enemy {
		text-align: left;
		font-weight: 400;
		position: sticky;
		left: 0;
		background: var(--background);
	}
	.hp {
		color: var(--muted-foreground);
		text-align: right;
	}
	.group th {
		text-align: left;
		font-weight: 600;
		padding-top: 0.75rem;
		border-bottom: 1px solid var(--border);
	}
	.cell {
		padding: 1px;
	}
	.cell button {
		width: 100%;
		min-width: 2rem;
		border: none;
		border-radius: var(--radius-sm);
		padding: 0.125rem 0.25rem;
		font: inherit;
		cursor: pointer;
		background: transparent;
		color: inherit;
	}
	.t1 button {
		background: oklch(0.72 0.17 150 / 0.55);
		font-weight: 600;
	}
	.t2 button {
		background: oklch(0.78 0.14 130 / 0.4);
	}
	.t3 button {
		background: oklch(0.83 0.12 95 / 0.35);
	}
	.t4 button {
		background: oklch(0.8 0.1 60 / 0.25);
	}
	.t5 button {
		color: var(--muted-foreground);
	}
	.none {
		color: var(--muted-foreground);
	}
	.instakill {
		font-size: 0.6875rem;
		vertical-align: super;
		line-height: 0;
	}
	.muted {
		color: var(--muted-foreground);
		font-size: 0.75rem;
		margin: 0.5rem 0 0;
	}
	:global(.steps-dialog) {
		max-width: 36rem;
	}
	.steps-scroll {
		max-height: 60vh;
		overflow: auto;
	}
	.steps {
		width: 100%;
	}
	.steps td:first-child,
	.steps th:first-child {
		text-align: left;
	}
	.steps td,
	.steps th {
		text-align: right;
		border-bottom: 1px solid var(--border);
	}
	.terms {
		list-style: none;
		padding: 0;
		margin: 0;
		font-size: 0.8125rem;
	}
	h4 {
		margin: 0.75rem 0 0.25rem;
		font-size: 0.875rem;
	}
</style>
