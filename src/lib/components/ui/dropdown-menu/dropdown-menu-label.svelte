<script lang="ts">
	import { DropdownMenu as MenuPrimitive } from 'bits-ui';

	let { ref = $bindable(null), class: className, ...rest }: MenuPrimitive.GroupHeadingProps = $props();
</script>

<MenuPrimitive.GroupHeading bind:ref class={['ui-menu-label', className]} {...rest} />

<style>
	:global(.ui-menu-label) {
		padding: 0.375rem 0.5rem;
		font-weight: 500;
	}
</style>
