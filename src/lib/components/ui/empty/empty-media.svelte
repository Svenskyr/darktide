<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['empty-media', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.empty-media {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		margin-bottom: 0.5rem;
		border-radius: var(--radius-lg);
		background: var(--muted);
		color: var(--foreground);
	}
	.empty-media :global(svg) {
		width: 1.5rem;
		height: 1.5rem;
	}
</style>
