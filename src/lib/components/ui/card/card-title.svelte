<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLHeadingElement> = $props();
</script>

<h3 class={['card-title', className]} {...rest}>
	{@render children?.()}
</h3>

<style>
	.card-title {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1;
	}
</style>
