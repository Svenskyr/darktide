<script lang="ts">
	import { Dialog as DialogPrimitive } from 'bits-ui';

	let { ref = $bindable(null), class: className, ...rest }: DialogPrimitive.TitleProps = $props();
</script>

<DialogPrimitive.Title bind:ref class={['ui-dialog-title', className]} {...rest} />

<style>
	:global(.ui-dialog-title) {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 600;
		line-height: 1;
	}
</style>
