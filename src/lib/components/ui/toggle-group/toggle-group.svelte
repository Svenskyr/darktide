<script lang="ts">
	import { ToggleGroup as ToggleGroupPrimitive } from 'bits-ui';

	let {
		ref = $bindable(null),
		value = $bindable(),
		class: className,
		...rest
	}: ToggleGroupPrimitive.RootProps = $props();
</script>

<!-- `value` is a string for type="single" and a string[] for type="multiple". -->
<ToggleGroupPrimitive.Root
	bind:ref
	bind:value={value as never}
	class={['ui-toggle-group', className]}
	{...rest}
/>

<style>
	/* Bits UI renders these elements, so the styles can't be scoped. */
	:global {
		.ui-toggle-group {
			display: inline-flex;
			align-items: center;
			width: fit-content;
			max-width: 100%;
			overflow-x: auto;
			border: 1px solid var(--border);
			border-radius: var(--radius-md);
			box-shadow: var(--shadow-xs);
		}
		.ui-toggle-group-item {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			gap: 0.5rem;
			height: 2rem;
			padding-inline: 0.75rem;
			border: 0;
			border-inline-start: 1px solid var(--border);
			background: transparent;
			color: inherit;
			font: inherit;
			font-weight: 500;
			white-space: nowrap;
			cursor: pointer;
			transition:
				background-color 150ms,
				color 150ms;
		}
		.ui-toggle-group-item:first-child {
			border-inline-start: 0;
			border-start-start-radius: var(--radius-md);
			border-end-start-radius: var(--radius-md);
		}
		.ui-toggle-group-item:last-child {
			border-start-end-radius: var(--radius-md);
			border-end-end-radius: var(--radius-md);
		}
		.ui-toggle-group-item:hover {
			background: var(--muted);
			color: var(--muted-foreground);
		}
		.ui-toggle-group-item[data-state='on'] {
			background: oklch(0.82 0.13 210);
			color: black;
		}
		.ui-toggle-group-item:focus-visible {
			position: relative;
			z-index: 1;
		}
		.ui-toggle-group-item:disabled {
			pointer-events: none;
			opacity: 0.5;
		}
	}
</style>
