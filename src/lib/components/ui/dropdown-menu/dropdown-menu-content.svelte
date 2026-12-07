<script lang="ts">
	import { DropdownMenu as MenuPrimitive } from 'bits-ui';

	let {
		ref = $bindable(null),
		sideOffset = 4,
		class: className,
		...rest
	}: MenuPrimitive.ContentProps = $props();
</script>

<MenuPrimitive.Portal>
	<MenuPrimitive.Content bind:ref {sideOffset} class={['ui-menu-content', className]} {...rest} />
</MenuPrimitive.Portal>

<style>
	/* Bits UI renders these elements, so the styles can't be scoped. */
	:global {
		.ui-menu-content {
			z-index: 50;
			min-width: 8rem;
			max-height: var(--bits-menu-content-available-height);
			overflow-x: hidden;
			overflow-y: auto;
			padding: 0.25rem;
			border: 1px solid var(--border);
			border-radius: var(--radius-md);
			background: var(--popover);
			color: var(--popover-foreground);
			box-shadow: var(--shadow-lg);
			transform-origin: var(--bits-menu-content-transform-origin);
			outline: none;
		}
		.ui-menu-content[data-state='open'] {
			animation: ui-menu-in 100ms ease-out;
		}
		@keyframes ui-menu-in {
			from {
				opacity: 0;
				scale: 0.95;
			}
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.ui-menu-content[data-state]) {
			animation: none;
		}
	}
</style>
