<script lang="ts">
	import { DropdownMenu as MenuPrimitive } from 'bits-ui';

	let {
		ref = $bindable(null),
		variant = 'default',
		class: className,
		...rest
	}: MenuPrimitive.ItemProps & { variant?: 'default' | 'destructive' } = $props();
</script>

<MenuPrimitive.Item bind:ref data-variant={variant} class={['ui-menu-item', className]} {...rest} />

<style>
	:global {
		.ui-menu-item {
			position: relative;
			display: flex;
			align-items: center;
			gap: 0.5rem;
			padding: 0.375rem 0.5rem;
			border-radius: var(--radius-sm);
			outline: none;
			cursor: default;
			user-select: none;
		}
		.ui-menu-item[data-highlighted] {
			background: var(--accent);
			color: var(--accent-foreground);
		}
		.ui-menu-item[data-variant='destructive'] {
			color: var(--destructive);
		}
		.ui-menu-item[data-variant='destructive'][data-highlighted] {
			background: color-mix(in oklab, var(--destructive) 10%, transparent);
			color: var(--destructive);
		}
		.ui-menu-item[data-disabled] {
			pointer-events: none;
			opacity: 0.5;
		}
		.ui-menu-item svg {
			width: 1rem;
			height: 1rem;
			flex-shrink: 0;
			pointer-events: none;
			color: var(--muted-foreground);
		}
		.ui-menu-item[data-variant='destructive'] svg {
			color: inherit;
		}
	}
</style>
