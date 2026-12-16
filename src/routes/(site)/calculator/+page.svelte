<script lang="ts">
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import { archetypeName } from '#lib/archetypes.js';
	import { weaponAttackList, type HitZoneChoice, type WeaponAttack } from '#lib/breakpoints.js';
	import { resolveBuild } from '#lib/buffs.js';
	import {
		SLOT_NAMES,
		STAGGER_LEVELS,
		WEAPON_SLOTS,
		addToChain,
		buildSelection,
		hitScenario,
		decodeState,
		defaultState,
		encodeState,
		setupOf,
		withArchetype,
		type StaggerLevel,
		type WeaponSlot
	} from '#lib/calculator-state.js';
	import BuildProfiles from '#lib/components/calculator/build-profiles.svelte';
	import BreakpointTable from '#lib/components/calculator/breakpoint-table.svelte';
	import BuffControls from '#lib/components/calculator/buff-controls.svelte';
	import HitChain from '#lib/components/calculator/hit-chain.svelte';
	import ProfileTable from '#lib/components/calculator/profile-table.svelte';
	import TalentPicker from '#lib/components/calculator/talent-picker.svelte';
	import WeaponPicker from '#lib/components/calculator/weapon-picker.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Slider } from '#lib/components/ui/slider/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import { DEFAULT_ENEMY_GROUPS, ENEMY_GROUPS, enemyGroups } from '#lib/enemy-groups.js';
	import { DIFFICULTIES } from '#lib/enemies.js';
	import { STAT_CAP } from '#lib/weapon-stats.js';
	import { BRITTLENESS_MAX_STACKS } from '#lib/damage.js';
	import { weaponFamily, weaponMark } from '#lib/weapon-stats.js';
	import { TREE_ARCHETYPES } from '#lib/talent-tree.js';

	let calc = $state(decodeState(page.url.searchParams.get('b')));

	// Keep the build in the URL, so it can be shared.
	$effect(() => {
		const encoded = encodeState(calc);
		const timer = setTimeout(() => {
			const url = new URL(page.url.href);
			url.searchParams.set('b', encoded);
			replaceState(url, {});
		}, 250);
		return () => clearTimeout(timer);
	});

	// The build with the weapon the results are for.
	const setup = $derived(setupOf(calc));
	const build = $derived(resolveBuild(buildSelection(setup)));
	const stats = $derived(Object.entries(setup.stats).map(([id, v]) => ({ id, value: v / 100 })));
	const attacks = $derived(weaponAttackList(setup.weapon, stats, { other: calc.otherAttacks }));
	const hasRanged = $derived(attacks.some((a) => a.attackType === 'ranged'));
	// The breakpoint table zeroes distance for melee attacks itself.
	const hitOptions = $derived({ difficulty: calc.difficulty, crit: calc.crit, ...hitScenario(setup, 'ranged') });

	// Which enemies both tables list.
	let shownGroups = $state(DEFAULT_ENEMY_GROUPS);
	let variants = $state(false);
	const groups = $derived(enemyGroups(shownGroups, variants));

	const addHit = (hit: { attack: WeaponAttack; zone: HitZoneChoice; crit: boolean }) =>
		(calc = addToChain(calc, { action: hit.attack.action, special: hit.attack.special, zone: hit.zone, crit: hit.crit }));

	const STAGGER_NAMES: Record<StaggerLevel, string> = { none: 'Not staggered', light: 'Light', medium: 'Medium', heavy: 'Heavy' };
	const statusKeys = ['burning', 'bleeding', 'electrocuted'] as const;

	let copied = $state(false);
	async function copyLink() {
		await navigator.clipboard.writeText(location.href);
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}

	const statsAtCap = $derived(Object.values(setup.stats).every((v) => v === STAT_CAP));
</script>

<svelte:head>
	<title>Damage calculator · Darktide</title>
</svelte:head>

