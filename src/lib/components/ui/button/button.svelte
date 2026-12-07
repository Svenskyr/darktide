<script lang="ts" module>
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	export type ButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'link';
	export type ButtonSize = 'default' | 'sm' | 'lg' | 'icon';

	export type ButtonProps = HTMLButtonAttributes &
		HTMLAnchorAttributes & {
			variant?: ButtonVariant;
			size?: ButtonSize;
			ref?: HTMLElement | null;
		};
</script>

<script lang="ts">
	let {
		variant = 'default',
		size = 'default',
		ref = $bindable(null),
		href,
		type = 'button',
		disabled,
		class: className,
		children,
		...rest
	}: ButtonProps = $props();
</script>

{#if href}
	<a
		bind:this={ref}
		class={['button', className]}
		data-variant={variant}
		data-size={size}
		href={disabled ? undefined : href}
		aria-disabled={disabled || undefined}
		role={disabled ? 'link' : undefined}
		tabindex={disabled ? -1 : undefined}
		{...rest}
	>
		{@render children?.()}
	</a>
{:else}
	<button
		bind:this={ref}
		class={['button', className]}
		data-variant={variant}
		data-size={size}
		{type}
		{disabled}
		{...rest}
	>
		{@render children?.()}
	</button>
{/if}

<style>
	.button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		flex-shrink: 0;
		height: 2.25rem;
		padding: 0.5rem 1rem;
		border: 1px solid transparent;
		border-radius: var(--radius-md);
		background: var(--primary);
		color: var(--primary-foreground);
		font: inherit;
		font-weight: 500;
		line-height: 1;
		white-space: nowrap;
		text-decoration: none;
		cursor: pointer;
		box-shadow: var(--shadow-xs);
		transition:
			background-color 150ms,
			color 150ms,
			box-shadow 150ms;
	}
	.button:focus-visible {
		outline: none;
		box-shadow: 0 0 0 3px color-mix(in oklab, var(--ring) 50%, transparent);
		border-color: var(--ring);
	}
	.button:disabled,
	.button[aria-disabled='true'] {
		pointer-events: none;
		opacity: 0.5;
	}
	.button :global(svg) {
		width: 1rem;
		height: 1rem;
		flex-shrink: 0;
		pointer-events: none;
	}
	.button:has(> :global([data-icon='inline-start'])) {
		padding-inline-start: 0.75rem;
	}
	.button:has(> :global([data-icon='inline-end'])) {
		padding-inline-end: 0.75rem;
	}

	.button[data-variant='default']:hover {
		background: color-mix(in oklab, var(--primary) 90%, transparent);
	}
	.button[data-variant='secondary'] {
		background: var(--secondary);
		color: var(--secondary-foreground);
	}
	.button[data-variant='secondary']:hover {
		background: color-mix(in oklab, var(--secondary) 80%, transparent);
	}
	.button[data-variant='outline'] {
		background: var(--background);
		color: var(--foreground);
		border-color: var(--border);
	}
	.button[data-variant='outline']:hover,
	.button[data-variant='ghost']:hover,
	.button[data-variant='outline'][data-state='open'],
	.button[data-variant='ghost'][data-state='open'] {
		background: var(--accent);
		color: var(--accent-foreground);
	}
	.button[data-variant='ghost'] {
		background: transparent;
		color: var(--foreground);
		box-shadow: none;
	}
	.button[data-variant='destructive'] {
		background: var(--destructive);
		color: white;
	}
	.button[data-variant='destructive']:hover {
		background: color-mix(in oklab, var(--destructive) 90%, transparent);
	}
	.button[data-variant='link'] {
		background: transparent;
		color: var(--primary);
		box-shadow: none;
		text-underline-offset: 4px;
	}
	.button[data-variant='link']:hover {
		text-decoration: underline;
	}

	.button[data-size='sm'] {
		height: 2rem;
		padding-inline: 0.75rem;
		gap: 0.375rem;
		border-radius: var(--radius-md);
	}
	.button[data-size='lg'] {
		height: 2.5rem;
		padding-inline: 1.5rem;
	}
	.button[data-size='icon'] {
		width: 2.25rem;
		padding: 0;
	}
</style>
