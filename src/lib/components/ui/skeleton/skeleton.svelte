<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';

	let { class: className, ...rest }: HTMLAttributes<HTMLDivElement> = $props();
</script>

<div class={['skeleton', className]} aria-hidden="true" {...rest}></div>

<style>
	.skeleton {
		border-radius: var(--radius-md);
		background: var(--accent);
		animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
	}
	@keyframes pulse {
		50% {
			opacity: 0.5;
		}
	}
</style>
