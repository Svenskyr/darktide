// Regenerates src/lib/data/enemies.json from the game's scripts in
// REFERENCES/Darktide-Source-Code. Needs LuaJIT on the PATH.
//
//   bun scripts/enemies.ts
//
// enemies.lua evaluates the breed files and minion difficulty settings; this
// keeps the enemies (breed_type "minion" with health and hit mass) and the
// fields a damage calculator needs, renamed to camelCase.

import { $ } from 'bun';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const source = `${root}REFERENCES/Darktide-Source-Code`;
const out = `${root}src/lib/data/enemies.json`;

type Zones<T> = Record<string, T>;

interface RawBreed {
	name: string;
	display_name?: string;
	breed_type: string;
	faction_name?: string;
	sub_faction_name?: string;
	tags?: Record<string, boolean>;
	armor_type?: string;
	hitzone_armor_override?: Zones<string>;
	hitzone_damage_multiplier?: Record<string, Zones<number>>;
	hit_zone_weakspot_types?: Zones<string>;
	hit_mass?: number | number[];
	stagger_resistance?: number;
	toughness_armor_type?: string;
	clamp_health_percent_damage?: number;
	is_boss?: boolean;
	hit_zones: string[];
}

interface Raw {
	breeds: RawBreed[];
	health: Record<string, number[]>;
	danger_levels: { name: string; challenge: number; resistance: number; is_auric: boolean }[];
}

const raw: Raw = JSON.parse(await $`luajit ${root}scripts/enemies.lua ${source}`.text());
const version = (await $`git -C ${source} log -1 --format=%s`.text()).trim();

const sorted = <T>(o: Record<string, T> | undefined) =>
	o && Object.keys(o).length ? Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b))) : undefined;

const enemies: Record<string, unknown> = {};
for (const b of raw.breeds) {
	const health = raw.health[b.name];
	if (b.breed_type !== 'minion' || !health || b.hit_mass === undefined || !b.armor_type) continue;
	enemies[b.name] = {
		locKey: b.display_name,
		faction: b.sub_faction_name ?? b.faction_name,
		tags: Object.keys(b.tags ?? {})
			.filter((t) => t !== 'minion')
			.sort(),
		boss: b.is_boss || undefined,
		armor: b.armor_type,
		zoneArmor: sorted(b.hitzone_armor_override),
		shieldArmor: b.toughness_armor_type,
		weakspots: sorted(b.hit_zone_weakspot_types),
		zoneDamage: sorted(b.hitzone_damage_multiplier),
		health,
		hitMass: b.hit_mass,
		staggerResistance: b.stagger_resistance,
		maxHitPercent: b.clamp_health_percent_damage,
		hitZones: b.hit_zones
	};
}

const data = {
	source: version,
	difficulties: raw.danger_levels.map((l) => ({
		name: l.name,
		challenge: l.challenge,
		resistance: l.resistance,
		auric: l.is_auric
	})),
	enemies: sorted(enemies)
};

await Bun.write(out, JSON.stringify(data, null, '\t') + '\n');
console.log(`Wrote ${Object.keys(enemies).length} enemies from "${version}" to ${out}`);
