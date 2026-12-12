// Regenerates src/lib/data/blessings.json from the game's scripts in
// REFERENCES/Darktide-Source-Code. Needs LuaJIT on the PATH.
//
//   bun scripts/blessings.ts
//
// blessings.lua evaluates every bespoke weapon trait (blessing), the buff
// templates it reaches and its per-rank overrides. This works out each
// buff's values at ranks I-IV the way the game merges a rank's override into
// the buff (buff.lua, _calculate_template_override_data), and keeps the
// blessings that change outgoing damage, crits, weakspots, rending or
// brittleness, power, cleave, finesse or attack speed, with only those stats.
//
// Names come from src/lib/data/item-names.json (content/items/traits/...).
// There is no English text dump for blessings, so descriptions are left out;
// formatValues holds the numbers each rank's description quotes, formatted as
// the game formats them (TraitValueParser).
//
// Which marks can roll a blessing comes from the weapon templates: each
// appends the traits of the weapon_traits_bespoke_<family> file it requires.

import { $ } from 'bun';
import { WEAPONS } from '../src/lib/data/weapons.js';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const source = `${root}REFERENCES/Darktide-Source-Code`;
const templatesDir = `${source}/scripts/settings/equipment/weapon_templates`;
const out = `${root}src/lib/data/blessings.json`;
const itemNames: Record<string, string> = await Bun.file(`${root}src/lib/data/item-names.json`).json();

type StatValue = number | { min?: number; max?: number };
type Stats = Record<string, StatValue>;
/** A helper function's name, or true for a function of the buff's own. */
type Func = string | true;
type Role = 'self' | 'child' | 'internal' | 'target';

interface RawBuff {
	class_name?: string;
	stat_buffs?: Stats;
	conditional_stat_buffs?: Stats;
	proc_stat_buffs?: Stats;
	off_cooldown_stat_buffs?: Stats;
	lerped_stat_buffs?: Stats;
	conditional_lerped_stat_buffs?: Stats;
	stepped_stat_buffs?: Stats[];
	conditional_stepped_stat_buffs?: Stats[];
	conditional_switch_stat_buffs?: Stats[];
	keywords?: string[];
	conditional_keywords?: string[];
	proc_keywords?: string[];
	max_stacks?: number;
	stack_offset?: number;
	duration?: number;
	active_duration?: number;
	cooldown_duration?: number;
	child_duration?: number;
	child_buff_template?: string;
	add_child_proc_events?: Record<string, number>;
	proc_events?: Record<string, number>;
	target_buff_data?: Record<string, unknown>;
	buff_data?: Record<string, unknown>;
	conditional_threshold?: number;
	duration_per_stack?: number;
	num_steps_for_max_stat?: number;
	stat_buff_multipliers?: string[];
	step_range?: { min: number; max: number };
	conditional_stat_buffs_funcs?: string[];
	links: Record<string, Exclude<Role, 'self'>> | Record<string, never>;
	[func: `${string}_func`]: Func | undefined;
}

interface Raw {
	blessings: Record<
		string,
		{
			family: string;
			buffs: Record<string, Record<string, unknown>[]>;
			format_values: Record<string, (string | false)[]> | Record<string, never>;
		}
	>;
	buffs: Record<string, RawBuff>;
	stat_buff_types: Record<string, string>;
}

const raw: Raw = JSON.parse(await $`luajit ${root}scripts/blessings.lua ${source}`.text());
const version = (await $`git -C ${source} log -1 --format=%s`.text()).trim();

// Empty Lua tables encode as {}.
const list = <T>(v: T[] | Record<string, never> | undefined): T[] => (Array.isArray(v) ? v : []);
const obj = <T extends object>(v: T | unknown[] | undefined): T | undefined =>
	v && !Array.isArray(v) && Object.keys(v).length ? (v as T) : undefined;
const clone = <T>(v: T): T => structuredClone(v);

