<script lang="ts">
	import { archetypeName } from '#lib/archetypes.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { orphans, pointsSpent, sanitizePicks, talentTree, type Tree } from '#lib/talent-tree.js';
	import TalentTree from './talent-tree.svelte';

	let {
		archetype,
		tree: entries = $bindable()
	}: {
		archetype: string;
		/** Chosen nodes, as talent-tree.ts writes them. */
		tree: string[];
	} = $props();

	let open = $state(false);

	const tree = $derived(talentTree(archetype)) as Tree;
	const picks = $derived(sanitizePicks(tree, entries));
	const unlinked = $derived(orphans(tree, picks).size);

	// The build's headline picks, as the in-game summary lists them.
	const ROLES: { label: string; types: string[] }[] = [
		{ label: 'Ability', types: ['ability', 'ability_choice'] },
		{ label: 'Blitz', types: ['tactical'] },
		{ label: 'Aura', types: ['aura'] },
		{ label: 'Keystone', types: ['keystone'] }
	];
	const SLOT_ROLES: Record<string, string> = { slot_combat_ability: 'Ability', slot_grenade_ability: 'Blitz' };

	const summary = $derived.by(() => {
		const chosen = [...picks].map(([id, choice]) => ({ node: tree.byId.get(id)!, choice }));
		return ROLES.map(({ label, types }) => ({
			label,
			names: chosen
				.filter(({ node, choice }) =>
					// Dauntless's choice nodes fill whichever slot they were chosen into.
					node.choices ? SLOT_ROLES[node.choices[choice]] === label : types.includes(node.type)
				)
				.map(({ node }) => tree.talents[node.talent!]?.name ?? node.talent!)
		}));
	});
</script>

<div class="talents">
	<dl>
		{#each summary as row (row.label)}
			<dt>{row.label}</dt>
			<dd class={{ muted: !row.names.length }}>{row.names.join(', ') || 'None'}</dd>
		{/each}
	</dl>
	<div class="actions">
		<Button variant="outline" size="sm" onclick={() => (open = true)}>Talent tree</Button>
		<span class="muted">{pointsSpent(picks)} / {tree.points} points</span>
		{#if unlinked}<span class="warn">{unlinked} unlinked</span>{/if}
	</div>
</div>

<Dialog.Root bind:open>
	<Dialog.Content class="talent-tree-dialog">
		<Dialog.Header>
			<Dialog.Title>{archetypeName(archetype)} talents</Dialog.Title>
			<Dialog.Description class="sr-only">Choose talents on the class's talent tree.</Dialog.Description>
		</Dialog.Header>
		<TalentTree {archetype} bind:tree={entries} />
	</Dialog.Content>
</Dialog.Root>

<style>
	.talents {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		font-size: 0.875rem;
	}
	dl {
		display: grid;
		grid-template-columns: 4.5rem 1fr;
		gap: 0.25rem 0.5rem;
		margin: 0;
	}
	dt {
		color: var(--muted-foreground);
	}
	dd {
		margin: 0;
	}
	.actions {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.muted {
		color: var(--muted-foreground);
		font-size: 0.8125rem;
	}
	.warn {
		color: oklch(0.65 0.2 25);
		font-size: 0.8125rem;
	}
	:global(.ui-dialog-content.talent-tree-dialog) {
		width: min(96vw, 84rem);
		max-width: none;
		height: 94vh;
		grid-template-rows: auto minmax(0, 1fr);
		padding: 1rem 1.25rem;
	}
</style>
