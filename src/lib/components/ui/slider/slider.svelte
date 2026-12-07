<script lang="ts">
	import { Slider as SliderPrimitive, type SliderMultipleRootProps } from 'bits-ui';

	type Props = Omit<SliderMultipleRootProps, 'type' | 'value' | 'children' | 'child'> & {
		ref?: HTMLElement | null;
		/** One number per thumb: one for a single value, two for a range. */
		value: number[];
	};

	let { ref = $bindable(null), value = $bindable(), class: className, ...rest }: Props = $props();
</script>

<SliderPrimitive.Root bind:ref bind:value type="multiple" class={['ui-slider', className]} {...rest}>
	{#snippet children({ thumbItems })}
		<span class="ui-slider-track">
			<SliderPrimitive.Range class="ui-slider-range" />
		</span>
		{#each thumbItems as { index } (index)}
			<SliderPrimitive.Thumb {index} class="ui-slider-thumb" />
		{/each}
	{/snippet}
</SliderPrimitive.Root>

<style>
	/* Bits UI renders these elements, so the styles can't be scoped. */
	:global {
		.ui-slider {
			position: relative;
			display: flex;
			align-items: center;
			width: 100%;
			height: 1.25rem;
			touch-action: none;
			user-select: none;
		}
		.ui-slider[data-disabled] {
			opacity: 0.5;
		}
		.ui-slider-track {
			position: relative;
			flex-grow: 1;
			height: 0.375rem;
			overflow: hidden;
			border-radius: 999px;
			background: var(--muted);
		}
		.ui-slider-range {
			position: absolute;
			height: 100%;
			background: var(--primary);
		}
		.ui-slider-thumb {
			display: block;
			width: 1rem;
			height: 1rem;
			border: 1px solid var(--primary);
			border-radius: 999px;
			background: var(--background);
			box-shadow: var(--shadow-sm);
			cursor: grab;
			transition: box-shadow 150ms;
		}
		.ui-slider-thumb:focus-visible {
			outline: none;
			box-shadow: 0 0 0 3px color-mix(in oklch, var(--ring) 50%, transparent);
		}
	}
</style>