/** As table.merge_recursive: tables merge, anything else replaces. */
function mergeRecursive(dest: Record<string, unknown>, src: Record<string, unknown>) {
	for (const [k, v] of Object.entries(src)) {
		const d = dest[k];
		if (v && typeof v === 'object' && d && typeof d === 'object') mergeRecursive(d as never, v as never);
		else dest[k] = clone(v);
	}
	return dest;
}

type Category = 'attackSpeed' | 'damage' | 'cleave' | 'enemyDamageTaken';

// The same vocabulary as talents.ts, plus cleave (hit mass), which blessings
// such as Savage Sweep and Headtaker's cleave bonus change.
const ATTACK_SPEED = /attack_speed$/;
const DAMAGE = /damage|rending|critical_strike_(chance|damage)|power_level|power_modifier|finesse|toxin_power/;
const NOT_DAMAGE = /taken|absorbed|permanent_damage|toughness_damage|overheat_explosion|max_health_damage|_by_|immunity/;
const CLEAVE = /hit_mass/;
const DAMAGE_TAKEN = /damage_taken/;

// Stats a debuff on an enemy carries that raise the player's damage against
// it: brittleness (rending_multiplier), damage taken, cleave through it.
const TARGET_STATS = /^(rending_multiplier|damage_taken_modifier|damage_taken_multiplier|damage_vs_.*|hit_mass_multiplier)$/;

// Keywords that change damage or cleave without a stat.
const DAMAGE_KEYWORDS = new Set([
	'allow_backstabbing',
	'allow_flanking',
	'armor_penetrating',
	'critical_strike_second_projectile',
	'guaranteed_critical_strike',
	'guaranteed_melee_critical_strike',
	'guaranteed_ranged_critical_strike',
	'guaranteed_weakspot_on_hit',
	'guaranteed_wind_slash_critical_strike',
	'weakspot_hit_gains_armor_penetration',
	'critical_hit_infinite_cleave',
	'fully_charged_attacks_infinite_cleave',
	'melee_infinite_cleave_on_headshot',
	'use_reduced_hit_mass'
]);

function category(stat: string): Category | undefined {
	if (ATTACK_SPEED.test(stat)) return 'attackSpeed';
	if (CLEAVE.test(stat)) return 'cleave';
	if (DAMAGE.test(stat) && !NOT_DAMAGE.test(stat)) return 'damage';
	if (DAMAGE_TAKEN.test(stat) && !/toughness|absorbed|_by_/.test(stat)) return 'enemyDamageTaken';
}

function relevant(stat: string, role: Role): boolean {
	if (role === 'target') return TARGET_STATS.test(stat);
	const c = category(stat);
	return c !== undefined && c !== 'enemyDamageTaken';
}

const usedStats = new Set<string>();

function pickStats(stats: Stats | undefined, role: Role): Stats | undefined {
	const s = obj<Stats>(stats);
	if (!s) return undefined;
	const kept = Object.entries(s).filter(([stat]) => relevant(stat, role));
	for (const [stat] of kept) usedStats.add(stat);
	return kept.length ? Object.fromEntries(kept.sort(([a], [b]) => a.localeCompare(b))) : undefined;
}

function pickStepped(steps: Stats[] | Record<string, never> | undefined, role: Role) {
	const picked = list(steps).map((s) => pickStats(s, role) ?? {});
	return picked.some((s) => Object.keys(s).length) ? picked : undefined;
}

// Flat stat tables: the override replaces the whole table, then its
// stat_buffs give the value of any stat they name (_calculate_stat_buffs).
const FLAT = {
	stat_buffs: 'stats',
	conditional_stat_buffs: 'conditionalStats',
	proc_stat_buffs: 'procStats',
	off_cooldown_stat_buffs: 'offCooldownStats'
} as const;
const LERPED = { lerped_stat_buffs: 'lerpedStats', conditional_lerped_stat_buffs: 'conditionalLerpedStats' } as const;
const STEPPED = {
	stepped_stat_buffs: 'steppedStats',
	conditional_stepped_stat_buffs: 'conditionalSteppedStats',
	conditional_switch_stat_buffs: 'switchStats'
} as const;

const unappliedOverrides: string[] = [];

