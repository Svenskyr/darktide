<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['dialog-footer', className]} {...rest}>
	{@render children?.()}
</div>

<style>
	.dialog-footer {
		display: flex;
		flex-direction: column-reverse;
		gap: 0.5rem;
	}
	@media (min-width: 640px) {
		.dialog-footer {
			flex-direction: row;
			justify-content: flex-end;
		}
	}
</style>
