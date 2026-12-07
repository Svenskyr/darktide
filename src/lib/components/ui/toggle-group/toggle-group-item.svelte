<script lang="ts">
	import { ToggleGroup as ToggleGroupPrimitive } from 'bits-ui';

	let { ref = $bindable(null), class: className, ...rest }: ToggleGroupPrimitive.ItemProps = $props();
</script>

<ToggleGroupPrimitive.Item bind:ref class={['ui-toggle-group-item', className]} {...rest} />
