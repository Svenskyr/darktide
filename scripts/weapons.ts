// Regenerates src/lib/data/weapon-attacks.json from the game's scripts in
// REFERENCES/Darktide-Source-Code, and src/lib/weapon-attacks.fixture.json:
// values from the game's own damage profile code for weapon-attacks.test.ts to
// check against (see weapon-attacks-fixture.lua). Needs LuaJIT on the PATH.
//
//   bun scripts/weapons.ts
//
// weapons.lua evaluates the weapon templates, damage profiles and explosion
// templates; this keeps the marks in src/lib/data/weapons.ts, lists each
// one's attacks in the order its stats page shows them, and keeps only the
// profiles and explosions those marks use.
//
// Profiles, explosions and stat tweaks keep the game's own snake_case keys:
// stat tweaks are paths into profiles, and the maths in weapon-attacks.ts
// follows the game's code line for line.

import { $ } from 'bun';
import { WEAPONS } from '../src/lib/data/weapons.js';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const source = `${root}REFERENCES/Darktide-Source-Code`;
const templatesDir = `${source}/scripts/settings/equipment/weapon_templates`;
const out = `${root}src/lib/data/weapon-attacks.json`;
const fixtureOut = `${root}src/lib/weapon-attacks.fixture.json`;

/** Lua writes an empty table as `{}`; these fields are lists. */
const list = <T>(v: T[] | Record<string, never> | undefined): T[] => (Array.isArray(v) ? v : []);

type TweakValue = number | { min: number; max: number };
/** A path into a profile, then the value the stat adds to that value's lerp position. */
type TweakRow = [...(string | number)[], TweakValue];

interface RawAction {
	kind?: string;
	damage_type?: string;
	fire_damage_type?: string;
	main?: { profile?: string; special?: string; onAbort?: string; specialOnAbort?: string }[];
	explosion?: string;
	profiles?: { path: string; profile: string }[];
	explosions?: { path: string; template: string }[];
	chain?: Record<string, string>;
	crit_chance?: number | { lerp_basic: number; lerp_perfect: number };
}

interface RawWeapon {
	keywords?: string[];
	combos: { action: string; special?: boolean }[][];
	actions: Record<string, RawAction>;
	base_stats: Record<string, Partial<Record<TweakType, Record<string, RawTweakRef>>>>;
}

type TweakType = 'damage' | 'explosion' | 'weapon_handling';
/** Trait template names a stat applies to an action, and to single profiles of it. */
interface RawTweakRef {
	templates?: string[] | Record<string, never>;
	overrides?: Record<string, string[] | Record<string, never>>;
}

interface Raw {
	weapons: Record<string, RawWeapon>;
	profiles: Record<string, Record<string, unknown>>;
	explosions: Record<string, Record<string, unknown>>;
	tweaks: Record<TweakType, Record<string, TweakRow[][] | TweakRow[]>>;
	boost_curves: Record<string, number[]>;
	power_level_settings: Record<string, unknown>;
	damage_profile_settings: Record<string, unknown>;
}

// Marks the registry (weapon_templates.lua) leaves out, with the folder their
// template file is in, so weapons.lua can add them.
const registry = await Bun.file(`${templatesDir}/weapon_templates.lua`).text();
const unregistered: string[] = [];
for (const mark of Object.keys(WEAPONS)) {
	if (registry.includes(`"${mark}"`)) continue;
	const [file] = await Array.fromAsync(new Bun.Glob(`*/${mark}.lua`).scan(templatesDir));
	if (file) unregistered.push(file.replace(/\\/g, '/').replace(/\.lua$/, ''));
}

const raw: Raw = JSON.parse(await $`luajit ${root}scripts/weapons.lua ${source} ${unregistered}`.text());
const version = (await $`git -C ${source} log -1 --format=%s`.text()).trim();

/** A stat's trait templates for one action, or nothing if it has none. */
function tweakRef(type: TweakType, ref: RawTweakRef | undefined) {
	const known = (names: string[] | Record<string, never> | undefined) => list(names).filter((n) => n in (raw.tweaks[type] ?? {}));
	const templates = known(ref?.templates);
	const overrides =
		ref?.overrides &&
		Object.fromEntries(Object.entries(ref.overrides).map(([p, t]) => [p, known(t)] as const).filter(([, t]) => t.length));
	if (!templates.length && !(overrides && Object.keys(overrides).length)) return undefined;
	return { templates, ...(overrides && { overrides }) };
}

