<script lang="ts">
	import {
		cycleOption,
		emptyFilters,
		filterOptions,
		isEmpty,
		type MissionFilters
	} from '#lib/mission-filters.js';
	import type { RawMission } from '../../../workers/board/src/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import CheckIcon from '@lucide/svelte/icons/check';
	import MinusIcon from '@lucide/svelte/icons/minus';

	let {
		filters = $bindable(),
		missions,
		now
	}: { filters: MissionFilters; missions: RawMission[]; now: number } = $props();

	// A group with a single option can't narrow anything down, unless it's already set.
	let groups = $derived(
		filterOptions(missions, filters, now).filter(
			(g) => g.options.length > 1 || g.options.some((o) => o.state)
		)
	);

	const STATE_TEXT = { include: 'included', exclude: 'excluded' } as const;
</script>

<div class="filters">
	<div class="head">
		<h2>Filters</h2>
		<Button variant="ghost" size="sm" disabled={isEmpty(filters)} onclick={() => (filters = emptyFilters())}>
			Clear
		</Button>
	</div>
	<p class="hint muted">Click an option to include it, again to exclude it, and once more to ignore it.</p>

	<div class="groups">
		{#each groups as { group, title, options } (group)}
			<details class="group" open>
				<summary>{title}</summary>
				{#if group === 'modifier'}
					<div class="mode">
						<span class="muted">Include missions with</span>
						<ToggleGroup.Root
							type="single"
							aria-label="Included modifiers"
							bind:value={() => filters.modifierMode, (v) => v && (filters.modifierMode = v as 'any' | 'all')}
						>
							<ToggleGroup.Item value="all">All</ToggleGroup.Item>
							<ToggleGroup.Item value="any">Any</ToggleGroup.Item>
						</ToggleGroup.Root>
					</div>
				{/if}
				<ul>
					{#each options as o (o.value)}
						<li>
							<button
								type="button"
								class="option"
								data-state={o.state}
								onclick={() => cycleOption(filters, group, o.value)}
							>
								<span class="box" aria-hidden="true">
									{#if o.state === 'include'}<CheckIcon />{:else if o.state === 'exclude'}<MinusIcon />{/if}
								</span>
								<span class="label">{o.label}</span>
								{#if o.state}<span class="sr-only">({STATE_TEXT[o.state]})</span>{/if}
								<span class="count">{o.count}</span>
							</button>
						</li>
					{/each}
				</ul>
			</details>
		{/each}
	</div>
</div>

<style>
	.filters {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	h2 {
		margin: 0;
		font-size: 1rem;
		font-weight: 600;
	}
	.hint {
		margin: 0;
		font-size: 0.75rem;
	}
	/* One column in the sidebar; several when the filters sit above the board. */
	.groups {
		columns: 13rem;
		column-gap: 1.5rem;
	}
	.group {
		break-inside: avoid;
		padding-block: 0.75rem;
		border-top: 1px solid var(--border);
	}
	summary {
		cursor: pointer;
		font-size: 0.875rem;
		font-weight: 600;
	}
	.mode {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin-top: 0.5rem;
		font-size: 0.75rem;
	}
	ul {
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}
	.option {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		padding: 0.25rem 0.375rem;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: inherit;
		font: inherit;
		font-size: 0.8125rem;
		text-align: left;
		cursor: pointer;
	}
	.option:hover {
		background: var(--accent);
	}
	.option:focus-visible {
		outline: 2px solid var(--ring);
		outline-offset: -2px;
	}
	.box {
		display: grid;
		flex: none;
		place-items: center;
		width: 1rem;
		height: 1rem;
		border: 1px solid var(--input);
		border-radius: 0.25rem;
		box-shadow: var(--shadow-xs);
	}
	.box :global(svg) {
		width: 0.75rem;
		height: 0.75rem;
	}
	.option[data-state='include'] .box {
		border-color: var(--primary);
		background: var(--primary);
		color: var(--primary-foreground);
	}
	.option[data-state='exclude'] .box {
		border-color: var(--destructive);
		background: var(--destructive);
		color: white;
	}
	.option[data-state='exclude'] .label {
		text-decoration: line-through;
		color: var(--muted-foreground);
	}
	.label {
		flex: 1;
		min-width: 0;
	}
	.count {
		color: var(--muted-foreground);
		font-size: 0.75rem;
		font-variant-numeric: tabular-nums;
	}
	.muted {
		color: var(--muted-foreground);
	}
</style>
