<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['alert-title', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.alert-title {
		grid-column-start: 2;
		min-height: 1rem;
		font-weight: 500;
		line-height: 1.25rem;
	}
</style>
