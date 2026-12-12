// Regenerates src/lib/data/talent-trees.json and the tree images in
// src/lib/assets/talent-trees/ from the game's tree layouts and screenshots of
// the in-game talent menu. Needs LuaJIT on the PATH.
//
//   bun scripts/talent-trees.ts
//
// talent-trees.lua reads every archetype's layout (nodes, positions, links,
// requirements) and the node sizes from REFERENCES/Darktide-Source-Code.
//
// REFERENCES/talent_tree_screenshots/<archetype>_plain.png is the whole tree,
// nothing chosen, without the background artwork; <archetype>_plain.json says
// how it was captured (render_scale: pixels per layout unit). The layout is
// laid over the screenshot by fitting the horizontal offset to the node art,
// as captures at a render scale below 2 aren't centred exactly. Each image is
// cropped to its tree and scaled to IMAGE_SCALE pixels per unit.
//
// Names and descriptions come from REFERENCES/talent_dump_en.json.

import { $ } from 'bun';
import sharp from 'sharp';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const source = `${root}REFERENCES/Darktide-Source-Code`;
const screenshots = `${root}REFERENCES/talent_tree_screenshots`;
const textDump = `${root}REFERENCES/talent_dump_en.json`;
const out = `${root}src/lib/data/talent-trees.json`;
const imageDir = `${root}src/lib/assets/talent-trees`;

/** Pixels per layout unit in the images. */
const IMAGE_SCALE = 1.25;
/** Layout units of margin around the tree's nodes in the images. */
const PADDING = 40;

type LuaList<T> = T[] | Record<string, never>;
const list = <T>(v: LuaList<T> | undefined): T[] => (Array.isArray(v) ? v : []);

interface RawNode {
	id: string;
	talent?: string;
	type: string;
	cost: number;
	max_points: number;
	x: number;
	y: number;
	parents: LuaList<string>;
	children: LuaList<string>;
	connector_offset: [number, number];
	only_draw_connector_when_parent_chosen?: true;
	target_slot?: string;
	choices?: string[];
	exclusive_group?: string;
	incompatible_talent?: string;
	all_parents_chosen?: true;
	children_unlock_points?: number;
	min_points_spent?: number;
	min_points_spent_in_group?: string;
	group_name?: string;
}

interface Raw {
	sizes: Record<string, [number, number]>;
	colors: Record<string, { chosen: number[]; chosen_glow: number[]; available: number[] }>;
	trees: Record<string, { points: number; background_height: number; nodes: RawNode[] }>;
}

const raw: Raw = JSON.parse(await $`luajit ${root}scripts/talent-trees.lua ${source}`.text());
const version = (await $`git -C ${source} log -1 --format=%s`.text()).trim();

interface DumpTalent {
	id: string;
	title?: string;
	description: string;
	tiers: LuaList<{ description_values: LuaList<{ values: Record<string, string> }> }>;
}
const dump: { archetypes: { name: string; talents: DumpTalent[] }[] } = await Bun.file(textDump).json();
const text = new Map(dump.archetypes.flatMap((a) => a.talents.map((t) => [`${a.name}/${t.id}`, t] as const)));

// As in talents.ts: the text at the first point, without the dumping player's
// key bindings.
function talentText(archetype: string, name: string) {
	const t = text.get(`${archetype}/${name}`);
	if (!t) return undefined;
	let description = t.description;
	for (const { values } of list(list(t.tiers)[0]?.description_values))
		for (const [key, value] of Object.entries(values ?? {}))
			if (key.startsWith('input_key') && value) description = description.replaceAll(` ${value}`, '');
	return { name: t.title ?? name, description: description.replace(/ {2,}/g, ' ').trim() };
}

// The calculator relies on these: say so when a game update changes them.
function checkRules(archetype: string, nodes: RawNode[]) {
	for (const n of nodes) {
		const where = `${archetype} ${n.talent ?? n.type}`;
		if (n.type !== 'start' && (n.cost !== 1 || n.max_points !== 1)) throw new Error(`${where}: cost ${n.cost}, max ${n.max_points}`);
		if (n.all_parents_chosen) throw new Error(`${where}: all_parents_chosen`);
		if (n.min_points_spent) throw new Error(`${where}: min_points_spent`);
		if (n.type !== 'start' && n.children_unlock_points !== 1) throw new Error(`${where}: children_unlock_points ${n.children_unlock_points}`);
		if (n.type === 'start' ? list(n.parents).length : !list(n.parents).length) throw new Error(`${where}: parents`);
	}
}

