<script lang="ts">
	import { onMount } from 'svelte';
	import {
		getArmoury,
		loadCachedArmoury,
		parseOffers,
		type CachedArmoury,
		type Offer,
		type Slot
	} from '#lib/armoury.js';
	import { loadFilters, offerMatches, preferredSplit, saveFilters } from '#lib/armoury-filters.js';
	import { HIGH_POWER, curioBlessingEffect, curioPowerLevel, isTopCurio } from '#lib/curios.js';
	import { itemName } from '#lib/item-names.js';
	import { formatAgo, formatDuration } from '#lib/missions.js';
	import { comparedValues, loadStatBreakdown, statBreakdown, type StatBreakdownData } from '#lib/stat-breakdown.js';
	import { DUMP_MAX, STAT_CAP, statSpread, weaponFamily, type StatSpread } from '#lib/weapon-stats.js';
	import ArmouryFilters from '#lib/components/armoury-filters.svelte';
	import CharacterTabs from '#lib/components/character-tabs.svelte';
	import SignInDialog from '#lib/components/sign-in-dialog.svelte';
	import { auth, loadAuth, onSignOut } from '#lib/session.svelte.js';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as HoverCard from '#lib/components/ui/hover-card/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Empty from '#lib/components/ui/empty/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { Table } from '#lib/components/ui/table/index.js';
	import AlertCircleIcon from '@lucide/svelte/icons/circle-alert';
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import StoreIcon from '@lucide/svelte/icons/store';

	let armoury = $state<CachedArmoury | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let now = $state(Date.now());
	let characterId = $state<string | undefined>();
	let filters = $state(loadFilters());
	let showHidden = $state(false);

	// What each stat does, loaded the first time a stat is hovered.
	let breakdown = $state.raw<StatBreakdownData | null>(null);
	let breakdownError = $state(false);
	function loadBreakdown() {
		if (breakdown) return;
		loadStatBreakdown()
			.then((data) => (breakdown = data))
			.catch(() => (breakdownError = true));
	}

	$effect(() => saveFilters($state.snapshot(filters)));

	// Collapsed panels ("filters", "melee", ...), remembered in this browser.
	const COLLAPSED_KEY = 'armoury-collapsed';
	let collapsed = $state<Record<string, boolean>>(loadCollapsed());
	function loadCollapsed(): Record<string, boolean> {
		try {
			return JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '{}') ?? {};
		} catch {
			return {};
		}
	}
	function toggle(key: string) {
		collapsed[key] = !collapsed[key];
		localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed));
	}

	onMount(() => {
		const session = loadAuth();
		if (session) {
			// Show the cached offers straight away, even stale ones, then sync if they've rotated.
			loadCachedArmoury(session.sub)
				.then((cached) => {
					armoury ??= cached;
					if (!cached || Date.now() >= cached.expiresAt) sync();
				})
				.catch(() => sync());
		}
		const timer = setInterval(() => {
			now = Date.now();
			// Fetch the new rotation when it starts while the page is open. Stop after
			// an error so a failing API isn't retried every tick; the button still works.
			if (auth.session && armoury && now >= armoury.expiresAt && !loading && !error) sync();
		}, 15_000);
		const stopSignOut = onSignOut(() => {
			armoury = null;
			error = null;
		});
		return () => {
			clearInterval(timer);
			stopSignOut();
		};
	});

	async function sync({ force = false } = {}) {
		loading = true;
		error = null;
		try {
			const result = await getArmoury({ force });
			if (!result) {
				auth.session = null;
				armoury = null;
				error = 'Your Fatshark session has ended. Sign in again to see the armoury.';
				return;
			}
			armoury = result;
		} catch (e) {
			error = `Couldn't load the armoury: ${e instanceof Error ? e.message : String(e)}`;
		} finally {
			loading = false;
			now = Date.now();
		}
	}

	let character = $derived(
		armoury?.characters.find((c) => c.id === characterId) ?? armoury?.characters[0]
	);
	let offers = $derived(character ? parseOffers(character.storefront) : []);
	/** Characters with a top curio (see isTopCurio) still to buy. */
	let highPowerCurios = $derived(
		new Set(
			(armoury?.characters ?? [])
				.filter((c) =>
					parseOffers(c.storefront).some(
						(o) => o.slot === 'curio' && !o.purchased && isTopCurio(curioPowerLevel(o.baseItemLevel), o.traits)
					)
				)
				.map((c) => c.id)
		)
	);

	const SECTIONS: { slot: Slot; title: string }[] = [
		{ slot: 'melee', title: 'Melee' },
		{ slot: 'ranged', title: 'Ranged' },
		{ slot: 'curio', title: 'Curios' },
		{ slot: 'other', title: 'Other' }
	];
	// Leave out empty sections, except the three the armoury always stocks.
	let sections = $derived(
		SECTIONS.map((s) => {
			const all = offers.filter((o) => o.slot === s.slot);
			if (s.slot === 'melee' || s.slot === 'ranged') {
				all.sort((a, b) => weaponFamily(a.template).localeCompare(weaponFamily(b.template)));
			}
			const shown = all.filter((o) => offerMatches(o, filters));
			return { ...s, all, shown, hidden: all.length - shown.length };
		}).filter((s) => s.all.length || s.slot !== 'other')
	);
	let hiddenCount = $derived(sections.reduce((n, s) => n + s.hidden, 0));

	let rawJson = $derived(JSON.stringify(character?.storefront, null, 2));
	let copied = $state(false);
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;

	async function copyRaw() {
		try {
			await navigator.clipboard.writeText(rawJson);
		} catch (e) {
			error = `Couldn't copy the raw response: ${e instanceof Error ? e.message : String(e)}`;
			return;
		}
		copied = true;
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => (copied = false), 2000);
	}
