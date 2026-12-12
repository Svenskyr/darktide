<script lang="ts">
	import { chainDamage, weaponAttackList, type ChainHit, type HitZoneChoice, type WeaponAttack } from '#lib/breakpoints.js';
	import { resolveBuild } from '#lib/buffs.js';
	import { archetypeName } from '#lib/archetypes.js';
	import {
		MAX_CHAIN,
		addToChain,
		buildSelection,
		hitScenario,
		pruneSetups,
		setupOf,
		type CalculatorState,
		type Setup
	} from '#lib/calculator-state.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { displayName, type enemyGroups } from '#lib/enemy-groups.js';
	import { weaponFamily } from '#lib/weapon-stats.js';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
	import XIcon from '@lucide/svelte/icons/x';

	let {
		calc = $bindable(),
		attacks,
		groups
	}: {
		calc: CalculatorState;
		/** The current weapon's attacks, to add from. */
		attacks: WeaponAttack[];
		groups: ReturnType<typeof enemyGroups>;
	} = $props();

	const attackKey = (a: { action: string; special?: boolean }) => a.action + (a.special ? ':special' : '');

	// The hit to add: the current weapon's attack, zone and crit.
	let addKey = $state('');
	let addZone = $state<HitZoneChoice>('head');
	let addCrit = $state(false);
	const addAttack = $derived(attacks.find((a) => attackKey(a) === addKey) ?? attacks[0]);

	function add() {
		if (!addAttack) return;
		calc = addToChain(calc, { action: addAttack.action, special: addAttack.special, zone: addZone, crit: addCrit });
	}

	/** Each chain entry with its setup's build and attack worked out; one build per setup. */
	const entries = $derived.by(() => {
		const bySetup = new Map<number, { setup: Setup; build: ReturnType<typeof resolveBuild>; attacks: WeaponAttack[] }>();
		return calc.chain.map((entry) => {
			let s = bySetup.get(entry.setup);
			if (!s) {
				const setup = calc.setups[entry.setup];
				const stats = Object.entries(setup.stats).map(([id, v]) => ({ id, value: v / 100 }));
				s = { setup, build: resolveBuild(buildSelection(setup)), attacks: weaponAttackList(setup.weapon, stats, { other: true }) };
				bySetup.set(entry.setup, s);
			}
			const attack = s.attacks.find((a) => attackKey(a) === attackKey(entry));
			const hit: ChainHit | undefined = attack && {
				attack,
				zone: entry.zone,
				crit: entry.crit,
				build: s.build,
				...hitScenario(s.setup, attack.attackType)
			};
			return { entry, setup: s.setup, attack, hit };
		});
	});

	/** The hits the maths can run, with their place in the chain. */
	const runnable = $derived(entries.flatMap((e, i) => (e.hit ? [{ i, hit: e.hit }] : [])));

	const rows = $derived(
		groups.map((g) => ({
			...g,
			results: g.enemies.map((enemy) => ({
				enemy,
				result: chainDamage(
					runnable.map((r) => r.hit),
					enemy,
					calc.difficulty
				)
			}))
		}))
	);

	const multipleSetups = $derived(calc.setups.length > 1);
	const setupName = (i: number) => String.fromCharCode(65 + i);

	function move(i: number, by: number) {
		const chain = [...calc.chain];
		const j = i + by;
		if (j < 0 || j >= chain.length) return;
		[chain[i], chain[j]] = [chain[j], chain[i]];
		calc.chain = chain;
	}

	const remove = (i: number) => (calc = pruneSetups({ ...calc, chain: calc.chain.filter((_, j) => j !== i) }));
	const clear = () => (calc = { ...calc, chain: [], setups: [] });
	/** Puts a hit's setup back in the editor, to change it and add more hits. */
	const load = (i: number) => (calc = { ...calc, ...setupOf(calc.setups[i]) });

	const pct = (v: number) => `${Math.round(v * 100)}%`;
	const num = (v: number, d = 1) => Number(v.toFixed(d)).toString();
</script>

