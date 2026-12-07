<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLParagraphElement> = $props();
</script>

<p class={['empty-description', className]} {...rest}>
	{@render children?.()}
</p>

<style>
	.empty-description {
		color: var(--muted-foreground);
		line-height: 1.6;
	}
</style>