</script>

<svelte:head>
	<title>Armoury · Darktide</title>
</svelte:head>

{#snippet offerTable(list: Offer[], slot: Slot)}
	{@const weapon = slot === 'melee' || slot === 'ranged'}
	<Table>
		<thead>
			<tr>
				{#if weapon}
					<th>Weapon</th>
					<th>Stats <span class="muted">current/max</span></th>
				{:else if slot === 'curio'}
					<th>Blessing</th>
					<th data-align="end">Power</th>
				{:else}
					<th>Item</th>
				{/if}
			</tr>
		</thead>
		<tbody>
			{#each list as o (o.id)}
				{@const power = slot === 'curio' ? curioPowerLevel(o.baseItemLevel) : null}
				{@const preferred = weapon
					? preferredSplit(o, statSpread(o.stats), filters.weapons)
					: isTopCurio(power, o.traits)}
				<tr
					class={{
						purchased: o.purchased,
						unmatched: !offerMatches(o, filters),
						preferred
					}}
					title={!preferred
						? undefined
						: weapon
							? 'Tops out at the recommended or a custom stat split'
							: `Power ${HIGH_POWER} or more with a top blessing`}
				>
					{#if weapon}
						<td>
							<span class="item-name" title={itemName(o.itemId)}>{weaponFamily(o.template)}</span>
							{#if o.purchased}<Badge variant="secondary">Bought</Badge>{/if}
						</td>
						<td>{@render statList(o)}</td>
					{:else if slot === 'curio'}
						<td>
							<span class="item-name" title={itemName(o.itemId)}>
								{#each o.traits as b, i (i)}{curioBlessingEffect(b) ?? itemName(b.id)}{/each}
							</span>
							{#if o.purchased}<Badge variant="secondary">Bought</Badge>{/if}
						</td>
						<td data-align="end">{power ?? '—'}</td>
					{:else}
						<td>
							<span class="item-name" title={o.itemId}>{itemName(o.itemId)}</span>
							{#if o.purchased}<Badge variant="secondary">Bought</Badge>{/if}
						</td>
					{/if}
				</tr>
			{/each}
		</tbody>
	</Table>
{/snippet}

{#snippet statList(o: Offer)}
	<ul class="stats">
		{#each statSpread(o.stats) as s (s.id)}
			<li class={{ full: s.max === STAT_CAP, dump: s.max === DUMP_MAX }}>
				<HoverCard.Root openDelay={300} closeDelay={100} onOpenChange={(open) => open && loadBreakdown()}>
					<HoverCard.Trigger>
						{#snippet child({ props })}
							<button {...props} type="button" class="stat">
								<span class="stat-name">{s.name}</span>
								<span class="stat-value"><span class="muted">{s.current}/</span>{s.max}</span>
							</button>
						{/snippet}
					</HoverCard.Trigger>
					<HoverCard.Content>{@render statDetails(o, s)}</HoverCard.Content>
				</HoverCard.Root>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet statDetails(o: Offer, s: StatSpread)}
	<div class="breakdown">
		<p class="breakdown-title">
			{s.name}
			<span class="muted">upgrades to {s.max}</span>
		</p>
		{#if breakdown}
			{@const compared = comparedValues(s.max)}
			{@const rows = statBreakdown(breakdown, o.template, s.id, compared)}
			{#if rows.length}
				<table>
					<thead>
						<tr>
							<th></th>
							{#each compared as v (v)}<th data-align="end">At {v}</th>{/each}
						</tr>
					</thead>
					<tbody>
						{#each rows as row, j (j)}
							<tr>
								<th scope="row">{row.label}</th>
								{#each row.compared as value, k (k)}<td data-align="end">{value}</td>{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			{:else}
				<p class="muted">The game lists no effects for this stat.</p>
			{/if}
		{:else if breakdownError}
			<p class="muted">Couldn't load what this stat does.</p>
		{:else}
			<p class="muted">Loading…</p>
		{/if}
	</div>
{/snippet}

<main class={['container', 'main', { 'with-sidebar': armoury?.characters.length }]}>
	{#if armoury?.characters.length}
		<aside class="sidebar">
			<h2 class="sidebar-title">Characters</h2>
			<CharacterTabs
				characters={armoury.characters}
				flagged={highPowerCurios}
				flagLabel="Has a curio of power {HIGH_POWER} or more with +21% Health, +17% Toughness or +3 Stamina"
				bind:value={() => character?.id ?? '', (v) => (characterId = v)}
			/>
		</aside>
	{/if}

	<div class="column">
	{#if error}
		<Alert.Root variant="destructive">
			<AlertCircleIcon />
			<Alert.Description>{error}</Alert.Description>
		</Alert.Root>
	{/if}

	<Card.Root>
		<Card.Header>
			<Card.Title>Brunt's Armoury</Card.Title>
			<Card.Description>
				{#if armoury}
					{now < armoury.expiresAt
						? `New offers in ${formatDuration(armoury.expiresAt - now)}`
						: 'New offers are available'} · fetched {formatAgo(now - armoury.fetchedAt)}
				{:else}
					Your characters' hourly offers.
				{/if}
			</Card.Description>
			{#if auth.session}
				<Card.Action>
					<Button variant="outline" size="sm" onclick={() => sync({ force: true })} disabled={loading}>
						{#if loading}
							<Spinner data-icon="inline-start" />
						{:else}
							<RefreshCwIcon data-icon="inline-start" />
						{/if}
						Refresh
					</Button>
				</Card.Action>
			{/if}
		</Card.Header>

		<Card.Content>
			{#if auth.session === null}
				<Empty.Root>
					<Empty.Header>
						<Empty.Media><StoreIcon /></Empty.Media>
						<Empty.Title>Sign in to see your armoury</Empty.Title>
						<Empty.Description>Each character has its own offers, which change every hour.</Empty.Description>
					</Empty.Header>
					<Empty.Content><SignInDialog variant="outline" /></Empty.Content>
				</Empty.Root>
			{:else if !armoury}
				<div class="skeletons">
					{#each { length: 5 }, i (i)}
						<Skeleton style="height: 2.5rem" />
					{/each}
				</div>
			{:else if armoury.characters.length === 0}
				<Empty.Root>
					<Empty.Header>
						<Empty.Media><StoreIcon /></Empty.Media>
						<Empty.Title>No characters</Empty.Title>
						<Empty.Description>Create a character in game to get armoury offers.</Empty.Description>
					</Empty.Header>
				</Empty.Root>
			{:else}
				{#if character?.error}
					<Alert.Root variant="destructive">
						<AlertCircleIcon />
						<Alert.Description>Couldn't load this character's offers: {character.error}</Alert.Description>
					</Alert.Root>
				{:else if offers.length === 0}
					<Empty.Root>
						<Empty.Header>
							<Empty.Title>No offers found</Empty.Title>
							<Empty.Description>
								The response had no offers we could read. The raw response is below.
							</Empty.Description>
						</Empty.Header>
					</Empty.Root>
				{:else}
					{#each sections as section (section.slot)}
						{@const list = showHidden ? section.all : section.shown}
						<section class="section">
							<h3 class="section-title">
								<button
									class="toggle"
									aria-expanded={!collapsed[section.slot]}
									aria-controls="armoury-{section.slot}"
									onclick={() => toggle(section.slot)}
								>
									<ChevronDownIcon class={['chevron', { closed: collapsed[section.slot] }]} />
									{section.title}
									<span class="count">
										{section.shown.length}{#if section.hidden}&nbsp;of {section.all.length}{/if}
									</span>
								</button>
							</h3>
							{#if !collapsed[section.slot]}
								<div id="armoury-{section.slot}">
									{#if section.all.length === 0}
										<p class="muted">Nothing on offer.</p>
									{:else if list.length === 0}
										<p class="muted">Nothing matches your filters.</p>
									{:else}
										{@render offerTable(list, section.slot)}
									{/if}
								</div>
							{/if}
						</section>
					{/each}
				{/if}

				<!-- The response shapes aren't fully known yet; keep the source at hand. -->
				<details class="raw">
					<summary>
						Raw response
						<Button
							variant="ghost"
							size="sm"
							onclick={(e) => {
								// Copy without opening or closing the panel.
								e.preventDefault();
								copyRaw();
							}}
						>
							{#if copied}<CheckIcon data-icon="inline-start" />Copied{:else}<CopyIcon
									data-icon="inline-start"
								/>Copy{/if}
						</Button>
					</summary>
					<pre>{rawJson}</pre>
				</details>
			{/if}
		</Card.Content>
	</Card.Root>

	{#if auth.session}
		<Card.Root>
			<Card.Header>
				<Card.Title>
					<button
						class="toggle"
						aria-expanded={!collapsed.filters}
						aria-controls="armoury-filters"
						onclick={() => toggle('filters')}
					>
						<ChevronDownIcon class={['chevron', { closed: collapsed.filters }]} />Filters
					</button>
				</Card.Title>
				<Card.Description>
					Saved in this browser and applied to every character.
					{#if hiddenCount}{hiddenCount} {hiddenCount === 1 ? 'offer is' : 'offers are'} hidden for this character.{/if}
				</Card.Description>
				{#if hiddenCount}
					<Card.Action>
						<Button variant="outline" size="sm" onclick={() => (showHidden = !showHidden)}>
							{showHidden ? 'Hide' : 'Show'} non-matching
						</Button>
					</Card.Action>
				{/if}
			</Card.Header>
			{#if !collapsed.filters}
				<Card.Content id="armoury-filters">
					<ArmouryFilters bind:filters />
				</Card.Content>
			{/if}
		</Card.Root>
	{/if}

	</div>
</main>

<style>
	.container {
		width: 100%;
		max-width: 64rem;
		margin-inline: auto;
		padding-inline: 1rem;
	}
	.main {
		display: grid;
		gap: 1rem;
		padding-block: 1.5rem 3rem;
	}
	.column {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		min-width: 0;
	}
	/* Characters sit beside the offers on wide screens, above them otherwise. */
	.with-sidebar {
		max-width: 78rem;
	}
	@media (min-width: 56rem) {
		.with-sidebar {
			grid-template-columns: 13rem minmax(0, 1fr);
			align-items: start;
			gap: 1.5rem;
		}
		.sidebar {
			position: sticky;
			/* Clear the sticky site header (3.5rem) with some room to spare. */
			top: 4.5rem;
			max-height: calc(100vh - 5.5rem);
			overflow-y: auto;
		}
		.sidebar :global(.character-tabs) {
			grid-template-columns: 1fr;
		}
	}
	.sidebar-title {
		margin: 0 0 0.5rem;
		color: var(--muted-foreground);
		font-size: 0.8125rem;
		font-weight: 500;
	}
	.section {
		margin-top: 1.5rem;
	}
	.section-title {
		margin: 0 0 0.5rem;
		font-size: 0.9375rem;
		font-weight: 600;
	}
	.toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.toggle:focus-visible {
		outline: 2px solid var(--ring);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}
	.toggle :global(.chevron) {
		width: 1rem;
		height: 1rem;
		color: var(--muted-foreground);
		transition: transform 150ms;
	}
	.toggle :global(.chevron.closed) {
		transform: rotate(-90deg);
	}
	.count {
		color: var(--muted-foreground);
		font-weight: 400;
		font-variant-numeric: tabular-nums;
	}
	.skeletons {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.item-name {
		margin-inline-end: 0.5rem;
		font-weight: 500;
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(5, minmax(5.5rem, 1fr));
		gap: 0.125rem 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.8125rem;
	}
	.stat {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		width: 100%;
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: default;
	}
	.stat:hover,
	.stat:focus-visible {
		background: var(--accent);
		outline: none;
	}
	.breakdown {
		font-size: 0.8125rem;
	}
	.breakdown-title {
		margin: 0 0 0.5rem;
		font-weight: 600;
	}
	.breakdown-title .muted {
		margin-inline-start: 0.25rem;
		font-weight: 400;
	}
	.breakdown p {
		margin: 0;
	}
	.breakdown table {
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	.breakdown th,
	.breakdown td {
		padding: 0.125rem 0 0.125rem 1rem;
		white-space: nowrap;
	}
	.breakdown :is(th, td):first-child {
		padding-inline-start: 0;
	}
	.breakdown thead th {
		color: var(--muted-foreground);
		font-size: 0.75rem;
		font-weight: 500;
	}
	.breakdown tbody th {
		font-weight: 400;
		text-align: start;
	}
	.breakdown [data-align='end'] {
		text-align: end;
	}
	.stat-name {
		color: var(--muted-foreground);
		font-size: 0.75rem;
		white-space: nowrap;
	}
	.stat-value {
		font-variant-numeric: tabular-nums;
	}
	.full .stat-name {
		color: var(--stat-full);
	}
	.dump .stat-name {
		color: var(--stat-dump);
	}
	/* Weapons that top out at the recommended or a custom split, and high-power curios. */
	.preferred {
		background: color-mix(in oklch, var(--stat-full) 10%, transparent);
	}
	.preferred > :global(td:first-child) {
		box-shadow: inset 3px 0 0 var(--stat-full);
	}
	.unmatched {
		opacity: 0.4;
	}
	.purchased {
		opacity: 0.55;
	}
	.muted {
		color: var(--muted-foreground);
	}
	.raw {
		margin-top: 1rem;
		font-size: 0.75rem;
	}
	.raw summary {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		cursor: pointer;
		color: var(--muted-foreground);
		list-style: none;
	}
	.raw summary::-webkit-details-marker {
		display: none;
	}
	.raw summary::before {
		content: '▸';
	}
	.raw[open] summary::before {
		content: '▾';
	}
	.raw pre {
		max-height: 24rem;
		overflow: auto;
		padding: 0.75rem;
		border-radius: var(--radius);
		background: var(--muted);
	}
</style>
