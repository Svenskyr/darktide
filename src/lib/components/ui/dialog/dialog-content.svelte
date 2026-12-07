<script lang="ts">
	import { Dialog as DialogPrimitive, type WithoutChildrenOrChild } from 'bits-ui';
	import XIcon from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';

	let {
		ref = $bindable(null),
		class: className,
		showClose = true,
		children,
		...rest
	}: WithoutChildrenOrChild<DialogPrimitive.ContentProps> & {
		children?: Snippet;
		showClose?: boolean;
	} = $props();
</script>

<DialogPrimitive.Portal>
	<DialogPrimitive.Overlay class="ui-dialog-overlay" />
	<DialogPrimitive.Content bind:ref class={['ui-dialog-content', className]} {...rest}>
		{@render children?.()}
		{#if showClose}
			<DialogPrimitive.Close class="ui-dialog-close">
				<XIcon />
				<span class="sr-only">Close</span>
			</DialogPrimitive.Close>
		{/if}
	</DialogPrimitive.Content>
</DialogPrimitive.Portal>

<style>
	/* Bits UI renders these elements, so the styles can't be scoped. */
	:global {
		.ui-dialog-overlay {
			position: fixed;
			inset: 0;
			z-index: 50;
			background: rgb(0 0 0 / 0.5);
		}
		.ui-dialog-content {
			position: fixed;
			top: 50%;
			left: 50%;
			z-index: 50;
			display: grid;
			gap: 1rem;
			width: 100%;
			max-width: calc(100% - 2rem);
			padding: 1.5rem;
			translate: -50% -50%;
			border: 1px solid var(--border);
			border-radius: var(--radius-lg);
			background: var(--background);
			color: var(--foreground);
			box-shadow: var(--shadow-lg);
		}
		@media (min-width: 640px) {
			.ui-dialog-content {
				max-width: 32rem;
			}
		}
		.ui-dialog-overlay[data-state='open'] {
			animation: ui-dialog-fade-in 150ms ease-out;
		}
		.ui-dialog-overlay[data-state='closed'] {
			animation: ui-dialog-fade-out 150ms ease-in;
		}
		.ui-dialog-content[data-state='open'] {
			animation: ui-dialog-zoom-in 150ms ease-out;
		}
		.ui-dialog-content[data-state='closed'] {
			animation: ui-dialog-zoom-out 150ms ease-in;
		}
		.ui-dialog-close {
			position: absolute;
			top: 1rem;
			right: 1rem;
			display: inline-flex;
			padding: 0;
			border: 0;
			border-radius: var(--radius-sm);
			background: none;
			color: inherit;
			opacity: 0.7;
			cursor: pointer;
			transition: opacity 150ms;
		}
		.ui-dialog-close:hover {
			opacity: 1;
		}
		.ui-dialog-close svg {
			width: 1rem;
			height: 1rem;
		}
		@keyframes ui-dialog-fade-in {
			from {
				opacity: 0;
			}
		}
		@keyframes ui-dialog-fade-out {
			to {
				opacity: 0;
			}
		}
		@keyframes ui-dialog-zoom-in {
			from {
				opacity: 0;
				scale: 0.95;
			}
		}
		@keyframes ui-dialog-zoom-out {
			to {
				opacity: 0;
				scale: 0.95;
			}
		}
	}
	@media (prefers-reduced-motion: reduce) {
		:global(:is(.ui-dialog-overlay, .ui-dialog-content)[data-state]) {
			animation: none;
		}
	}
</style>
