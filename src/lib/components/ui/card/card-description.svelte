<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLParagraphElement> = $props();
</script>

<p class={['card-description', className]} {...rest}>
	{@render children?.()}
</p>

<style>
	.card-description {
		color: var(--muted-foreground);
		font-size: 0.875rem;
	}
</style>
