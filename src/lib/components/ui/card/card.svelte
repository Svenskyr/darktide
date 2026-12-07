<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['card', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.card {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		padding-block: 1.5rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-xl);
		background: var(--card);
		color: var(--card-foreground);
		box-shadow: var(--shadow-sm);
	}
</style>
