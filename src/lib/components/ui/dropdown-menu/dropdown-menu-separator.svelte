<script lang="ts">
	import { DropdownMenu as MenuPrimitive } from 'bits-ui';

	let { ref = $bindable(null), class: className, ...rest }: MenuPrimitive.SeparatorProps = $props();
</script>

<MenuPrimitive.Separator bind:ref class={['ui-menu-separator', className]} {...rest} />

<style>
	:global(.ui-menu-separator) {
		height: 1px;
		margin: 0.25rem -0.25rem;
		background: var(--border);
	}
</style>
