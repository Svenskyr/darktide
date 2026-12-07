<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['card-action', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.card-action {
		grid-column-start: 2;
		grid-row: 1 / span 2;
		align-self: start;
		justify-self: end;
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
</style>
