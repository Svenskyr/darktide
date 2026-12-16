// Build codes: a class, its talents, its melee and ranged weapons (stats,
// perks, blessings) and the buffs switched on, packed into a short base64url
// string to paste around: about 60 characters, plus 2 for each buff fully on
// and 4 for one partly on.
//
// Everything is written as a number into a list in build-code-registry.json,
// which only ever grows (scripts/build-code-registry.ts), so a code keeps
// reading the same after the game's data changes. A decoded build is raw: run
// it through the calculator's sanitizing, which drops what no longer exists.
//
// Layout, in bits, most significant first:
//   version 8 (= 3)
//   class 4
//   tree: node count n 8, then n bits, one per registry node: chosen or not
//   choices: count 3, then each: registry node 8, choice 2
//   the melee weapon, then the ranged one, each:
//     mark 10
//     stats: 1 if all at the cap, else 0, count 4, then each value 7, in the registry's order for the mark
//     perks: count 2, then each: perk 8, tier - 1 2
//     blessings: count 2, then each: blessing 10, rank - 1 2
//   buffs on: count 5, then each: buff 11, then 1 if full, else 0, stacks 5
//     (0: full), strength in percent 7
//
// Version 2 codes have one weapon, of either slot, and version 1 codes also end
// before the buffs. Both still load.

import registryData from './data/build-code-registry.json';
import type { BuffState } from './buffs.js';
import type { WeaponLoadout, WeaponSlot } from './calculator-state.js';
import { STAT_CAP } from './weapon-stats.js';

export interface CodeRegistry {
	archetypes: string[];
	/** Tree nodes per class, the start node left out. */
	nodes: Record<string, string[]>;
	marks: string[];
	/** Stat ids per mark. */
	stats: Record<string, string[]>;
	perks: string[];
	blessings: string[];
	/** Keys of the buffs the user switches (BuffOption.key). */
	buffs: string[];
}

/** What a code holds: the build part of the calculator's state. */
export interface Loadout {
	archetype: string;
	/** Chosen nodes, as talent-tree.ts writes them (id, or id:choice). */
	tree: string[];
	weapons: Record<WeaponSlot, WeaponLoadout>;
}

/** A loadout with the buffs that are on, as activeBuffs gives them. Codes from before buffs were in them have none. */
export interface CodedBuild extends Loadout {
	buffs?: Record<string, BuffState>;
}

/** What a code from before version 3 holds: one weapon, whose slot only its mark tells. */
export interface OneWeaponBuild extends WeaponLoadout {
	archetype: string;
	tree: string[];
	buffs?: Record<string, BuffState>;
}

export const REGISTRY = registryData as CodeRegistry;

const VERSION = 3;

/** Bits per field; the registry test checks every list fits. */
export const WIDTHS = {
	archetype: 4,
	nodes: 8,
	choiceCount: 3,
	choice: 2,
	mark: 10,
	statCount: 4,
	stat: 7,
	count: 2,
	perk: 8,
	blessing: 10,
	rank: 2,
	buffCount: 5,
	buff: 11,
	stacks: 5,
	lerp: 7
} as const;

class BitWriter {
	private bits: number[] = [];
	write(value: number, width: number) {
		if (!Number.isInteger(value) || value < 0 || value >= 2 ** width) throw new RangeError(`${value} doesn't fit ${width} bits`);
		for (let i = width - 1; i >= 0; i--) this.bits.push((value >> i) & 1);
	}
	bytes(): Uint8Array {
		const out = new Uint8Array(Math.ceil(this.bits.length / 8));
		this.bits.forEach((b, i) => (out[i >> 3] |= b << (7 - (i & 7))));
		return out;
	}
}

class BitReader {
	private pos = 0;
	constructor(private readonly data: Uint8Array) {}
	read(width: number): number {
		let v = 0;
		for (let i = 0; i < width; i++, this.pos++) {
			if (this.pos >= this.data.length * 8) throw new RangeError('code ends early');
			v = (v << 1) | ((this.data[this.pos >> 3] >> (7 - (this.pos & 7))) & 1);
		}
		return v;
	}
}

const toBase64Url = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');

const fromBase64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Writes a count, then each entry; entries the registry or widths can't hold are left out. */
function writeList<T>(w: BitWriter, width: number, items: T[], write: (out: BitWriter, item: T) => boolean) {
	const fits = items.filter((item) => write(new BitWriter(), item)).slice(0, 2 ** width - 1);
	w.write(fits.length, width);
	for (const item of fits) write(w, item);
}

function writeWeapon(w: BitWriter, build: WeaponLoadout, registry: CodeRegistry) {
	const mark = Math.max(0, registry.marks.indexOf(build.weapon));
	w.write(mark, WIDTHS.mark);
	const statIds = registry.stats[registry.marks[mark]] ?? [];
	const values = statIds.map((id) => Math.min(Math.max(Math.round(build.stats[id] ?? STAT_CAP), 0), STAT_CAP));
	if (values.every((v) => v === STAT_CAP)) w.write(1, 1);
	else {
		w.write(0, 1);
		w.write(values.length, WIDTHS.statCount);
		for (const v of values) w.write(v, WIDTHS.stat);
	}

	const rank = (r: number) => Math.min(Math.max(Math.round(r), 1), 4) - 1;
	writeList(w, WIDTHS.count, build.perks, (out, p) => {
		const i = registry.perks.indexOf(p.id);
		if (i < 0) return false;
		out.write(i, WIDTHS.perk);
		out.write(rank(p.tier), WIDTHS.rank);
		return true;
	});
	writeList(w, WIDTHS.count, build.blessings, (out, b) => {
		const i = registry.blessings.indexOf(b.id);
		if (i < 0) return false;
		out.write(i, WIDTHS.blessing);
		out.write(rank(b.rank), WIDTHS.rank);
		return true;
	});
}

