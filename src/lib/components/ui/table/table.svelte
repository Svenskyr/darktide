<script lang="ts">
	import type { HTMLTableAttributes } from 'svelte/elements';

	let { class: className, children, ...rest }: HTMLTableAttributes = $props();
</script>

<!-- Write plain <caption>, <thead>, <tbody>, <tr>, <th> and <td> inside; this styles them. -->
<div class="table-container">
	<table class={['table', className]} {...rest}>
		{@render children?.()}
	</table>
</div>

<style>
	.table-container {
		position: relative;
		width: 100%;
		overflow-x: auto;
	}
	.table {
		width: 100%;
		border-collapse: collapse;
		caption-side: bottom;
		font-size: 0.875rem;
	}
	.table :global(caption) {
		margin-top: 1rem;
		color: var(--muted-foreground);
	}
	.table :global(tr) {
		border-bottom: 1px solid var(--border);
		transition: background-color 150ms;
	}
	.table :global(tbody tr:last-child) {
		border-bottom: 0;
	}
	.table :global(tbody tr:hover) {
		background: color-mix(in oklab, var(--muted) 50%, transparent);
	}
	.table :global(th) {
		height: 2.5rem;
		padding-inline: 0.5rem;
		color: var(--foreground);
		font-weight: 500;
		text-align: left;
		vertical-align: middle;
		white-space: nowrap;
	}
	.table :global(td) {
		padding: 0.5rem;
		vertical-align: middle;
		white-space: nowrap;
	}
	.table :global(:is(th, td)[data-align='end']) {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
</style>
