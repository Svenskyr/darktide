<script lang="ts">
	import { ToggleGroup } from 'bits-ui';
	import { archetypeHue, archetypeIcon, archetypeName } from '#lib/archetypes.js';
	import GemIcon from '@lucide/svelte/icons/gem';

	interface Character {
		id: string;
		name: string;
		archetype: string;
		level: number | null;
	}

	let {
		characters,
		value = $bindable(),
		flagged = new Set(),
		flagLabel = ''
	}: {
		characters: Character[];
		value: string;
		/** Ids of characters to mark with an icon, such as those with a high-power curio on offer. */
		flagged?: Set<string>;
		/** What the icon means, for its tooltip and screen readers. */
		flagLabel?: string;
	} = $props();
</script>

<!-- A single-choice group can be cleared by clicking the active item; keep one selected. -->
<ToggleGroup.Root
	type="single"
	aria-label="Character"
	class="character-tabs"
	bind:value={() => value, (v) => v && (value = v)}
>
	{#each characters as c (c.id)}
		{@const hue = archetypeHue(c.archetype)}
		{@const icon = archetypeIcon(c.archetype)}
		<ToggleGroup.Item
			value={c.id}
			class="character-tab"
			style={hue === null ? undefined : `--hue: ${hue}; --chroma: 0.14`}
		>
			<!-- Decorative: the class is named in text below. Classes without an emblem leave the slot empty. -->
			<span class="icon" class:empty={!icon} style:--icon={icon && `url(${icon})`} aria-hidden="true"
			></span>
			<span class="name-row">
				<span class="name">{c.name}</span>
				{#if flagged.has(c.id)}
					<span class="flag" title={flagLabel}>
						<GemIcon aria-hidden="true" />
						<span class="sr-only">{flagLabel}</span>
					</span>
				{/if}
			</span>
			<span class="meta">
				<span class="class-name">{archetypeName(c.archetype)}</span>{#if c.level !== null}{' '}<span class="level">· Lv {c.level}</span>{/if}
			</span>
		</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>

<style>
	:global(.character-tabs) {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
		gap: 0.5rem;
	}

	:global(.character-tab) {
		/* Unknown classes fall back to grey. */
		--hue: 0;
		--chroma: 0;
		--class: oklch(0.55 var(--chroma) var(--hue));
		/* Emblem on the left spanning both text rows. */
		display: grid;
		grid-template-columns: 2rem minmax(0, 1fr);
		grid-template-rows: auto auto;
		column-gap: 0.5rem;
		row-gap: 0.125rem;
		align-items: center;
		align-content: center;
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-left: 4px solid var(--class);
		border-radius: var(--radius);
		background: var(--background);
		color: var(--foreground);
		text-align: start;
		cursor: pointer;
		transition:
			background-color 150ms,
			border-color 150ms;
	}
	:global(.character-tab:hover) {
		background: color-mix(in oklab, var(--class) 6%, var(--background));
	}
	:global(.character-tab:focus-visible) {
		outline: 2px solid var(--class);
		outline-offset: 2px;
	}
	:global(.character-tab[data-state='on']) {
		border-color: var(--class);
		background: color-mix(in oklab, var(--class) 14%, var(--background));
	}
	@media (prefers-color-scheme: dark) {
		:global(.character-tab) {
			--class: oklch(0.72 var(--chroma) var(--hue));
		}
	}

	.icon {
		grid-row: 1 / span 2;
		width: 2rem;
		height: 2rem;
		background: var(--class);
		mask: var(--icon) center / contain no-repeat;
	}
	.icon.empty {
		background: none;
	}

	.name-row {
		grid-column: 2;
		display: flex;
		align-items: center;
		gap: 0.375rem;
		max-width: 100%;
	}
	.flag {
		display: inline-flex;
		flex-shrink: 0;
		color: var(--stat-full);
	}
	.flag :global(svg) {
		width: 0.875rem;
		height: 0.875rem;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.name {
		font-size: 1rem;
		font-weight: 600;
		overflow: hidden;
		max-width: 100%;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.meta {
		grid-column: 2;
		color: var(--class);
		font-size: 0.8125rem;
		font-weight: 500;
	}
	/* If the line must wrap, break between the class and the level. */
	.class-name {
		white-space: nowrap;
	}
	.level {
		white-space: nowrap;
		color: var(--muted-foreground);
		font-weight: 400;
	}
</style>
