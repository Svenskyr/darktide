// Updates src/lib/data/build-code-registry.json: the lists build codes
// (src/lib/build-code.ts) number classes, tree nodes, weapon marks, stats,
// perks, blessings and buffs by. Run it after regenerating any of their data:
//
//   bun scripts/build-code-registry.ts
//
// The lists only ever grow. Ids new to the data are appended and ids gone
// from it stay, so every code made before still reads the same. Never edit
// the file by hand to reorder or remove an entry.

import { BLESSINGS, PERKS, TALENTS, buildOptions } from '../src/lib/buffs.js';
import { CALCULATOR_MARKS } from '../src/lib/calculator-state.js';
import { TREE_ARCHETYPES, talentTree } from '../src/lib/talent-tree.js';
import { weaponStatIds } from '../src/lib/weapon-stats.js';
import type { CodeRegistry } from '../src/lib/build-code.js';

const path = new URL('../src/lib/data/build-code-registry.json', import.meta.url);
const file = Bun.file(path);
const old: Partial<CodeRegistry> = (await file.exists()) ? await file.json() : {};

let added = 0;
/** The old list with the ids it lacks appended, in the order given. */
function grow(list: readonly string[] | undefined, ids: Iterable<string>): string[] {
	const out = [...(list ?? [])];
	const have = new Set(out);
	for (const id of ids)
		if (!have.has(id)) {
			out.push(id);
			have.add(id);
			added++;
		}
	return out;
}

/** The same for a record of lists. */
function growEach(old: Record<string, string[]> | undefined, keys: Iterable<string>, ids: (key: string) => string[]) {
	const out: Record<string, string[]> = { ...old };
	for (const key of keys) out[key] = grow(out[key], ids(key));
	return out;
}

/** Every buff the user can switch. Talents go in together, as modifiers can be what gives a buff its effect. */
const toggles = [
	...buildOptions({ talents: Object.fromEntries(Object.keys(TALENTS).map((id) => [id, 1])) }).options,
	...Object.keys(BLESSINGS).flatMap((id) => buildOptions({ blessings: [{ id, rank: 4 }] }).options)
]
	.filter((o) => o.toggle)
	.map((o) => o.key);

const archetypes = grow(old.archetypes, TREE_ARCHETYPES);
const marks = grow(old.marks, CALCULATOR_MARKS);
const registry: CodeRegistry = {
	archetypes,
	nodes: growEach(old.nodes, TREE_ARCHETYPES, (a) =>
		talentTree(a)!
			.nodes.filter((n) => n.type !== 'start')
			.map((n) => n.id)
	),
	marks,
	stats: growEach(old.stats, CALCULATOR_MARKS, (m) => weaponStatIds(m) ?? []),
	perks: grow(old.perks, Object.keys(PERKS)),
	blessings: grow(old.blessings, Object.keys(BLESSINGS)),
	buffs: grow(old.buffs, toggles)
};

await Bun.write(path, JSON.stringify(registry, null, '\t') + '\n');
console.log(`build-code-registry.json: ${added} ids added`);
