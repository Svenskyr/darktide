// Regenerates src/lib/data/weapon-classes.json, the weapons each class can
// equip, from the game's scripts in REFERENCES/Darktide-Source-Code. Needs
// LuaJIT on the PATH.
//
//   bun scripts/weapon-classes.ts
//
// The game checks an item's own class list, which only the backend's item
// data has. The scripts do have the weapons each class unlocks by level
// (settings/weapon_unlock), one or more marks of each pattern (combataxe_p1).
// A pattern's other marks come from its mastery, which the game treats as one
// class list per pattern (MasteryService.get_all_masteries_by_archetype), so
// this keeps patterns, in the order the class unlocks them.

import { $ } from 'bun';
import { WEAPONS } from '../src/lib/data/weapons.js';
import { weaponPattern } from '../src/lib/weapon-classes.js';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const source = `${root}REFERENCES/Darktide-Source-Code`;
const out = `${root}src/lib/data/weapon-classes.json`;

// Lua writes a level with no unlocks as `{}`.
const raw: Record<string, (string[] | Record<string, never>)[]> = JSON.parse(
	await $`luajit ${root}scripts/weapon-classes.lua ${source}`.text()
);
const version = (await $`git -C ${source} log -1 --format=%s`.text()).trim();

const classes = Object.fromEntries(
	Object.entries(raw).map(([archetype, levels]) => {
		const items = levels.flatMap((l) => (Array.isArray(l) ? l : []));
		return [archetype, [...new Set(items.map((id) => weaponPattern(id.slice(id.lastIndexOf('/') + 1))))]];
	})
);

await Bun.write(out, JSON.stringify({ source: version, classes }, null, '\t') + '\n');
console.log(`Wrote weapon patterns for ${Object.keys(classes).length} classes from "${version}" to ${out}`);

const known = new Set(Object.values(classes).flat());
const unclaimed = Object.keys(WEAPONS).filter((m) => !known.has(weaponPattern(m)));
if (unclaimed.length) console.log(`No class unlocks: ${unclaimed.join(', ')}`);
