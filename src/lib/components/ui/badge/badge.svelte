<script lang="ts" module>
	export type BadgeVariant = 'default' | 'secondary' | 'outline' | 'destructive';
</script>

<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		variant = 'default',
		class: className,
		children,
		...rest
	}: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant } = $props();
</script>

<span class={['badge', className]} data-variant={variant} {...rest}>
	{@render children?.()}
</span>

<style>
	.badge {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		width: fit-content;
		flex-shrink: 0;
		padding: 0.125rem 0.5rem;
		border: 1px solid transparent;
		border-radius: var(--radius-md);
		background: var(--primary);
		color: var(--primary-foreground);
		font-size: 0.75rem;
		font-weight: 500;
		line-height: 1rem;
		white-space: nowrap;
	}
	.badge :global(svg) {
		width: 0.75rem;
		height: 0.75rem;
		pointer-events: none;
	}
	.badge[data-variant='secondary'] {
		background: var(--secondary);
		color: var(--secondary-foreground);
	}
	.badge[data-variant='outline'] {
		background: transparent;
		color: var(--foreground);
		border-color: var(--border);
	}
	.badge[data-variant='destructive'] {
		background: var(--destructive);
		color: white;
	}
</style>
