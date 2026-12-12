<script lang="ts">
	import { activeStacks, type BuffOption, type BuffState } from '#lib/buffs.js';
	import { Slider } from '#lib/components/ui/slider/index.js';

	let {
		options,
		buffs = $bindable()
	}: {
		options: BuffOption[];
		/** By BuffOption.key. */
		buffs: Record<string, BuffState>;
	} = $props();

	const toggled = $derived(options.filter((o) => o.toggle));
	const always = $derived(options.filter((o) => o.always && !o.toggle));

	const stateOf = (o: BuffOption) => buffs[o.key] ?? {};
	const update = (o: BuffOption, patch: BuffState) => (buffs[o.key] = { ...stateOf(o), ...patch });

	/** The option's name: its source, then the buff when a source has several. */
	function name(o: BuffOption) {
		const siblings = options.filter((x) => x.source.id === o.source.id && x.toggle === o.toggle);
		return siblings.length > 1 && o.label !== o.source.name ? `${o.source.name}: ${o.label}` : o.source.name;
	}

	const KIND = { talent: 'Talent', blessing: 'Blessing', perk: 'Perk' } as const;
</script>

{#if toggled.length}
	<ul class="buffs">
		{#each toggled as o (o.key)}
			{@const s = stateOf(o)}
			{@const stacks = activeStacks(o, s)}
			<li class={{ on: stacks > 0 }}>
				<div class="line">
					{#if o.maxStacks > 1}
						<span class="name">{name(o)}</span>
					{:else}
						<label class="name">
							<input type="checkbox" checked={!!s.active} onchange={(e) => update(o, { active: e.currentTarget.checked })} />
							{name(o)}
						</label>
					{/if}
					<span class="tags">
						{#if o.target}<span class="tag target">on enemy</span>{/if}
						<span class="tag">{KIND[o.source.kind]}</span>
					</span>
				</div>
				{#if o.condition}<p class="condition">{o.condition}</p>{/if}
				{#if o.maxStacks > 1}
					<div class="slider">
						<Slider
							aria-label="{name(o)} stacks"
							min={0}
							max={o.maxStacks}
							step={1}
							bind:value={() => [stacks], (v) => update(o, { stacks: v[0], active: v[0] > 0 })}
						/>
						<span class="value">{stacks}/{o.maxStacks}</span>
					</div>
				{/if}
				{#if o.lerp && stacks > 0}
					<div class="slider">
						<Slider
							aria-label="{name(o)} strength"
							min={0}
							max={100}
							step={5}
							bind:value={() => [Math.round((s.lerp ?? 1) * 100)], (v) => update(o, { lerp: v[0] / 100 })}
						/>
						<span class="value">{Math.round((s.lerp ?? 1) * 100)}%</span>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{:else}
	<p class="muted">Nothing to switch on. Pick talents or blessings with conditional effects.</p>
{/if}

{#if always.length}
	<details class="always">
		<summary>Always on ({always.length})</summary>
		<ul>
			{#each always as o (o.key)}
				<li>{name(o)} <span class="tag">{KIND[o.source.kind]}</span></li>
			{/each}
		</ul>
	</details>
{/if}

<style>
	.buffs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.375rem;
	}
	.buffs li {
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		padding: 0.375rem 0.5rem;
		font-size: 0.875rem;
	}
	.buffs li.on {
		border-color: var(--ring);
		background: var(--accent);
	}
	.line {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
	}
	.name {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		cursor: pointer;
	}
	.tags {
		display: flex;
		gap: 0.25rem;
		flex-shrink: 0;
	}
	.tag {
		font-size: 0.6875rem;
		color: var(--muted-foreground);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		padding: 0 0.25rem;
	}
	.tag.target {
		color: var(--destructive);
	}
	.condition {
		margin: 0.125rem 0 0;
		color: var(--muted-foreground);
		font-size: 0.75rem;
	}
	.slider {
		display: grid;
		grid-template-columns: 1fr 3.5rem;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.25rem;
	}
	.value {
		font-variant-numeric: tabular-nums;
		text-align: right;
		font-size: 0.8125rem;
	}
	.always {
		margin-top: 0.5rem;
		font-size: 0.875rem;
	}
	.always summary {
		cursor: pointer;
		color: var(--muted-foreground);
	}
	.always ul {
		margin: 0.25rem 0 0;
		padding-left: 1rem;
	}
	.muted {
		color: var(--muted-foreground);
		font-size: 0.875rem;
		margin: 0;
	}
</style>
