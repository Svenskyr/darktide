<script lang="ts">
	import {
		encodePicks,
		freeChoices,
		nodeStatus,
		orphans,
		pointsSpent,
		removalOrphans,
		sanitizePicks,
		setChoice,
		talentTree,
		togglePick,
		type NodeStatus,
		type Tree,
		type TreeNode
	} from '#lib/talent-tree.js';

	let {
		archetype,
		tree: entries = $bindable()
	}: {
		archetype: string;
		/** Chosen nodes, as talent-tree.ts writes them. */
		tree: string[];
	} = $props();

	// Screenshots of the in-game tree, cropped and laid out by scripts/talent-trees.ts.
	const images = import.meta.glob<string>('../../assets/talent-trees/*.webp', {
		eager: true,
		query: '?url',
		import: 'default'
	});

	const tree = $derived(talentTree(archetype)) as Tree;
	const image = $derived(images[`../../assets/talent-trees/${archetype}.webp`]);
	const picks = $derived(sanitizePicks(tree, entries));
	const spent = $derived(pointsSpent(picks));
	const orphaned = $derived(orphans(tree, picks));
	const statuses = $derived(new Map(tree.nodes.map((n) => [n.id, nodeStatus(tree, picks, n.id)])));

	const setPicks = (p: ReadonlyMap<string, number>) => (entries = encodePicks(p, tree));

	// The node the details panel shows: hovered, else the last one clicked or
	// focused. An id from another class's tree finds no node.
	let hovered = $state<string | null>(null);
	let focused = $state<string | null>(null);
	const shown = $derived.by(() => {
		const id = hovered ?? focused;
		return id ? tree.byId.get(id) : undefined;
	});
	// What removing the hovered node would cut off from the start.
	const cascade = $derived(hovered && picks.has(hovered) ? new Set(removalOrphans(tree, picks, hovered)) : new Set<string>());

	let query = $state('');
	const matches = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return null;
		return new Set(
			tree.nodes
				.filter((n) => {
					const t = n.talent ? tree.talents[n.talent] : undefined;
					return t && (t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));
				})
				.map((n) => n.id)
		);
	});

	let fit = $state<'width' | 'height'>('width');

	const TYPE_NAMES: Record<string, string> = {
		start: 'Starting node',
		ability: 'Ability',
		ability_choice: 'Ability (combat ability or blitz)',
		ability_modifier: 'Ability modifier',
		ability_choice_modifier: 'Ability modifier',
		tactical: 'Blitz',
		tactical_modifier: 'Blitz modifier',
		aura: 'Aura',
		aura_modifier: 'Aura modifier',
		keystone: 'Keystone',
		keystone_small: 'Keystone',
		keystone_modifier: 'Keystone modifier',
		stat: 'Stat node',
		iconic: 'Stat node',
		default: 'Talent',
		broker_stimm: 'Stimm'
	};
	const SLOT_NAMES: Record<string, string> = { slot_combat_ability: 'Combat ability', slot_grenade_ability: 'Blitz' };

	// Frame shapes, to clip each node's tile to.
	const shape = (type: string) =>
		type.startsWith('ability')
			? type.startsWith('ability_choice')
				? 'round'
				: 'hex'
			: type.startsWith('tactical')
				? 'square'
				: type === 'broker_stimm'
					? 'diamond'
					: 'round';

	const nameOf = (id: string) => {
		const n = tree.byId.get(id);
		return (n?.talent && tree.talents[n.talent]?.name) ?? 'another talent';
	};

	function statusText(status: NodeStatus, node: TreeNode): string {
		if (node.type === 'start') return 'Always chosen.';
		switch (status.kind) {
			case 'chosen':
				return orphaned.has(node.id)
					? 'Not linked to the start: choose a talent above it, or click to remove it. It still counts.'
					: 'Click to remove.';
			case 'available':
				return 'Click to choose.';
		}
		switch (status.reason) {
			case 'path':
				return 'Choose a talent linked above it first.';
			case 'points':
				return `All ${tree.points} points are spent.`;
			case 'slot':
				return 'The combat ability and blitz slots are both taken.';
			case 'exclusive':
				return `Only one of these: ${nameOf(status.by)} is chosen.`;
			case 'incompatible':
				return `Can't be taken with ${nameOf(status.by)}.`;
		}
	}

	/** Stat nodes are drawn far smaller than their layout size. */
	const isSmall = (n: TreeNode) => n.type === 'stat' || n.type === 'iconic';

	/** How far a node's frame reaches from its centre, as a share of its size. */
	const reach = (n: TreeNode) => (isSmall(n) ? 0.2 : 0.53);

	/**
	 * The rings the game draws on a chosen node's frame, as shares of the
	 * node's size: measured off an in-game screenshot. Square frames light up
	 * at their outer edge and around the icon.
	 */
	function rings(n: TreeNode): number[] {
		if (isSmall(n)) return [0.15];
		switch (shape(n.type)) {
			case 'square':
				return [0.36, 0.295];
			case 'round':
				return [0.32];
			default:
				return [0.37];
		}
	}

	/** Chain links along a diagonal of a node, from corner to corner: alternately face-on and edge-on. */
	function chainLinks(n: TreeNode) {
		const step = n.size * 0.08;
		const half = n.size * 0.4;
		const links: { x: number; y: number; angle: number; face: boolean }[] = [];
		for (const angle of [45, -45]) {
			const [ux, uy] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
			for (let i = 0, t = -half; t <= half; i++, t += step)
				links.push({ x: n.x + ux * t, y: n.y + uy * t, angle, face: i % 2 === 0 });
		}
		return { links, step };
	}

	/** A ring of a node's frame shape, as SVG polygon points (round frames use a circle). */
	function ringPoints(n: TreeNode, r: number) {
		const { x, y } = n;
		const pts =
			shape(n.type) === 'hex'
				? [[-1, 0], [-0.5, -0.87], [0.5, -0.87], [1, 0], [0.5, 0.87], [-0.5, 0.87]]
				: shape(n.type) === 'diamond'
					? [[0, -1], [1, 0], [0, 1], [-1, 0]]
					: [[-1, -1], [1, -1], [1, 1], [-1, 1]];
		return pts.map(([px, py]) => `${x + px * r},${y + py * r}`).join(' ');
	}

	/** What the marks layer draws on a node: the chosen ring, or the chains of a node another choice rules out. */
	function mark(n: TreeNode, status: NodeStatus): 'chosen' | 'doomed' | 'orphan' | 'match' | 'chains' | null {
		if (cascade.has(n.id)) return 'doomed';
		if (orphaned.has(n.id)) return 'orphan';
		if (n.type !== 'start' && status.kind === 'chosen') return 'chosen';
		if (matches?.has(n.id)) return 'match';
		if (status.kind === 'locked' && status.reason !== 'path' && status.reason !== 'points') return 'chains';
		return null;
	}

	/** Where a line meets a node, as a share of its frame's reach. */
	const EDGE = 0.75;

	// Links, parent to child, with how the game would colour them.
	const links = $derived(
		tree.nodes.flatMap((child) =>
			child.parents.flatMap((pid) => {
				const parent = tree.byId.get(pid)!;
				const parentOn = parent.type === 'start' || picks.has(pid);
				// The game only lights links between chosen nodes; links among orphans show red.
				const state = parentOn && picks.has(child.id) ? (orphaned.has(child.id) ? 'orphan' : 'chosen') : null;
				// The screenshot leaves out links drawn only once the parent is chosen.
				if (!state && !(child.hiddenLink && parentOn)) return [];
				const [ox, oy] = parent.connector ?? [0, 0];
				const [x1, y1, x2, y2] = [parent.x + ox, parent.y + oy, child.x, child.y];
				// From frame edge to frame edge: the tiles don't cover the lines.
				const len = Math.hypot(x2 - x1, y2 - y1) || 1;
				const from = ox || oy ? 0 : parent.size * reach(parent) * EDGE;
				const to = child.size * reach(child) * EDGE;
				const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
				return [
					{
						key: `${pid}-${child.id}`,
						x1: x1 + ux * from,
						y1: y1 + uy * from,
						x2: x2 - ux * to,
						y2: y2 - uy * to,
						state: state ?? 'locked'
					}
				];
			})
		)
	);

	/**
	 * Where a node's tile goes, and the part of the image it shows: the node's
	 * square, a little larger than its frame.
	 */
	function tile(n: TreeNode) {
		const s = n.size * reach(n) * 2.1;
		const { width: w, height: h } = tree;
		const left = n.x - s / 2;
		const top = n.y - s / 2;
		return {
			box: `left: ${(left / w) * 100}%; top: ${(top / h) * 100}%; width: ${(s / w) * 100}%; height: ${(s / h) * 100}%`,
			image: [
				`background-image: url(${image})`,
				`background-size: ${(w / s) * 100}% ${(h / s) * 100}%`,
				`background-position: ${(left / (w - s)) * 100}% ${(top / (h - s)) * 100}%`
			].join('; ')
		};
	}

	function toggle(id: string) {
		focused = id;
		const node = tree.byId.get(id)!;
		if (node.type === 'start') return;
		setPicks(togglePick(tree, picks, id));
	}