/** The buff as the game runs it at one rank: the override merged in. */
function atRank(b: RawBuff, override: Record<string, unknown> | undefined, applied: Set<string>): RawBuff {
	if (!override) return b;
	const { stat_buffs: statOverride, ...rest } = override as { stat_buffs?: Stats };
	const merged = clone(b) as unknown as Record<string, unknown>;
	for (const [k, v] of Object.entries(rest)) {
		// Stat tables are replaced whole (override or template); the rest
		// is read key by key, the same as merging.
		if (k in FLAT || k in LERPED || k === 'stepped_stat_buffs' || k === 'conditional_stepped_stat_buffs') merged[k] = clone(v);
		else if (v && typeof v === 'object' && merged[k] && typeof merged[k] === 'object')
			mergeRecursive(merged[k] as never, v as never);
		else merged[k] = clone(v);
	}
	const s = obj<Stats>(statOverride);
	if (s) {
		for (const field of Object.keys(FLAT)) {
			const t = obj<Stats>(merged[field] as Stats);
			if (!t) continue;
			for (const stat of Object.keys(t))
				if (stat in s) {
					t[stat] = s[stat];
					applied.add(stat);
				}
		}
	}
	return merged as unknown as RawBuff;
}

/** A rank's values for one buff: the stats kept and the numbers around them. */
function rankValues(b: RawBuff, role: Role) {
	const out: Record<string, unknown> = {};
	for (const [field, key] of Object.entries({ ...FLAT, ...LERPED }))
		out[key] = pickStats(b[field as keyof typeof FLAT], role);
	for (const [field, key] of Object.entries(STEPPED))
		out[key] = pickStepped(b[field as keyof typeof STEPPED] as Stats[], role);
	const target = obj<Record<string, unknown>>(b.target_buff_data);
	const buffData = obj<Record<string, unknown>>(b.buff_data);
	Object.assign(out, {
		maxStacks: b.max_stacks,
		duration: b.duration,
		activeDuration: b.active_duration,
		cooldown: b.cooldown_duration,
		childDuration: b.child_duration,
		durationPerStack: b.duration_per_stack,
		threshold: b.conditional_threshold,
		stepsForMaxStat: b.num_steps_for_max_stat,
		// Proc chance by event, when below 1.
		procChance: Object.fromEntries(Object.entries(obj(b.proc_events) ?? {}).filter(([, c]) => c !== 1)),
		// Stacks of the target debuff each proc applies, and its cap. Lists
		// when the buff applies several debuffs (in its target buffs' order).
		targetStacks: target?.num_stacks_on_proc,
		targetMaxStacks: target?.max_stacks,
		// A buff the player must have for the debuff to apply.
		targetRequiredBuff: target?.required_buff,
		killingBlowChance: target?.killing_blow_chance,
		requiredHits: buffData?.required_num_hits,
		stacksOnProc: buffData?.num_stacks_on_proc
	});
	if (!Object.keys(out.procChance as object).length) delete out.procChance;
	return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

/** Whether a rank's values carry anything the calculator uses. */
const hasEffect = (r: Record<string, unknown>, keywords: string[]) =>
	keywords.length > 0 ||
	r.killingBlowChance !== undefined ||
	[...Object.values(FLAT), ...Object.values(LERPED), ...Object.values(STEPPED)].some((k) => r[k] !== undefined);

const funcs = (b: RawBuff) => {
	const f: Record<string, Func> = {};
	for (const [k, v] of Object.entries(b))
		if (k.endsWith('_func') && (typeof v === 'string' || v === true)) f[k] = v as Func;
	return f;
};

// A function that only checks the blessed weapon is out (or that the event
// came from it) is no condition for the calculator.
const TRIVIAL = /^(is_item_slot_wielded|on_item_match)$/;
const FUNC_KEYS = {
	conditional_stat_buffs_func: 'statsWhen',
	conditional_keywords_func: 'keywordsWhen',
	check_proc_func: 'procWhen',
	conditional_lerped_stat_buffs_func: 'lerpedStatsWhen',
	conditional_stepped_stat_buffs_func: 'steppedStatsWhen',
	lerp_t_func: 'lerpWhen',
	min_max_step_func: 'stepRangeFrom',
	bonus_step_func: 'stepsFrom',
	conditional_switch_stat_buffs_func: 'switchWhen'
} as const;

function describeBuff(name: string, role: Role, ranks: RawBuff[]) {
	const b = ranks[0];
	const keywords = [...list(b.keywords), ...list(b.conditional_keywords), ...list(b.proc_keywords)]
		.filter((k) => DAMAGE_KEYWORDS.has(k))
		.sort();
	const values = ranks.map((r) => rankValues(r, role));
	const conditions: Record<string, Func> = {};
	for (const [field, f] of Object.entries(funcs(b)))
		if (field in FUNC_KEYS && !(typeof f === 'string' && TRIVIAL.test(f)) && !(field === 'min_max_step_func' && b.step_range))
			conditions[FUNC_KEYS[field as keyof typeof FUNC_KEYS]] = f;
	const procEvents = Object.keys(obj(b.proc_events) ?? {}).sort();
	const scaled = list(b.stat_buff_multipliers).filter((s) => relevant(s, role));
	const perStat = list(b.conditional_stat_buffs_funcs).filter((s) => relevant(s, role));
	return {
		effect: values.some((v) => hasEffect(v, keywords)),
		buff: {
			name,
			role,
			class: b.class_name,
			procEvents: procEvents.length ? procEvents : undefined,
			childEvents: obj(b.add_child_proc_events) ? Object.keys(b.add_child_proc_events!).sort() : undefined,
			// Set when a function, not a number, decides when the stats apply.
			// A helper's name says what it checks ("all(on_item_match,
			// on_weakspot_hit)"); true is a function of the buff's own.
			conditions: Object.keys(conditions).length ? conditions : undefined,
			// Stats a function scales at runtime (by stamina, ammo and so on).
			scaledStats: scaled.length ? scaled.sort() : undefined,
			// Stats with a condition of their own.
			statConditions: perStat.length ? perStat.sort() : undefined,
			// The debuffs it puts on the enemy hit, in targetStacks' order.
			targetBuffs: b.target_buff_data?.internal_buff_name
				? [b.target_buff_data.internal_buff_name].flat()
				: undefined,
			stackOffset: b.stack_offset,
			// A stepped_stat_buff applies its stats once per step (stepped stats:
			// the step's own table); the step is clamped to this range.
			stepRange: b.step_range,
			keywords: keywords.length ? keywords : undefined,
			ranks: values
		}
	};
}

// Marks by family, from the weapon templates (bot weapons left out).
const marksByFamily: Record<string, string[]> = {};
for await (const file of new Bun.Glob('*/*.lua').scan(templatesDir)) {
	const path = file.replace(/\\/g, '/');
	if (path.startsWith('bot_weapons/')) continue;
	const mark = path.slice(path.indexOf('/') + 1, -4);
	if (!(mark in WEAPONS)) continue;
	const src = await Bun.file(`${templatesDir}/${path}`).text();
	for (const [, family] of src.matchAll(/weapon_traits\/weapon_traits_bespoke_(\w+)"\)/g))
		(marksByFamily[family] ??= []).push(mark);
}

// The armoury item for each blessing. Item ids (content/items/traits/
// bespoke_<family>/<suffix>) and trait names mostly share their suffix, but
// not always (stacking_rending_on_one_hit_kills is the item of
// ..._stacking_rending_on_one_hit_kill), and the item-to-trait link is in the
// game's item master data, not the source. So within a family an exact
// suffix wins, then the closest by shared words (at least half of them).
// A few ids leave "ogryn_" out of the family (weapon_trait_bespoke_
// heavystubber_p1_... in ogryn_heavystubber_p1), one doubles "bespoke_".
function traitSuffix(id: string, family: string) {
	const rest = id.replace(/^weapon_trait_(bespoke_)+/, '');
	const prefix = [family, family.replace(/^ogryn_/, '')].find((f) => rest.startsWith(`${f}_`)) ?? family;
	return rest.slice(prefix.length + 1);
}
const stem = (w: string) => w.replace(/(es|ed|s)$/, '').replace(/^(melee|ranged|attack)$/, '');
const words = (s: string) => new Set(s.split('_').map(stem).filter(Boolean));
function similarity(a: string, b: string) {
	const wa = words(a);
	const wb = words(b);
	const shared = [...wa].filter((w) => wb.has(w)).length;
	return shared / new Set([...wa, ...wb]).size;
}
const itemOf: Record<string, { id: string; exact: boolean }> = {};
for (const family of new Set(Object.values(raw.blessings).map((b) => b.family))) {
	const prefix = `content/items/traits/bespoke_${family}/`;
	const unmatched = new Set(
		Object.keys(itemNames)
			.filter((k) => k.startsWith(prefix))
			.map((k) => k.slice(prefix.length))
	);
	const traits = Object.entries(raw.blessings)
		.filter(([, b]) => b.family === family)
		.map(([id]) => id);
	for (const id of traits) {
		const suffix = traitSuffix(id, family);
		if (unmatched.has(suffix)) itemOf[id] = { id: prefix + suffix, exact: true };
	}
	for (const { id } of Object.values(itemOf)) unmatched.delete(id.slice(prefix.length));
	const pairs = traits
		.filter((id) => !itemOf[id])
		.flatMap((id) => [...unmatched].map((item) => ({ id, item, score: similarity(traitSuffix(id, family), item) })))
		.filter((p) => p.score >= 0.5)
		.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id) || a.item.localeCompare(b.item));
	for (const p of pairs)
		if (!itemOf[p.id] && unmatched.has(p.item)) {
			unmatched.delete(p.item);
			itemOf[p.id] = { id: prefix + p.item, exact: false };
		}
}

// item-names.json lacks many families' items. A blessing with no item of its
// own gets the name other families give the same effect (the same suffix,
// else the closest at two thirds of words shared), when they all agree.
const namesBySuffix: Record<string, Set<string>> = {};
for (const [k, v] of Object.entries(itemNames)) {
	const m = k.match(/^content\/items\/traits\/bespoke_[^/]+\/(.+)$/);
	if (m) (namesBySuffix[m[1]] ??= new Set()).add(v);
}
function guessName(id: string, family: string): string | undefined {
	const suffix = traitSuffix(id, family);
	const agreed = Object.entries(namesBySuffix).filter(([, names]) => names.size === 1);
	const exact = agreed.find(([s]) => s === suffix);
	const [best] = exact
		? [exact]
		: agreed
				.map(([s, names]) => ({ s, names, score: similarity(suffix, s) }))
				.filter((c) => c.score >= 2 / 3)
				.sort((a, b) => b.score - a.score || a.s.localeCompare(b.s))
				.map((c) => [c.s, c.names] as const);
	return best ? [...best[1]][0] : undefined;
}

const dropped: Record<string, string[]> = {};
const drop = (reason: string, id: string) => (dropped[reason] ??= []).push(id);
const missingNames: string[] = [];
const fuzzyNames: string[] = [];
const blessings: Record<string, unknown> = {};

for (const [id, t] of Object.entries(raw.blessings)) {
	const buffs: ReturnType<typeof describeBuff>[] = [];
	let missing = false;
	// Stats a rank override names that some buff of the blessing has.
	const applied = new Set<string>();
	for (const [name, overrides] of Object.entries(t.buffs)) {
		const b = raw.buffs[name];
		if (!b) {
			missing = true;
			continue;
		}
		const ranks = [0, 1, 2, 3].map((i) => atRank(b, overrides[i], applied));
		buffs.push(describeBuff(name, 'self', ranks));
		// Buffs it adds. Its child and internal buffs get the same override
		// (added with it as parent_buff_template); debuffs on the target do not.
		const walk = (from: string, depth: number) => {
			for (const [linked, role] of Object.entries(raw.buffs[from].links)) {
				const lb = raw.buffs[linked];
				const lr = role === 'target' ? [lb, lb, lb, lb] : [0, 1, 2, 3].map((i) => atRank(lb, overrides[i], applied));
				buffs.push(describeBuff(linked, role, lr));
				if (depth < 2) walk(linked, depth + 1);
			}
		};
		walk(name, 1);
		for (const o of overrides)
			for (const stat of Object.keys(obj<Stats>((o as { stat_buffs?: Stats }).stat_buffs) ?? {}))
				if (!applied.has(stat) && !unappliedOverrides.includes(`${id}: ${stat}`)) unappliedOverrides.push(`${id}: ${stat}`);
	}
	if (!buffs.length && missing) {
		drop('no buff template in the source', id);
		continue;
	}
	if (!buffs.some((b) => b.effect)) {
		const names = buffs.map((b) => b.buff.name).join(' ');
		const reason = /bleed|burninating|warp_fire|flamer_assault/.test(names + id)
			? 'damage over time only (bleed/burn stacks, no stat)'
			: /explosion|explode/.test(id)
				? 'explosion on proc (its own damage profile, no stat)'
				: 'no damage, crit, weakspot, rending, power, cleave, finesse or attack speed effect';
		drop(reason, id);
		continue;
	}
	// The blessing's own buff stays for its trigger; others only if they matter.
	const kept = buffs.filter((b) => b.effect || b.buff.role === 'self').map((b) => b.buff);
	const item = itemOf[id];
	const guessed = item ? undefined : guessName(id, t.family);
	if (!item) missingNames.push(`${id}${guessed ? ` (named ${guessed} from other families)` : ''}`);
	else if (!item.exact) fuzzyNames.push(`${id} -> ${item.id.slice(item.id.lastIndexOf('/') + 1)} (${itemNames[item.id]})`);
	const formatValues = obj<Record<string, (string | false)[]>>(t.format_values);
	blessings[id] = {
		family: t.family,
		name: item ? itemNames[item.id] : guessed,
		// Set when the name is another family's name for the same effect.
		nameGuessed: guessed ? true : undefined,
		// The armoury's item id. itemIdGuessed: matched by similar words, not
		// the same suffix (see itemOf).
		itemId: item?.id,
		itemIdGuessed: item && !item.exact ? true : undefined,
		formatValues: formatValues
			? Object.fromEntries(
					Object.entries(formatValues)
						.sort(([a], [b]) => a.localeCompare(b))
						.map(([k, v]) => [k, v.map((x) => (x === false ? null : x))])
				)
			: undefined,
		buffs: kept
	};
}

const families = Object.fromEntries(
	[...new Set(Object.values(raw.blessings).map((b) => b.family))].sort().map((family) => {
		const marks = (marksByFamily[family] ?? []).sort();
		return [family, { name: marks.length ? WEAPONS[marks[0] as keyof typeof WEAPONS].family : undefined, marks }];
	})
);

const data = {
	source: version,
	// How each stat combines: additive_multiplier stats are summed, then added
	// to 1; multiplicative_multiplier stats multiply; value stats are summed.
	statTypes: Object.fromEntries([...usedStats].sort().map((s) => [s, raw.stat_buff_types[s] ?? null])),
	statCategories: Object.fromEntries(
		[...usedStats].sort().map((s) => [s, TARGET_STATS.test(s) && !category(s) ? 'enemyDamageTaken' : category(s)])
	),
	families,
	blessings: Object.fromEntries(Object.entries(blessings).sort(([a], [b]) => a.localeCompare(b)))
};

await Bun.write(out, JSON.stringify(data, null, '\t') + '\n');

if (fuzzyNames.length) console.log(`Items matched by similar name:\n  ${fuzzyNames.join('\n  ')}`);
if (missingNames.length) console.warn(`No item in item-names.json for: ${missingNames.join(', ')}`);
if (unappliedOverrides.length)
	console.warn(`Rank overrides naming a stat the buff does not have (the game ignores them):\n  ${unappliedOverrides.join('\n  ')}`);
for (const [reason, ids] of Object.entries(dropped)) console.log(`Dropped ${ids.length}: ${reason}`);
console.log(`Wrote ${Object.keys(blessings).length} of ${Object.keys(raw.blessings).length} blessings from "${version}" to ${out}`);