/** A colour from the game's ARGB. */
const css = ([a, r, g, b]: number[]) => (a === 255 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${+(a / 255).toFixed(2)})`);

/** Node ids are widget names, node_<uuid>: the uuid's first block is unique within a tree. */
const shortId = (widget: string) => widget.slice(5, 13);

/**
 * The horizontal pixel offset at which the nodes' centres sit on the most node
 * art, searched coarse then fine. Brightness inside each node's inner box is
 * summed with a summed-area table.
 */
function fitOffset(gray: Uint8Array, width: number, height: number, centres: { x: number; y: number; r: number }[]) {
	const sat = new Float64Array((width + 1) * (height + 1));
	for (let y = 0; y < height; y++) {
		let row = 0;
		for (let x = 0; x < width; x++) {
			row += gray[y * width + x];
			sat[(y + 1) * (width + 1) + x + 1] = sat[y * (width + 1) + x + 1] + row;
		}
	}
	const box = (x0: number, y0: number, x1: number, y1: number) => {
		x0 = Math.max(0, Math.min(width, x0));
		x1 = Math.max(0, Math.min(width, x1));
		y0 = Math.max(0, Math.min(height, y0));
		y1 = Math.max(0, Math.min(height, y1));
		const w = width + 1;
		return sat[y1 * w + x1] - sat[y0 * w + x1] - sat[y1 * w + x0] + sat[y0 * w + x0];
	};
	const score = (dx: number) =>
		centres.reduce((s, c) => s + box(Math.round(c.x + dx - c.r), Math.round(c.y - c.r), Math.round(c.x + dx + c.r), Math.round(c.y + c.r)), 0);
	let best = 0;
	for (let dx = -width / 4; dx <= width / 4; dx += 4) if (score(dx) > score(best)) best = dx;
	for (let dx = best - 4; dx <= best + 4; dx++) if (score(dx) > score(best)) best = dx;
	return best;
}

await $`mkdir -p ${imageDir}`;

const trees: Record<string, unknown> = {};
for (const [archetype, tree] of Object.entries(raw.trees).sort(([a], [b]) => a.localeCompare(b))) {
	checkRules(archetype, tree.nodes);
	const byId = new Map(tree.nodes.map((n) => [n.id, n]));
	const size = (n: RawNode) => raw.sizes[n.type]?.[0] ?? 144;
	const centre = (n: RawNode) => ({ x: n.x + size(n) / 2, y: n.y + size(n) / 2 });

	// The crop, in layout units.
	const left = Math.floor(Math.min(...tree.nodes.map((n) => n.x)) - PADDING);
	const top = Math.floor(Math.min(...tree.nodes.map((n) => n.y)) - PADDING);
	const right = Math.ceil(Math.max(...tree.nodes.map((n) => n.x + size(n))) + PADDING);
	const bottom = Math.ceil(Math.max(...tree.nodes.map((n) => n.y + size(n))) + PADDING);
	const width = right - left;
	const height = bottom - top;

	// Lay the layout over the screenshot.
	const shot = `${screenshots}/${archetype}_plain.png`;
	const meta: { render_scale: number; background_height_units: number } = await Bun.file(`${screenshots}/${archetype}_plain.json`).json();
	if (meta.background_height_units !== tree.background_height)
		throw new Error(`${archetype}: the screenshot is of a tree ${meta.background_height_units} high, the layout is ${tree.background_height}`);
	const s = meta.render_scale;
	const { data: gray, info } = await sharp(shot).greyscale().raw().toBuffer({ resolveWithObject: true });
	const dx = fitOffset(
		gray,
		info.width,
		info.height,
		tree.nodes.map((n) => ({ x: centre(n).x * s, y: centre(n).y * s, r: (size(n) / 2) * s * 0.6 }))
	);
	await sharp(shot)
		.extract({ left: Math.round(left * s + dx), top: Math.round(top * s), width: Math.round(width * s), height: Math.round(height * s) })
		.resize(Math.round(width * IMAGE_SCALE), Math.round(height * IMAGE_SCALE))
		.webp({ quality: 82, effort: 6 })
		.toFile(`${imageDir}/${archetype}.webp`);

	const talents: Record<string, { name: string; description: string }> = {};
	const missing: string[] = [];
	const nodes = tree.nodes.map((n) => {
		const c = centre(n);
		if (n.talent && !talents[n.talent]) {
			const t = talentText(archetype, n.talent);
			if (t) talents[n.talent] = t;
			else missing.push(n.talent);
		}
		const [ox, oy] = n.connector_offset ?? [0, 0];
		return {
			id: shortId(n.id),
			talent: n.talent,
			type: n.type,
			// Centre and size, in layout units from the image's top left.
			x: +(c.x - left).toFixed(1),
			y: +(c.y - top).toFixed(1),
			size: size(n),
			// Links to nodes missing from the layout are left out, as the game does.
			parents: list(n.parents)
				.filter((p) => byId.has(p))
				.map(shortId),
			connector: ox || oy ? [ox, oy] : undefined,
			// The line from a parent is only drawn once the parent is chosen.
			hiddenLink: n.only_draw_connector_when_parent_chosen,
			slot: n.target_slot,
			choices: n.choices,
			exclusive: n.exclusive_group,
			incompatible: n.incompatible_talent
		};
	});
	if (missing.length) console.warn(`No text in ${textDump} for ${archetype}: ${missing.join(', ')}`);

	const colors = raw.colors[archetype];
	trees[archetype] = {
		points: tree.points,
		width,
		height,
		imageScale: IMAGE_SCALE,
		colors: { chosen: css(colors.chosen), glow: css(colors.chosen_glow), available: css(colors.available) },
		nodes,
		talents
	};
	console.log(`${archetype}: ${nodes.length} nodes, ${width}x${height} units, screenshot offset ${dx}px`);
}

await Bun.write(out, JSON.stringify({ source: version, trees }, null, '\t') + '\n');
console.log(`Wrote ${Object.keys(trees).length} trees from "${version}" to ${out}`);
