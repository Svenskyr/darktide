<script lang="ts">
	import { Dialog as DialogPrimitive } from 'bits-ui';

	let { ref = $bindable(null), class: className, ...rest }: DialogPrimitive.DescriptionProps = $props();
</script>

<DialogPrimitive.Description bind:ref class={['ui-dialog-description', className]} {...rest} />

<style>
	:global(.ui-dialog-description) {
		margin: 0;
		color: var(--muted-foreground);
	}
</style>
