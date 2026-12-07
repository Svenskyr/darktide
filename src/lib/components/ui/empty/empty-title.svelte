<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['empty-title', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.empty-title {
		font-size: 1.125rem;
		font-weight: 500;
		letter-spacing: -0.01em;
	}
</style>