function readWeapon(r: BitReader, registry: CodeRegistry): WeaponLoadout {
	const weapon = registry.marks[r.read(WIDTHS.mark)] ?? '';
	const statIds = registry.stats[weapon] ?? [];
	const stats: Record<string, number> = {};
	if (r.read(1)) for (const id of statIds) stats[id] = STAT_CAP;
	else
		for (let i = 0, n = r.read(WIDTHS.statCount); i < n; i++) {
			const v = r.read(WIDTHS.stat);
			if (statIds[i]) stats[statIds[i]] = v;
		}

	const perks: WeaponLoadout['perks'] = [];
	for (let n = r.read(WIDTHS.count); n > 0; n--)
		perks.push({ id: registry.perks[r.read(WIDTHS.perk)] ?? '', tier: r.read(WIDTHS.rank) + 1 });
	const blessings: WeaponLoadout['blessings'] = [];
	for (let n = r.read(WIDTHS.count); n > 0; n--)
		blessings.push({ id: registry.blessings[r.read(WIDTHS.blessing)] ?? '', rank: r.read(WIDTHS.rank) + 1 });
	return { weapon, stats, perks, blessings };
}

/**
 * A build's code. Ids the registry doesn't know (run the registry script)
 * are left out, as are an unknown class's talents.
 */
export function encodeBuild(build: CodedBuild, registry: CodeRegistry = REGISTRY): string {
	const w = new BitWriter();
	w.write(VERSION, 8);
	const archetype = Math.max(0, registry.archetypes.indexOf(build.archetype));
	w.write(archetype, WIDTHS.archetype);

	const nodes = registry.nodes[registry.archetypes[archetype]] ?? [];
	const chosen = new Map(build.tree.map((e) => e.split(':')).map(([id, c]) => [id, c === undefined ? undefined : Number(c)]));
	w.write(nodes.length, WIDTHS.nodes);
	for (const id of nodes) w.write(chosen.has(id) ? 1 : 0, 1);
	const choices = [...chosen].filter(([id, c]) => c !== undefined && nodes.includes(id));
	writeList(w, WIDTHS.choiceCount, choices, (out, [id, c]) => {
		if (!Number.isInteger(c) || c! < 0 || c! >= 2 ** WIDTHS.choice) return false;
		out.write(nodes.indexOf(id), WIDTHS.nodes);
		out.write(c!, WIDTHS.choice);
		return true;
	});

	writeWeapon(w, build.weapons.melee, registry);
	writeWeapon(w, build.weapons.ranged, registry);

	const buffs = Object.entries(build.buffs ?? {}).filter(([, s]) => s.active);
	writeList(w, WIDTHS.buffCount, buffs, (out, [key, s]) => {
		const i = registry.buffs.indexOf(key);
		if (i < 0) return false;
		out.write(i, WIDTHS.buff);
		const full = s.stacks === undefined && s.lerp === undefined;
		out.write(full ? 1 : 0, 1);
		if (!full) {
			out.write(Math.min(s.stacks ?? 0, 2 ** WIDTHS.stacks - 1), WIDTHS.stacks);
			out.write(Math.round((s.lerp ?? 1) * 100), WIDTHS.lerp);
		}
		return true;
	});
	return toBase64Url(w.bytes());
}

/**
 * The build a code holds, unsanitized, or null for anything that isn't a
 * code. Indices past the registry's lists come back as empty ids, which
 * sanitizing drops.
 */
export function decodeBuild(code: string, registry: CodeRegistry = REGISTRY): CodedBuild | OneWeaponBuild | null {
	try {
		const trimmed = code.trim();
		if (!/^[A-Za-z0-9_-]+$/.test(trimmed)) return null;
		const r = new BitReader(fromBase64Url(trimmed));
		const version = r.read(8);
		if (version < 1 || version > VERSION) return null;
		const archetype = registry.archetypes[r.read(WIDTHS.archetype)] ?? '';

		const nodes = registry.nodes[archetype] ?? [];
		const count = r.read(WIDTHS.nodes);
		const chosen: string[] = [];
		for (let i = 0; i < count; i++) if (r.read(1)) chosen.push(nodes[i] ?? '');
		const choices = new Map<string, number>();
		for (let n = r.read(WIDTHS.choiceCount); n > 0; n--) {
			const id = nodes[r.read(WIDTHS.nodes)] ?? '';
			choices.set(id, r.read(WIDTHS.choice));
		}
		const tree = chosen.filter(Boolean).map((id) => (choices.has(id) ? `${id}:${choices.get(id)}` : id));

		const weapon = readWeapon(r, registry);
		const loadout =
			version < 3
				? { archetype, tree, ...weapon }
				: { archetype, tree, weapons: { melee: weapon, ranged: readWeapon(r, registry) } };
		if (version === 1) return loadout;

		const buffs: Record<string, BuffState> = {};
		for (let n = r.read(WIDTHS.buffCount); n > 0; n--) {
			const key = registry.buffs[r.read(WIDTHS.buff)] ?? '';
			const state: BuffState = { active: true };
			if (!r.read(1)) {
				const stacks = r.read(WIDTHS.stacks);
				const lerp = r.read(WIDTHS.lerp);
				if (stacks) state.stacks = stacks;
				if (lerp < 100) state.lerp = lerp / 100;
			}
			if (key) buffs[key] = state;
		}
		return { ...loadout, buffs };
	} catch {
		return null;
	}
}
