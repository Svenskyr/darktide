<script lang="ts">
	import { LinkPreview as HoverCardPrimitive } from 'bits-ui';

	let {
		ref = $bindable(null),
		sideOffset = 4,
		align = 'start',
		class: className,
		...rest
	}: HoverCardPrimitive.ContentProps = $props();
</script>

<HoverCardPrimitive.Portal>
	<HoverCardPrimitive.Content bind:ref {sideOffset} {align} class={['ui-hover-card-content', className]} {...rest} />
</HoverCardPrimitive.Portal>

<style>
	/* Bits UI renders these elements, so the styles can't be scoped. */
	:global {
		.ui-hover-card-content {
			z-index: 50;
			max-width: min(28rem, var(--bits-link-preview-content-available-width));
			padding: 0.75rem;
			border: 1px solid var(--border);
			border-radius: var(--radius-md);
			background: var(--popover);
			color: var(--popover-foreground);
			box-shadow: var(--shadow-lg);
			transform-origin: var(--bits-link-preview-content-transform-origin);
			outline: none;
		}
		.ui-hover-card-content[data-state='open'] {
			animation: ui-hover-card-in 100ms ease-out;
		}
		@keyframes ui-hover-card-in {
			from {
				opacity: 0;
				scale: 0.95;
			}
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.ui-hover-card-content[data-state]) {
			animation: none;
		}
	}
</style>