</script>

<div class="talent-tree" style="--chosen: {tree.colors.chosen};">
	<div class="toolbar">
		<span class={['points', { full: spent === tree.points }]}>
			<strong>{spent}</strong> / {tree.points} points
		</span>
		<input type="search" placeholder="Search talents" bind:value={query} aria-label="Search talents" />
		{#if matches}<span class="muted">{matches.size} found</span>{/if}
		<div class="spacer"></div>
		<div class="fit" role="group" aria-label="Zoom">
			<button type="button" aria-pressed={fit === 'width'} onclick={() => (fit = 'width')}>Fit width</button>
			<button type="button" aria-pressed={fit === 'height'} onclick={() => (fit = 'height')}>Fit height</button>
		</div>
		{#if orphaned.size}
			<span class="warn">{orphaned.size} unlinked</span>
		{/if}
		<button type="button" class="clear" disabled={!spent} onclick={() => setPicks(new Map())}>Clear</button>
	</div>

	<div class="body">
		<div class="viewport">
			<div
				class={['stage', `fit-${fit}`]}
				style="aspect-ratio: {tree.width} / {tree.height}; --max-width: {tree.width * 0.8}px"
				role="group"
				aria-label="Talent tree"
			>
				<img src={image} alt="" draggable="false" />
				<svg viewBox="0 0 {tree.width} {tree.height}" aria-hidden="true">
					
					<!-- Black out the screenshot's nodes: the tiles above draw them, dimmed or lit. -->
					{#each tree.nodes as n (n.id)}
						{#if shape(n.type) === 'square'}
							<rect x={n.x - n.size * 0.52} y={n.y - n.size * 0.52} width={n.size * 1.04} height={n.size * 1.04} />
						{:else}
							<circle cx={n.x} cy={n.y} r={n.size * (reach(n) + 0.03)} />
						{/if}
					{/each}
					{#each links as l (l.key)}
						{#if l.state === 'chosen'}
							<!-- As in game: a pale core in blue edges. -->
							<g class="tube">
								{#each ['edge-3', 'edge-2', 'edge-1', 'core'] as part (part)}
									<line class={part} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
								{/each}
							</g>
						{:else if l.state === 'orphan'}
							<line class="orphan" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
						{:else}
							<!-- As the screenshot draws links: black with faint edges. -->
							<line class="locked-edge" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
							<line class="locked" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
						{/if}
					{/each}
				</svg>
				{#each tree.nodes as n (n.id)}
					{@const status = statuses.get(n.id)!}
					{@const name = n.talent ? (tree.talents[n.talent]?.name ?? n.talent) : 'Start'}
					{@const t = tile(n)}
					<button
						type="button"
						class={[
							'node',
							shape(n.type),
							status.kind,
							{
								start: n.type === 'start',
								doomed: cascade.has(n.id),
								orphan: orphaned.has(n.id),
								match: matches?.has(n.id),
								faded: matches && !matches.has(n.id)
							}
						]}
						style={t.box}
						aria-label={name}
						aria-pressed={n.type === 'start' ? undefined : status.kind === 'chosen'}
						aria-disabled={status.kind === 'locked'}
						onclick={() => toggle(n.id)}
						onpointerenter={() => (hovered = n.id)}
						onpointerleave={() => hovered === n.id && (hovered = null)}
						onfocus={() => (focused = n.id)}
					>
						<span class="tile" style={t.image}></span>
						<span class="icon" style={t.image}></span>
					</button>
				{/each}
				<svg class="marks" viewBox="0 0 {tree.width} {tree.height}" aria-hidden="true">
					{#each tree.nodes as n (n.id)}
						{@const m = mark(n, statuses.get(n.id)!)}
						{#if m === 'chains'}
							{@const { links, step } = chainLinks(n)}
							<g class={['chains', { faded: matches && !matches.has(n.id) }]}>
								{#each links as l, i (i)}
									{#if l.face}
										<ellipse
											cx={l.x}
											cy={l.y}
											rx={step * 0.72}
											ry={step * 0.4}
											stroke-width={step * 0.26}
											transform="rotate({l.angle} {l.x} {l.y})"
										/>
									{:else}
										<line
											x1={l.x - step * 0.7}
											y1={l.y}
											x2={l.x + step * 0.7}
											y2={l.y}
											stroke-width={step * 0.3}
											transform="rotate({l.angle} {l.x} {l.y})"
										/>
									{/if}
								{/each}
							</g>
						{:else if m}
							<g class={['ring', m]}>
								{#each rings(n) as share (share)}
									{@const r = n.size * share}
									{#each ['band', 'core'] as part (part)}
										{#if shape(n.type) === 'round' || isSmall(n)}
											<circle class={part} cx={n.x} cy={n.y} {r} />
										{:else}
											<polygon class={part} points={ringPoints(n, r)} />
										{/if}
									{/each}
								{/each}
							</g>
						{/if}
					{/each}
				</svg>
			</div>
		</div>

		<aside class="details" aria-live="polite">
			{#if shown}
				{@const status = statuses.get(shown.id)!}
				{@const text = shown.talent ? tree.talents[shown.talent] : undefined}
				<p class="type">{TYPE_NAMES[shown.type] ?? shown.type}</p>
				<h3>{text?.name ?? 'Start'}</h3>
				{#if text}<p class="description">{text.description}</p>{/if}
				<p class={['status', status.kind]}>{statusText(status, shown)}</p>
				{#if hovered === shown.id && cascade.size}
					<p class="warn">Removing it leaves {[...cascade].map(nameOf).join(', ')} unlinked.</p>
				{/if}
				{#if shown.choices && picks.has(shown.id)}
					{@const free = freeChoices(tree, picks, shown.id)}
					<div class="choices" role="group" aria-label="Slot">
						{#each shown.choices as slot, i (slot)}
							<button
								type="button"
								aria-pressed={picks.get(shown.id) === i}
								disabled={picks.get(shown.id) !== i && !free.includes(i)}
								onclick={() => setPicks(setChoice(tree, picks, shown.id, i))}>{SLOT_NAMES[slot] ?? slot}</button
							>
						{/each}
					</div>
				{/if}
			{:else}
				<p class="muted">
					Hover a talent to read it. Click to choose it, or click a chosen one to remove it. Talents below a removed one
					stay chosen and show red until linked up again.
				</p>
			{/if}
		</aside>
	</div>
</div>

<style>
	.talent-tree {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		min-height: 0;
		height: 100%;
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.75rem;
		font-size: 0.875rem;
	}
	.toolbar input {
		width: 14rem;
		max-width: 100%;
	}
	.points {
		font-variant-numeric: tabular-nums;
	}
	.points.full strong {
		color: var(--chosen);
	}
	.spacer {
		flex: 1;
	}
	.fit {
		display: inline-flex;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		overflow: hidden;
	}
	.fit button,
	.clear,
	.choices button {
		font: inherit;
		font-size: 0.8125rem;
		padding: 0.25rem 0.625rem;
		border: 0;
		background: none;
		color: inherit;
		cursor: pointer;
	}
	.fit button[aria-pressed='true'],
	.choices button[aria-pressed='true'] {
		background: var(--accent, var(--muted));
		font-weight: 500;
	}
	.clear {
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
	}
	.clear:disabled,
	.choices button:disabled {
		opacity: 0.5;
		cursor: default;
	}

	.body {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 19rem;
		gap: 1rem;
	}
	@media (max-width: 50rem) {
		.body {
			grid-template-columns: 1fr;
			grid-template-rows: minmax(0, 1fr) auto;
		}
	}
	.viewport {
		overflow: auto;
		container-type: size;
		background: #000;
		border-radius: var(--radius-md);
		min-height: 0;
	}
	.stage {
		position: relative;
		isolation: isolate;
		margin-inline: auto;
		user-select: none;
	}
	.stage.fit-width {
		width: min(100%, var(--max-width));
	}
	.stage.fit-height {
		height: 100cqh;
	}
	.stage img,
	.stage svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
	svg :is(circle, rect) {
		fill: #000;
	}
	line {
		stroke-linecap: round;
	}
	/* Widths and colours off an in-game screenshot, where a layout unit is a pixel. */
	.tube .edge-3 {
		stroke: rgb(72 96 119 / 0.8);
		stroke-width: 10;
	}
	.tube .edge-2 {
		stroke: rgb(40 88 132);
		stroke-width: 8;
	}
	.tube .edge-1 {
		stroke: rgb(64 142 214);
		stroke-width: 6;
	}
	.tube .core {
		stroke: var(--chosen);
		stroke-width: 4;
	}
	
	line.orphan {
		stroke: rgb(200 50 50);
		stroke-width: 5;
	}
	line.locked-edge {
		stroke: rgb(70 70 72);
		stroke-width: 9;
	}
	line.locked {
		stroke: #000;
		stroke-width: 6;
	}

	/*
	 * Tiles are cut from a black image: lightening lets the black around each
	 * frame show the lines beneath.
	 */
	.node {
		position: absolute;
		mix-blend-mode: lighten;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}
	/* The icon is the image again, cut to the icon inside the frame, so it can light up alone. */
	.tile,
	.icon {
		position: absolute;
		inset: 0;
		background-repeat: no-repeat;
		transition: filter 120ms;
	}
	.node.round .tile {
		clip-path: circle(47%);
	}
	.node.hex .tile {
		clip-path: polygon(26% 4%, 74% 4%, 98% 50%, 74% 96%, 26% 96%, 2% 50%);
	}
	.node.square .tile {
		clip-path: inset(5%);
	}
	.node.diamond .tile {
		clip-path: polygon(50% 2%, 98% 50%, 50% 98%, 2% 50%);
	}
	.node.round .icon {
		clip-path: circle(25%);
	}
	.node.hex .icon {
		clip-path: polygon(36% 24%, 64% 24%, 78% 50%, 64% 76%, 36% 76%, 22% 50%);
	}
	.node.square .icon {
		clip-path: inset(23%);
	}
	.node.diamond .icon {
		clip-path: polygon(50% 24%, 76% 50%, 50% 76%, 24% 50%);
	}
	/* In game, icons sit dark until chosen, then light up pale. */
	.node .icon {
		filter: brightness(0.7);
	}
	.node.locked .tile {
		filter: brightness(0.75);
	}
	.node.locked .icon {
		filter: brightness(0.5) saturate(0.8);
	}
	.node.chosen .icon {
		filter: brightness(2.6) saturate(0.85);
	}
	.node.start .icon {
		filter: none;
	}
	.node.start {
		cursor: default;
	}
	.node.locked {
		cursor: not-allowed;
	}
	.node:hover .icon {
		filter: brightness(1.8);
	}
	.node.chosen:hover .icon {
		filter: brightness(3);
	}
	.node.locked:hover .icon {
		filter: brightness(0.8);
	}
	.node:focus-visible {
		outline: 2px solid var(--chosen);
		outline-offset: 2px;
		border-radius: 50%;
	}
	.node.orphan .icon,
	.node.orphan:hover .icon {
		filter: brightness(1.6) sepia(1) hue-rotate(-40deg) saturate(3);
	}
	.node.doomed .icon {
		filter: brightness(1.4) sepia(1) hue-rotate(-40deg) saturate(3);
	}
	.node.faded {
		opacity: 0.3;
	}

	/* Above the tiles: rings on chosen nodes, chains on ruled-out ones. */
	.marks {
		z-index: 1;
	}
	.marks :is(circle, polygon) {
		fill: none;
	}
	.ring .band {
		stroke: rgb(64 142 214);
		stroke-width: 4;
	}
	.ring .core {
		stroke: var(--chosen);
		stroke-width: 1.6;
	}
	.ring:is(.doomed, .orphan) .band {
		stroke: rgb(200 50 50);
	}
	.ring:is(.doomed, .orphan) .core {
		stroke: rgb(255 190 180);
	}
	.ring.doomed {
		opacity: 0.7;
	}
	.ring.match .band {
		stroke: rgb(210 150 40);
	}
	.ring.match .core {
		stroke: rgb(255 230 160);
	}
	/* Crossed chains, as the game lays over a node another choice rules out. */
	.chains {
		filter: drop-shadow(0 0 1.5px rgb(0 0 0));
	}
	.chains ellipse {
		fill: none;
		stroke: rgb(156 112 84);
	}
	.chains line {
		stroke: rgb(110 76 56);
		stroke-linecap: round;
	}
	.chains.faded {
		opacity: 0.3;
	}

	.details {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		overflow-y: auto;
		font-size: 0.875rem;
		min-height: 0;
	}
	@media (max-width: 50rem) {
		.details {
			max-height: 12rem;
		}
	}
	.details h3 {
		margin: 0;
		font-size: 1.0625rem;
	}
	.details p {
		margin: 0;
	}
	.type {
		color: var(--muted-foreground);
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.description {
		white-space: pre-line;
		line-height: 1.45;
	}
	.status {
		color: var(--muted-foreground);
		font-size: 0.8125rem;
	}
	.status.locked {
		color: oklch(0.7 0.15 50);
	}
	.warn {
		color: oklch(0.65 0.2 25);
		font-size: 0.8125rem;
	}
	.choices {
		display: inline-flex;
		align-self: start;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		overflow: hidden;
	}
	.muted {
		color: var(--muted-foreground);
	}
</style>
