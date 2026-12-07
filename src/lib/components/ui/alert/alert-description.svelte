<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['alert-description', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.alert-description {
		grid-column-start: 2;
		display: grid;
		justify-items: start;
		gap: 0.25rem;
		color: var(--muted-foreground);
	}
</style>