const dealsDamage = (a: RawAction | undefined) => !!a && (list(a.profiles).length > 0 || list(a.explosions).length > 0);
const isGrenade = (name: string) => name.startsWith('grenade_ability_');

/**
 * The action that does the damage for a step in an attack chain. Most steps
 * are attacks; some are a charge or aim that leads to one (plasma's
 * action_charge to action_shoot_charged), so follow chained actions.
 */
function damagingAction(actions: Record<string, RawAction>, start: string): string | undefined {
	const seen = new Set<string>();
	let frontier = [start];
	for (let depth = 0; depth < 3 && frontier.length; depth++) {
		const next: string[] = [];
		for (const name of frontier) {
			if (seen.has(name)) continue;
			seen.add(name);
			if (dealsDamage(actions[name])) return name;
			for (const [, target] of Object.entries(actions[name]?.chain ?? {}).sort(([a], [b]) => a.localeCompare(b))) next.push(target);
		}
		frontier = next;
	}
	return undefined;
}

const GROUPS = ['primary', 'secondary', 'special'] as const;

// Weapon handling templates are kept only for crit chance; drop their other rows
// (time scale, fire rate) and the templates left with none.
const TWEAK_TYPES = ['damage', 'explosion', 'weapon_handling'] as const;
const isCritRow = (row: unknown) => Array.isArray(row) && row[0] === 'critical_strike';
for (const [name, rows] of Object.entries(raw.tweaks.weapon_handling ?? {})) {
	const kept = (rows as unknown[]).filter(isCritRow) as TweakRow[];
	if (kept.length) raw.tweaks.weapon_handling[name] = kept;
	else delete raw.tweaks.weapon_handling[name];
}

const usedProfiles = new Set<string>();
const usedExplosions = new Set<string>();
const usedTweaks = { damage: new Set<string>(), explosion: new Set<string>(), weapon_handling: new Set<string>() };
const weapons: Record<string, unknown> = {};
const missing: string[] = [];

for (const mark of Object.keys(WEAPONS).sort()) {
	const w = raw.weapons[mark];
	if (!w) {
		missing.push(mark);
		continue;
	}

	const actions: Record<string, unknown> = {};
	for (const [name, a] of Object.entries(w.actions).sort(([x], [y]) => x.localeCompare(y))) {
		if (isGrenade(name) || !dealsDamage(a)) continue;
		const profiles = list(a.profiles);
		const explosions = list(a.explosions);
		profiles.forEach((p) => usedProfiles.add(p.profile));
		explosions.forEach((e) => usedExplosions.add(e.template));
		const main = list(a.main).map((m) => ({
			profile: m.profile,
			special: m.special !== m.profile ? m.special : undefined,
			onAbort: m.onAbort,
			specialOnAbort: m.specialOnAbort
		}));
		actions[name] = {
			kind: a.kind,
			damageType: a.damage_type ?? a.fire_damage_type,
			main: main.length ? main : undefined,
			explosion: a.explosion,
			profiles,
			explosions: explosions.length ? explosions : undefined,
			// A number, or [basic, perfect] for a stat to lerp between, as profiles store lerped values.
			critChance:
				typeof a.crit_chance === 'object' ? [a.crit_chance.lerp_basic, a.crit_chance.lerp_perfect] : a.crit_chance || undefined
		};
	}

	// Attacks in the order the stats page lists them, then any it leaves out.
	const attacks: { action: string; group: string; special?: true }[] = [];
	const seen = new Set<string>();
	list(w.combos).forEach((combo, i) => {
		const group = GROUPS[i] ?? 'special';
		for (const step of list(combo)) {
			const action = damagingAction(w.actions, step.action);
			const key = `${action}${step.special ? '*' : ''}`;
			if (!action || isGrenade(action) || seen.has(key)) continue;
			seen.add(key);
			attacks.push({ action, group, ...(step.special && { special: true as const }) });
		}
	});
	for (const action of Object.keys(actions)) {
		if (!seen.has(action)) attacks.push({ action, group: 'other' });
	}

	const stats: Record<string, unknown> = {};
	for (const [stat, def] of Object.entries(w.base_stats).sort(([x], [y]) => x.localeCompare(y))) {
		const entry: Record<string, unknown> = {};
		for (const type of TWEAK_TYPES) {
			const byAction = def[type];
			if (!byAction || Array.isArray(byAction)) continue;
			// Only for actions that deal damage: some stats also name actions
			// that don't (a power maul's activate_special), where the game
			// applies them to nothing.
			const resolved = Object.fromEntries(
				Object.entries(byAction)
					.filter(([action]) => action in actions)
					.map(([action, ref]) => [action, tweakRef(type, ref)] as const)
					.filter(([, t]) => t)
			);
			for (const t of Object.values(resolved)) {
				for (const name of [...t!.templates, ...Object.values(t!.overrides ?? {}).flat()]) usedTweaks[type].add(name);
			}
			if (Object.keys(resolved).length) entry[type] = resolved;
		}
		if (Object.keys(entry).length) stats[stat] = entry;
	}

	weapons[mark] = { ranged: list(w.keywords).includes('ranged'), attacks, actions, stats };
}

