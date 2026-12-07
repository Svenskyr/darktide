<script lang="ts">
	import LoaderCircleIcon from '@lucide/svelte/icons/loader-circle';
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, ...rest }: HTMLAttributes<HTMLSpanElement> = $props();
</script>

<span role="status" aria-label="Loading" class={['spinner', className]} {...rest}>
	<LoaderCircleIcon />
</span>

<style>
	.spinner {
		display: inline-flex;
		flex-shrink: 0;
		animation: spin 1s linear infinite;
	}
	.spinner :global(svg) {
		width: 1rem;
		height: 1rem;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