<main class="calculator">
	<aside class="build">
		<section>
			<h2>Profiles</h2>
			<BuildProfiles bind:calc />
		</section>

		<section>
			<h2>Class</h2>
			<select aria-label="Class" value={calc.archetype} onchange={(e) => (calc = withArchetype(calc, e.currentTarget.value))}>
				{#each TREE_ARCHETYPES as a (a)}
					<option value={a}>{archetypeName(a)}</option>
				{/each}
			</select>
			<TalentPicker archetype={calc.archetype} bind:tree={calc.tree} />
		</section>

		<section>
			<h2>Weapons</h2>
			{#each WEAPON_SLOTS as slot (slot)}
				<div class="slot">
					<h3>{SLOT_NAMES[slot]} <span class="muted">{slot}</span></h3>
					<WeaponPicker {slot} archetype={calc.archetype} bind:weapon={calc.weapons[slot]} />
				</div>
			{/each}
		</section>

		<section>
			<h2>Active buffs</h2>
			<BuffControls options={build.options} bind:buffs={calc.buffs} />
		</section>

		<section>
			<h2>Target</h2>
			<div class="target">
				<label>
					Difficulty
					<select bind:value={calc.difficulty}>
						{#each DIFFICULTIES as d (d.name)}
							<option value={d.name}>{d.name.charAt(0).toUpperCase() + d.name.slice(1)}</option>
						{/each}
					</select>
				</label>
				<label>
					Stagger
					<select bind:value={calc.target.stagger}>
						{#each STAGGER_LEVELS as s (s)}
							<option value={s}>{STAGGER_NAMES[s]}</option>
						{/each}
					</select>
				</label>
				<div class="checks">
					{#each statusKeys as k (k)}
						<label><input type="checkbox" bind:checked={calc.target[k]} /> {k.charAt(0).toUpperCase() + k.slice(1)}</label>
					{/each}
					<label><input type="checkbox" bind:checked={calc.crit} /> Critical hits</label>
				</div>
				<div class="slider-row">
					<span>Brittleness</span>
					<Slider
						aria-label="Brittleness stacks"
						min={0}
						max={BRITTLENESS_MAX_STACKS}
						step={1}
						bind:value={() => [calc.target.brittleness], (v) => (calc.target.brittleness = v[0])}
					/>
					<span class="value">{calc.target.brittleness}</span>
				</div>
				{#if hasRanged}
					<div class="slider-row">
						<span>Distance</span>
						<Slider
							aria-label="Distance in metres"
							min={0}
							max={50}
							step={1}
							bind:value={() => [calc.distance], (v) => (calc.distance = v[0])}
						/>
						<span class="value">{calc.distance} m</span>
					</div>
				{/if}
			</div>
		</section>
	</aside>

	<div class="results">
		<header class="results-head">
			<div>
				<h1>
					{weaponFamily(setup.weapon)}
					{#if weaponMark(setup.weapon)}<span class="mark">{weaponMark(setup.weapon)}</span>{/if}
				</h1>
				<p class="muted">
					{archetypeName(calc.archetype)} · {calc.tree.length} talents ·
					{statsAtCap ? 'all stats 80%' : 'custom stats'} · {calc.difficulty}{calc.crit ? ' · crits' : ''}
				</p>
			</div>
			<div class="actions">
				<!-- Not Primary and Secondary, which the tables call a ranged weapon's attacks. Clicking the weapon already shown gives '', which is ignored. -->
				<ToggleGroup.Root
					type="single"
					aria-label="Weapon to show results for"
					bind:value={() => calc.shown, (v) => v && (calc.shown = v as WeaponSlot)}
				>
					{#each WEAPON_SLOTS as slot (slot)}
						<ToggleGroup.Item value={slot} title={weaponFamily(calc.weapons[slot].weapon)}>{slot === 'melee' ? 'Melee' : 'Ranged'}</ToggleGroup.Item>
					{/each}
				</ToggleGroup.Root>
				<Button variant="outline" size="sm" onclick={copyLink}>{copied ? 'Copied' : 'Copy link'}</Button>
				<Button variant="ghost" size="sm" onclick={() => (calc = defaultState())}>Reset</Button>
			</div>
		</header>

		<div class="enemy-filter">
			<span class="muted">Enemies</span>
			<ToggleGroup.Root type="multiple" bind:value={shownGroups} aria-label="Enemy groups">
				{#each ENEMY_GROUPS as g (g.id)}
					<ToggleGroup.Item value={g.id}>{g.label}</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
			<label class="muted"><input type="checkbox" bind:checked={variants} /> Mutator variants</label>
		</div>

		{#if !attacks.length}
			<p class="muted">This weapon's attacks aren't supported yet (explosions, flamers and the like).</p>
		{:else}
			<section>
				<div class="section-head">
					<h2>Damage profiles</h2>
					<label class="muted"><input type="checkbox" bind:checked={calc.otherAttacks} /> Pushes and alternate chains</label>
				</div>
				<ProfileTable {attacks} {build} />
			</section>

			<section>
				<h2>Breakpoints</h2>
				<BreakpointTable {attacks} {build} {groups} options={hitOptions} bind:crit={calc.crit} onadd={addHit} />
			</section>
		{/if}

		<section>
			<h2>Hit chain</h2>
			<HitChain bind:calc {attacks} {groups} />
		</section>
	</div>
</main>

<style>
	.calculator {
		display: grid;
		grid-template-columns: minmax(18rem, 22rem) minmax(0, 1fr);
		gap: 1.5rem;
		max-width: 100rem;
		margin-inline: auto;
		padding: 1rem;
		align-items: start;
	}
	@media (max-width: 60rem) {
		.calculator {
			grid-template-columns: 1fr;
		}
	}
	.build {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		position: sticky;
		top: 1rem;
		max-height: calc(100vh - 5rem);
		overflow-y: auto;
		padding-right: 0.25rem;
	}
	@media (max-width: 60rem) {
		.build {
			position: static;
			max-height: none;
		}
	}
	section {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.build section {
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		padding: 0.75rem;
		background: var(--card);
	}
	h1 {
		margin: 0;
		font-size: 1.375rem;
	}
	.mark {
		color: var(--muted-foreground);
		font-weight: 400;
		font-size: 1rem;
		margin-left: 0.25rem;
	}
	h2 {
		margin: 0;
		font-size: 1rem;
	}
	h3 {
		margin: 0;
		font-size: 0.9375rem;
	}
	h3 .muted {
		font-weight: 400;
		text-transform: capitalize;
	}
	.slot {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.slot + .slot {
		border-top: 1px solid var(--border);
		margin-top: 0.25rem;
		padding-top: 0.75rem;
	}
	.results {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		min-width: 0;
	}
	.results-head {
		display: flex;
		justify-content: space-between;
		align-items: start;
		gap: 1rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		align-items: center;
		gap: 0.25rem;
	}
	.enemy-filter {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
	}
	.enemy-filter .muted {
		margin: 0;
	}
	.section-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
	}
	.target {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		font-size: 0.875rem;
	}
	.target > label {
		display: grid;
		grid-template-columns: 5.5rem 1fr;
		align-items: center;
	}
	.checks {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.75rem;
	}
	.slider-row {
		display: grid;
		grid-template-columns: 5.5rem 1fr 3rem;
		align-items: center;
		gap: 0.5rem;
	}
	.value {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.muted {
		color: var(--muted-foreground);
		font-size: 0.8125rem;
		margin: 0.25rem 0 0;
	}
</style>
