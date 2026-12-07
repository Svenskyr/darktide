<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['card-header', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.card-header {
		display: grid;
		grid-auto-rows: min-content;
		grid-template-rows: auto auto;
		align-items: start;
		gap: 0.375rem;
		padding-inline: 1.5rem;
	}
	.card-header:has(> :global(.card-action)) {
		grid-template-columns: 1fr auto;
	}
</style>