// Explosions name profiles of their own.
for (const name of usedExplosions) {
	for (const key of ['close_damage_profile', 'damage_profile']) {
		const p = raw.explosions[name]?.[key];
		if (typeof p === 'string') usedProfiles.add(p);
	}
}

const pick = <T>(all: Record<string, T>, names: Set<string>) =>
	Object.fromEntries([...names].sort().map((n) => [n, all[n]]));

/**
 * A profile as weapon-attacks.ts reads it: without its gore settings
 * (wounds_template), which are cosmetic and most of its size, and with targets
 * always keyed by the game's 1-based index ("1", "2", "default_target"), as
 * stat tweak paths are. Lua writes a targets table without default_target as
 * a 0-based array.
 */
const cleanProfile = (profile: Record<string, unknown>) => {
	const { wounds_template: _, ...rest } = profile;
	if (Array.isArray(rest.targets)) rest.targets = Object.fromEntries(rest.targets.map((t, i) => [String(i + 1), t]));
	return rest;
};

const unknownProfiles = [...usedProfiles].filter((p) => !raw.profiles[p]);
if (unknownProfiles.length) throw new Error(`Profiles used but not dumped: ${unknownProfiles.join(', ')}`);

const data = {
	source: version,
	settings: {
		powerLevel: { ...raw.power_level_settings, boost_curves: raw.boost_curves },
		damageProfile: raw.damage_profile_settings
	},
	weapons,
	// A trait template is a list of rows: a path into a profile, then the
	// range the stat moves that value's lerp position through.
	tweaks: {
		damage: pick(raw.tweaks.damage, usedTweaks.damage),
		explosion: pick(raw.tweaks.explosion, usedTweaks.explosion),
		weapon_handling: pick(raw.tweaks.weapon_handling, usedTweaks.weapon_handling)
	},
	profiles: Object.fromEntries(Object.entries(pick(raw.profiles, usedProfiles)).map(([n, p]) => [n, cleanProfile(p)])),
	explosions: pick(raw.explosions, usedExplosions)
};

await Bun.write(out, JSON.stringify(data, null, '\t') + '\n');

const fixture = JSON.parse(await $`luajit ${root}scripts/weapon-attacks-fixture.lua ${source}`.text());
await Bun.write(fixtureOut, JSON.stringify({ source: version, marks: fixture }) + '\n');
console.log(
	`Wrote ${Object.keys(weapons).length} marks, ${usedProfiles.size} profiles and ${usedExplosions.size} explosions from "${version}" to ${out}`
);
console.log(`Wrote values from the game's code for ${Object.keys(fixture).length} marks to ${fixtureOut}`);
if (unregistered.length) console.log(`Added marks the registry leaves out: ${unregistered.join(', ')}`);
if (missing.length) console.warn(`No template for: ${missing.join(', ')}`);