<div class="add">
	<select aria-label="Attack to add" value={addAttack ? attackKey(addAttack) : ''} onchange={(e) => (addKey = e.currentTarget.value)}>
		{#each attacks as a (attackKey(a))}
			<option value={attackKey(a)}>{a.label}</option>
		{/each}
	</select>
	<select aria-label="Hit zone" bind:value={addZone}>
		<option value="body">Body</option>
		<option value="head">Head</option>
	</select>
	<label><input type="checkbox" bind:checked={addCrit} /> Crit</label>
	<Button size="sm" onclick={add} disabled={!addAttack || calc.chain.length >= MAX_CHAIN}>Add hit</Button>
	{#if calc.chain.length}
		<Button variant="ghost" size="sm" onclick={clear}>Clear chain</Button>
	{/if}
</div>
<p class="muted">
	Each hit keeps the build and target settings it was added with, so you can change talents, buffs or weapon between hits.
	Difficulty applies to the whole chain.
</p>

{#if calc.chain.length}
	<ol class="chain">
		{#each entries as { entry, setup, attack }, i (i)}
			<li class={{ broken: !attack }}>
				<span class="n">{i + 1}</span>
				<span class="what">
					{attack?.label ?? entry.action}
					<span class="muted">· {entry.zone}{entry.crit ? ' · crit' : ''}</span>
					{#if !attack}<span class="muted">(not supported)</span>{/if}
				</span>
				<span class="setup muted" title="{archetypeName(setup.archetype)}, {setup.tree.length} talents">
					{#if multipleSetups}<span class="tag">Setup {setupName(entry.setup)}</span>{/if}
					{weaponFamily(setup.weapon)}
				</span>
				<span class="buttons">
					<button type="button" class="icon" title="Load this hit's setup" onclick={() => load(entry.setup)}>Load</button>
					<button type="button" class="icon" aria-label="Move up" disabled={i === 0} onclick={() => move(i, -1)}><ArrowUpIcon /></button>
					<button type="button" class="icon" aria-label="Move down" disabled={i === calc.chain.length - 1} onclick={() => move(i, 1)}>
						<ArrowDownIcon />
					</button>
					<button type="button" class="icon" aria-label="Remove" onclick={() => remove(i)}><XIcon /></button>
				</span>
			</li>
		{/each}
	</ol>

	<div class="scroll">
		<table>
			<thead>
				<tr>
					<th class="enemy">Enemy</th>
					<th>HP</th>
					{#each runnable as r (r.i)}
						<th title="{entries[r.i].attack?.label} · {entries[r.i].entry.zone}{entries[r.i].entry.crit ? ' · crit' : ''}">{r.i + 1}</th>
					{/each}
					<th>Result</th>
				</tr>
			</thead>
			{#each rows as g (g.id)}
				<tbody>
					<tr class="group"><th colspan={3 + runnable.length}>{g.label}</th></tr>
					{#each g.results as { enemy, result } (enemy.id)}
						<tr>
							<th class="enemy" scope="row">{displayName(enemy.id)}</th>
							<td class="hp">{num(result.maxHealth, 0)}</td>
							{#each runnable as r, k (r.i)}
								{@const step = result.steps[k]}
								{#if !step}
									<td class="after"></td>
								{:else if step.damage === undefined}
									<td class="none" title="No such hit zone">·</td>
								{:else}
									<td
										class={{ kill: result.killedAt === k + 1 }}
										title={step.instakill
											? `${num(step.damage)} damage, then Hyper-Critical kills`
											: `${num(step.damage)} damage → ${num(step.health, 0)} HP left`}
										style="--left: {step.health / result.maxHealth}"
									>
										{result.killedAt === k + 1 ? (step.instakill ? 'Kill†' : 'Kill') : pct(step.health / result.maxHealth)}
									</td>
								{/if}
							{/each}
							<td class={['result', { dead: result.killedAt }]}>
								{result.killedAt ? `Dead at ${result.killedAt}` : `${pct(1 - result.total / result.maxHealth)} left`}
							</td>
						</tr>
					{/each}
				</tbody>
			{/each}
		</table>
	</div>
	<p class="muted">Health left after each hit. Hover for the damage.</p>
{/if}

<style>
	.add {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.875rem;
	}
	.chain {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.25rem;
		font-size: 0.875rem;
	}
	.chain li {
		display: grid;
		grid-template-columns: 1.5rem 1fr auto auto;
		align-items: center;
		gap: 0.5rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		padding: 0.25rem 0.5rem;
	}
	.chain li.broken {
		opacity: 0.6;
	}
	.n {
		font-variant-numeric: tabular-nums;
		color: var(--muted-foreground);
		text-align: right;
	}
	.tag {
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		padding: 0 0.25rem;
		margin-right: 0.25rem;
		font-size: 0.6875rem;
	}
	.buttons {
		display: flex;
		gap: 0.125rem;
	}
	.icon {
		display: inline-flex;
		align-items: center;
		background: none;
		border: none;
		border-radius: var(--radius-sm);
		padding: 0.125rem 0.25rem;
		cursor: pointer;
		color: var(--muted-foreground);
		font: inherit;
		font-size: 0.75rem;
	}
	.icon:hover:not(:disabled) {
		background: var(--accent);
		color: var(--foreground);
	}
	.icon:disabled {
		opacity: 0.3;
		cursor: default;
	}
	.icon :global(svg) {
		width: 0.875rem;
		height: 0.875rem;
	}
	.scroll {
		overflow: auto;
		max-height: 70vh;
	}
	table {
		border-collapse: collapse;
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.125rem 0.5rem;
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
	.enemy {
		text-align: left;
		font-weight: 400;
		position: sticky;
		left: 0;
		background: var(--background);
	}
	.hp,
	.after,
	.none {
		color: var(--muted-foreground);
	}
	.group th {
		text-align: left;
		font-weight: 600;
		padding-top: 0.75rem;
		border-bottom: 1px solid var(--border);
	}
	/* Health left, as a bar behind the number. */
	td[style] {
		background: linear-gradient(to right, oklch(0.65 0.15 25 / 0.25) calc(var(--left) * 100%), transparent 0);
	}
	td.kill {
		background: oklch(0.72 0.17 150 / 0.55);
		font-weight: 600;
	}
	.result {
		text-align: left;
		color: var(--muted-foreground);
	}
	.result.dead {
		color: var(--foreground);
		font-weight: 500;
	}
	.muted {
		color: var(--muted-foreground);
		font-size: 0.75rem;
		margin: 0;
	}
</style>
