// Regenerates src/lib/data/stat-breakdown.json: what each weapon stat does,
// line by line, as the game's inventory shows it when you hover a stat bar.
// Needs LuaJIT on the PATH.
//
//   bun scripts/stat-breakdown.ts
//
// stat-breakdown.lua runs the game's own breakdown code for every stat of
// every weapon template; this keeps the marks in src/lib/data/weapons.ts and
// trims the numbers. See src/lib/stat-breakdown.ts for how a line's values
// are read.

import { $ } from 'bun';
import { WEAPONS } from '../src/lib/data/weapons.js';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const source = `${root}REFERENCES/Darktide-Source-Code`;
const templatesDir = `${source}/scripts/settings/equipment/weapon_templates`;
const out = `${root}src/lib/data/stat-breakdown.json`;

interface RawLine {
	name: string;
	values?: number[];
	lerp?: [number, number];
	[key: string]: unknown;
}
type Raw = Record<string, Record<string, { name: string; description?: string; lines: RawLine[] | Record<string, never> }>>;

// Marks the registry (weapon_templates.lua) leaves out, as in weapons.ts.
const registry = await Bun.file(`${templatesDir}/weapon_templates.lua`).text();
const unregistered: string[] = [];
for (const mark of Object.keys(WEAPONS)) {
	if (registry.includes(`"${mark}"`)) continue;
	const [file] = await Array.fromAsync(new Bun.Glob(`*/${mark}.lua`).scan(templatesDir));
	if (file) unregistered.push(file.replace(/\\/g, '/').replace(/\.lua$/, ''));
}

const raw: Raw = JSON.parse(await $`luajit ${root}scripts/stat-breakdown.lua ${source} ${unregistered}`.text());
const version = (await $`git -C ${source} log -1 --format=%s`.text()).trim();

// Five significant figures is more than the tooltip's two decimals need.
const trim = (v: number) => Number(v.toPrecision(5));

const weapons: Record<string, Record<string, RawLine[]>> = {};
const missing: string[] = [];
for (const [mark, weapon] of Object.entries(WEAPONS)) {
	const stats = raw[mark];
	if (!stats) {
		missing.push(mark);
		continue;
	}
	weapons[mark] = {};
	// Only the stats the mark lists; ids can be another mark's (see weapons.ts).
	for (const id of Object.keys(weapon.stats)) {
		const stat = stats[id];
		if (!stat) {
			missing.push(`${mark}.${id}`);
			continue;
		}
		weapons[mark][id] = (Array.isArray(stat.lines) ? stat.lines : []).map((l) => ({
			...l,
			...(l.lerp && { lerp: l.lerp.map(trim) }),
			...(l.values && { values: l.values.map(trim) })
		}));
	}
}

await Bun.write(out, JSON.stringify({ source: version, weapons }) + '\n');
console.log(`Wrote the stat breakdowns of ${Object.keys(weapons).length} marks from "${version}" to ${out}`);
if (missing.length) console.warn(`No breakdown for: ${missing.join(', ')}`);
