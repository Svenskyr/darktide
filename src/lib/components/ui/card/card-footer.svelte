<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['card-footer', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.card-footer {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding-inline: 1.5rem;
	}
</style>
