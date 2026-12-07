<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['empty', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1.5rem;
		min-width: 0;
		padding: 3rem 1.5rem;
		border: 1px dashed var(--border);
		border-radius: var(--radius-lg);
		text-align: center;
		text-wrap: balance;
	}
</style>
