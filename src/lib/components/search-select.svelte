<script lang="ts" module>
	export type SearchOption = { value: string; label: string; group?: string };
</script>

<script lang="ts">
	import { Command, Popover } from 'bits-ui';
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronsUpDownIcon from '@lucide/svelte/icons/chevrons-up-down';

	let {
		value,
		options,
		onchange,
		label,
		placeholder = 'Select…',
		none
	}: {
		value: string;
		options: SearchOption[];
		onchange: (value: string) => void;
		/** Accessible name for the trigger and the search box. */
		label: string;
		placeholder?: string;
		/** Label for an empty choice that clears the value, offered first. */
		none?: string;
	} = $props();

	let open = $state(false);
	let search = $state('');

	const selected = $derived(options.find((o) => o.value === value));

	// Every word typed must appear in the option's name or its group.
	const filtered = $derived.by(() => {
		const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
		if (!terms.length) return options;
		return options.filter((o) => {
			const text = `${o.label} ${o.group ?? ''}`.toLowerCase();
			return terms.every((t) => text.includes(t));
		});
	});

	// Groups in the order the options first name them.
	const groups = $derived.by(() => {
		const map = new Map<string, SearchOption[]>();
		for (const o of filtered) {
			const key = o.group ?? '';
			if (!map.has(key)) map.set(key, []);
			map.get(key)!.push(o);
		}
		return [...map];
	});

	function choose(v: string) {
		open = false;
		if (v !== value) onchange(v);
	}
</script>

<Popover.Root bind:open onOpenChange={(o) => !o && (search = '')}>
	<Popover.Trigger class="search-select-trigger" aria-label={label} role="combobox" aria-expanded={open}>
		<span class={['text', !selected && 'placeholder']}>{selected?.label ?? (value ? value : (none ?? placeholder))}</span>
		<ChevronsUpDownIcon />
	</Popover.Trigger>
	<Popover.Portal>
		<Popover.Content class="search-select-content" sideOffset={4} align="start">
			<Command.Root shouldFilter={false} label={label}>
				<Command.Input class="search-select-input" placeholder="Search…" bind:value={search} />
				<Command.List class="search-select-list">
					<Command.Viewport>
						<Command.Empty class="search-select-empty">No matches.</Command.Empty>
						{#if none && !search}
							<Command.Item class="search-select-item" value="" onSelect={() => choose('')}>
								<span class="placeholder">{none}</span>
								{#if !value}<CheckIcon />{/if}
							</Command.Item>
						{/if}
						{#each groups as [group, items] (group)}
							<Command.Group>
								{#if group}
									<Command.GroupHeading class="search-select-heading">{group}</Command.GroupHeading>
								{/if}
								<Command.GroupItems>
									{#each items as o (o.value)}
										<Command.Item class="search-select-item" value={o.value} onSelect={() => choose(o.value)}>
											<span>{o.label}</span>
											{#if o.value === value}<CheckIcon />{/if}
										</Command.Item>
									{/each}
								</Command.GroupItems>
							</Command.Group>
						{/each}
					</Command.Viewport>
				</Command.List>
			</Command.Root>
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>

<style>
	/* Bits UI renders these elements, so the styles can't be scoped. */
	:global {
		.search-select-trigger {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 0.5rem;
			width: 100%;
			min-width: 0;
			height: 2rem;
			padding-inline: 0.5rem;
			border: 1px solid var(--input);
			border-radius: var(--radius-md);
			background: var(--background);
			color: inherit;
			font: inherit;
			font-size: 0.875rem;
			text-align: left;
			box-shadow: var(--shadow-xs);
			cursor: pointer;
		}
		.search-select-trigger:focus-visible {
			outline: none;
			border-color: var(--ring);
			box-shadow: 0 0 0 3px color-mix(in oklch, var(--ring) 50%, transparent);
		}
		.search-select-trigger .text {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.search-select-trigger svg {
			width: 1rem;
			height: 1rem;
			flex-shrink: 0;
			opacity: 0.5;
		}
		.search-select-trigger .placeholder,
		.search-select-item .placeholder {
			color: var(--muted-foreground);
		}
		.search-select-content {
			z-index: 50;
			width: max(var(--bits-popover-anchor-width), 16rem);
			max-width: calc(100vw - 1rem);
			border: 1px solid var(--border);
			border-radius: var(--radius-md);
			background: var(--popover);
			color: var(--popover-foreground);
			box-shadow: var(--shadow-lg);
			outline: none;
			overflow: hidden;
		}
		.search-select-input {
			width: 100%;
			height: 2.25rem;
			padding-inline: 0.625rem;
			border: none;
			border-bottom: 1px solid var(--border);
			background: transparent;
			color: inherit;
			font: inherit;
			font-size: 0.875rem;
			outline: none;
		}
		.search-select-list {
			max-height: min(20rem, calc(var(--bits-popover-content-available-height) - 3rem));
			overflow-y: auto;
			padding: 0.25rem;
		}
		.search-select-heading {
			padding: 0.375rem 0.5rem 0.25rem;
			color: var(--muted-foreground);
			font-size: 0.75rem;
			font-weight: 500;
		}
		.search-select-item {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 0.5rem;
			padding: 0.375rem 0.5rem;
			border-radius: var(--radius-sm);
			font-size: 0.875rem;
			cursor: default;
			user-select: none;
		}
		.search-select-item[data-selected] {
			background: var(--accent);
			color: var(--accent-foreground);
		}
		.search-select-item svg {
			width: 1rem;
			height: 1rem;
			flex-shrink: 0;
		}
		.search-select-empty {
			padding: 1.25rem 0.5rem;
			color: var(--muted-foreground);
			font-size: 0.875rem;
			text-align: center;
		}
	}
</style>
