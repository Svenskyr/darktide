<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['card-content', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.card-content {
		padding-inline: 1.5rem;
	}
</style>
