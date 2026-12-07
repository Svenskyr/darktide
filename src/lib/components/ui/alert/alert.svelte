<script lang="ts" module>
	export type AlertVariant = 'default' | 'destructive';
</script>

<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		variant = 'default',
		class: className,
		children,
		...rest
	}: HTMLAttributes<HTMLDivElement> & { variant?: AlertVariant } = $props();
</script>

<div role="alert" class={['alert', className]} data-variant={variant} {...rest}>
	{@render children?.()}
</div>

<style>
	.alert {
		position: relative;
		display: grid;
		grid-template-columns: 0 1fr;
		align-items: start;
		row-gap: 0.125rem;
		width: 100%;
		padding: 0.75rem 1rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--card);
		color: var(--card-foreground);
	}
	.alert:has(> :global(svg)) {
		grid-template-columns: 1rem 1fr;
		column-gap: 0.75rem;
	}
	.alert > :global(svg) {
		width: 1rem;
		height: 1rem;
		translate: 0 0.125rem;
		color: currentColor;
	}
	.alert[data-variant='destructive'] {
		color: var(--destructive);
	}
	.alert[data-variant='destructive'] > :global(.alert-description) {
		color: color-mix(in oklab, var(--destructive) 90%, transparent);
	}
</style>
