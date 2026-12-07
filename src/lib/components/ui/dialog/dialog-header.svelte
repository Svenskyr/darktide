<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['dialog-header', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.dialog-header {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding-inline-end: 1.5rem;
	}
</style>
