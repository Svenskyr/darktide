// Weapon attacks: each mark's attacks, the damage profiles behind them, and how
// a weapon's stats move those profiles' values, for damage and breakpoint
// maths.
//
// The data comes from the game's scripts: weapon templates, damage profile
// templates and the stat trait templates. The lookups below follow the
// game's own:
//
//   WeaponTweakTemplates.calculate_lerp_values  stats to lerp values
//     (extension_systems/weapon/utilities/weapon_tweak_templates.lua)
//   DamageProfile.lerp_value_from_path          lerp values to profile values
//   DamageProfile.target_settings               a cleave target's settings
//   DamageProfile.armor_damage_modifier         armour modifier for a hit
//   DamageProfile.dropoff_scalar                range dropoff
//     (all in utilities/attack/damage_profile.lua)
//
// Many profile values are a [min, max] pair, and a weapon's stats choose
// where in it the value sits. Each stat adds to a lerp position (0 to 1) for
// some of an action's values: Damage might move targets[1].power_distribution.
// attack from 0.25 to 0.75 of the way as the stat goes from 0 to 100%. The
// positions are summed and clamped, and anything no stat touches sits at 0.5.
//
// Profiles keep the game's snake_case keys, so stat tweak paths and the
// game's code read the same. Gore settings (wounds_template) are left out.
//
// Regenerate the data with `bun scripts/weapons.ts`.

import data from './data/weapon-attacks.json';
import type { ArmorType, ShieldArmorType } from './enemies.js';
import type { BaseStat } from './weapon-stats.js';

/** Every armour type a profile has a modifier for. */
export type DamageArmorType = ArmorType | ShieldArmorType | 'player';
export type PowerType = 'attack' | 'impact';

/** A value a weapon's stats move between min and max, or a fixed one. */
export type Lerpable = number | [min: number, max: number];

export type ArmorModifiers<V = Lerpable> = Partial<Record<PowerType, Partial<Record<DamageArmorType, V>>>>;
export type RangedArmorModifiers<V = Lerpable> = Partial<Record<'near' | 'far', ArmorModifiers<V>>>;

/** One cleave target's settings: targets[1] is the first enemy hit. */
export interface TargetSettings<V = Lerpable> {
	power_distribution?: Partial<Record<PowerType, V>>;
	power_distribution_ranged?: Partial<Record<PowerType, Partial<Record<'near' | 'far', V>>>>;
	armor_damage_modifier?: ArmorModifiers<V>;
	armor_damage_modifier_ranged?: RangedArmorModifiers<V>;
	armor_damage_modifier_ranged_charged?: RangedArmorModifiers<V>;
	boost_curve?: number[];
	boost_curve_multiplier_finesse?: V;
	finesse_boost?: Partial<Record<DamageArmorType, number>>;
	crit_boost?: number;
	power_level_multiplier?: V;
	[key: string]: unknown;
}

export interface DamageProfile<V = Lerpable> {
	name: string;
	/** Settings by cleave target, keyed "1", "2", ... with "default_target" for the rest. */
	targets: Record<string, TargetSettings<V>>;
	armor_damage_modifier?: ArmorModifiers<V>;
	armor_damage_modifier_ranged?: RangedArmorModifiers<V>;
	armor_damage_modifier_ranged_charged?: RangedArmorModifiers<V>;
	crit_mod?: ArmorModifiers<V>;
	cleave_distribution?: Partial<Record<PowerType, V>>;
	power_distribution?: Partial<Record<PowerType, V>>;
	ranges?: { min: V; max: V };
	damage_type?: string;
	stagger_category?: string;
	melee_attack_strength?: string;
	[key: string]: unknown;
}

/** A profile with every value resolved for a weapon's stats. */
export type ResolvedProfile = DamageProfile<number>;
export type ResolvedTarget = TargetSettings<number>;

export interface ExplosionTemplate {
	name: string;
	close_damage_profile?: string;
	damage_profile?: string;
	radius?: number | [number, number];
	close_radius?: number | [number, number];
	[key: string]: unknown;
}

/** The groups the weapon's stats page sorts attacks into. */
export type AttackGroup =
	/** Light attacks, or a ranged weapon's primary fire (hip fire). */
	| 'primary'
	/** Heavy attacks, or secondary fire (aimed, charged or braced). */
	| 'secondary'
	| 'special'
	/** Damaging actions the stats page doesn't list: pushes, push follow-ups, alternate chains. */
	| 'other';

export interface Attack {
	/** Action name, such as `action_left_light`. */
	action: string;
	group: AttackGroup;
	/** Uses the action's special profile, as with a shotgun's special shell. */
	special?: true;
}

export interface WeaponAction {
	kind: string;
	damageType?: string;
	/**
	 * The profiles the game treats as the action's own, by sweep or fire
	 * configuration: the normal profile, and those for an active special, an
	 * aborted attack, or an aborted attack with an active special.
	 */
	main?: { profile?: string; special?: string; onAbort?: string; specialOnAbort?: string }[];
	/** The action's explosion template, if it has one. */
	explosion?: string;
	/** Every profile the action can use, with where it sits in the action (sticky hits, push inner and outer, ...). */
	profiles: { path: string; profile: string }[];
	explosions?: { path: string; template: string }[];
	/**
	 * The crit chance the action adds (its weapon handling template's
	 * critical_strike.chance_modifier); a pair is lerped by the weapon_handling
	 * stat tweaks at critical_strike.chance_modifier.
	 */
	critChance?: Lerpable;
}

/** The trait templates a stat applies to an action, by name; overrides apply to one profile of the action only. */
export interface StatTweaks {
	templates: string[];
	overrides?: Record<string, string[]>;
}

export interface WeaponAttacks {
	ranged: boolean;
	attacks: Attack[];
	actions: Record<string, WeaponAction>;
	/** By stat id, then tweak type, then action. */
	stats: Record<string, Partial<Record<TweakType, Record<string, StatTweaks>>>>;
}

export type TweakType = 'damage' | 'explosion' | 'weapon_handling';
type TweakValue = number | { min: number; max: number };
/** A path into a profile, then how far the stat moves that value's lerp position. */
type TweakRow = (string | number | TweakValue)[];

/** Lerp positions, shaped like the profile they apply to. */
export interface LerpValues {
	[key: string]: number | LerpValues;
}

interface Data {
	source: string;
	settings: {
		powerLevel: {
			default_armor_damage_modifier: ArmorModifiers<number>;
			default_boost_curve_multiplier: number;
			default_power_level: number;
			boost_curves: Record<string, number[]>;
			[key: string]: unknown;
		};
		damageProfile: {
			default_crit_mod: number;
			min_crit_mod: number;
			damage_lerp_values: Record<string, [number, number]>;
			[key: string]: unknown;
		};
	};
	weapons: Record<string, WeaponAttacks>;
	tweaks: Record<TweakType, Record<string, TweakRow[]>>;
	profiles: Record<string, DamageProfile>;
	explosions: Record<string, ExplosionTemplate>;
}

const DATA = data as unknown as Data;

/** The game version the data comes from. */
export const SOURCE = DATA.source;
export const POWER_LEVEL_SETTINGS = DATA.settings.powerLevel;
export const DAMAGE_PROFILE_SETTINGS = DATA.settings.damageProfile;

/** Where a value sits in its [min, max] when no stat moves it (DEFAULT_FALLBACK_LERP_VALUE). */
const DEFAULT_LERP_VALUE = 0.5;
/** The stat value used for a stat the weapon doesn't have (DEFAULT_STAT_TRAIT_VALUE.default). */
const DEFAULT_STAT_VALUE = 0.5;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** A mark's attacks, actions and stat tweaks, such as for `combatsword_p1_m1`. */
export const weaponAttacks = (mark: string): WeaponAttacks | undefined => DATA.weapons[mark];

/** Every mark we have attack data for. */
export const ATTACK_MARKS = Object.keys(DATA.weapons);

export const damageProfile = (name: string): DamageProfile | undefined => DATA.profiles[name];
export const explosionTemplate = (name: string): ExplosionTemplate | undefined => DATA.explosions[name];
export const statTweakTemplate = (type: TweakType, name: string): TweakRow[] | undefined => DATA.tweaks[type][name];

/**
 * The profile an attack uses: its action's first sweep or fire configuration,
 * or the special profile for a special attack.
 */
export function attackProfile(weapon: WeaponAttacks, attack: Attack): string | undefined {
	const action = weapon.actions[attack.action];
	const main = action?.main?.[0];
	if (attack.special && main?.special) return main.special;
	return main?.profile ?? action?.profiles[0]?.profile;
}

function addTweak(tree: LerpValues, row: TweakRow, statValue: number) {
	const value = row[row.length - 1] as TweakValue;
	const amount = typeof value === 'number' ? value : lerp(value.min, value.max, statValue);
	let node = tree;
	for (const key of row.slice(0, -2)) {
		const next = node[String(key)];
		node = typeof next === 'object' ? next : (node[String(key)] = {});
	}
	const key = String(row[row.length - 2]);
	const existing = node[key];
	node[key] = clamp01((typeof existing === 'number' ? existing : 0) + amount);
}

/**
 * Lerp positions by action for a weapon's stats (values from 0 to 1, as the
 * armoury sends them). An action's tree can hold a subtree for one of its
 * profiles; see profileLerpValues.
 */
export function lerpValues(mark: string, stats: BaseStat[], type: TweakType = 'damage'): Record<string, LerpValues> {
	const weapon = DATA.weapons[mark];
	const out: Record<string, LerpValues> = {};
	if (!weapon) return out;
	const values = new Map(stats.map((s) => [s.id, s.value]));
	for (const [stat, byType] of Object.entries(weapon.stats)) {
		const statValue = values.get(stat) ?? DEFAULT_STAT_VALUE;
		for (const [action, tweaks] of Object.entries(byType[type] ?? {})) {
			const tree = (out[action] ??= {});
			for (const name of tweaks.templates) {
				for (const row of DATA.tweaks[type][name] ?? []) addTweak(tree, row, statValue);
			}
			for (const [profile, names] of Object.entries(tweaks.overrides ?? {})) {
				const existing = tree[profile];
				const sub = typeof existing === 'object' ? existing : (tree[profile] = {});
				for (const name of names) for (const row of DATA.tweaks[type][name] ?? []) addTweak(sub, row, statValue);
			}
		}
	}
	return out;
}

/** The crit chance an action adds, for the weapon's stats (CriticalStrike.chance's chance_modifier). */
export function actionCritChance(mark: string, action: string, stats: BaseStat[]): number {
	const value = DATA.weapons[mark]?.actions[action]?.critChance;
	if (value === undefined) return 0;
	if (!isLerpPair(value)) return value;
	const lerps = lerpValues(mark, stats, 'weapon_handling')[action] ?? {};
	return lerp(value[0], value[1], lerpValueFromPath(lerps, 'critical_strike', 'chance_modifier'));
}

/** The lerp positions for one profile of an action: its own subtree if the stats name it, else the action's. */
export function profileLerpValues(actionLerps: LerpValues | undefined, profile: string): LerpValues {
	const own = actionLerps?.[profile];
	return typeof own === 'object' ? own : (actionLerps ?? {});
}

/** The lerp position at a path, or the default if no stat moves it. */
export function lerpValueFromPath(lerps: LerpValues, ...path: (string | number)[]): number {
	let node: LerpValues | number | undefined = lerps;
	for (const key of path) node = typeof node === 'object' ? node[String(key)] : undefined;
	return typeof node === 'number' ? node : DEFAULT_LERP_VALUE;
}

const isLerpPair = (v: unknown): v is [number, number] =>
	Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number';

function resolveValues(value: unknown, lerps: LerpValues, path: string[]): unknown {
	if (isLerpPair(value)) return lerp(value[0], value[1], lerpValueFromPath(lerps, ...path));
	if (Array.isArray(value)) return value;
	if (!value || typeof value !== 'object') return value;
	return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveValues(v, lerps, [...path, k])]));
}

/** A cleave target's lerp positions: its own, else default_target's (DamageProfile.lerp_values). */
export function targetLerpValues(lerps: LerpValues, target: string | number): LerpValues {
	const targets = lerps.targets;
	if (typeof targets !== 'object') return {};
	const own = targets[String(target)] ?? targets.default_target;
	return typeof own === 'object' ? own : {};
}

/**
 * A profile with every [min, max] pair resolved to a number. Target settings
 * read their lerp positions from the target's own subtree, falling back to
 * default_target's, as the game does.
 */
export function resolveProfile(profile: DamageProfile, lerps: LerpValues = {}): ResolvedProfile {
	const { targets, ...rest } = profile;
	const resolved = resolveValues(rest, lerps, []) as Omit<ResolvedProfile, 'targets'> & { name: string };
	const resolvedTargets = Object.fromEntries(
		Object.entries(targets).map(([key, settings]) => [key, resolveValues(settings, targetLerpValues(lerps, key), []) as ResolvedTarget])
	);
	return { ...resolved, targets: resolvedTargets };
}

export interface ResolvedAttack extends Attack {
	profile: ResolvedProfile;
}

/** A mark's attacks with their profiles resolved for its stats. */
export function resolveAttacks(mark: string, stats: BaseStat[]): ResolvedAttack[] {
	const weapon = DATA.weapons[mark];
	if (!weapon) return [];
	const lerps = lerpValues(mark, stats);
	return weapon.attacks.flatMap((attack) => {
		const name = attackProfile(weapon, attack);
		const profile = name && DATA.profiles[name];
		if (!profile) return [];
		return [{ ...attack, profile: resolveProfile(profile, profileLerpValues(lerps[attack.action], name)) }];
	});
}

/** A cleave target's settings: target 1 is the first enemy hit (DamageProfile.target_settings). */
export const targetSettings = <V>(profile: DamageProfile<V>, target: number): TargetSettings<V> | undefined =>
	profile.targets[String(target)] ?? profile.targets.default_target;

/** Armour a hit counts as when it penetrates armour (armor_penetrating_conversion). */
const ARMOR_PENETRATING_CONVERSION: Partial<Record<DamageArmorType, DamageArmorType>> = {
	armored: 'unarmored',
	super_armor: 'armored'
};

export interface ArmorModifierOptions {
	critical?: boolean;
	/** From 0 at close range to 1 at far range; see dropoffScalar. */
	dropoff?: number;
	armorPenetrating?: boolean;
	/** From 0 to 1, for charged ranged attacks. */
	chargeLevel?: number;
}

/**
 * How much of a hit's power gets through an armour type, from a resolved
 * profile (DamageProfile.armor_damage_modifier). Ranged modifiers blend near
 * and far by dropoff; a critical hit adds the profile's crit modifier.
 */
export function armorDamageModifier(
	powerType: PowerType,
	profile: ResolvedProfile,
	target: ResolvedTarget,
	armorType: DamageArmorType,
	{ critical = false, dropoff, armorPenetrating = false, chargeLevel }: ArmorModifierOptions = {}
): number {
	if (armorPenetrating) armorType = ARMOR_PENETRATING_CONVERSION[armorType] ?? armorType;

	const ranged = target.armor_damage_modifier_ranged;
	const rangedCharged = target.armor_damage_modifier_ranged_charged;
	let targetNear = ranged?.near?.[powerType]?.[armorType];
	let targetFar = ranged?.far?.[powerType]?.[armorType];
	const targetNearCharged = rangedCharged?.near?.[powerType]?.[armorType];
	const targetFarCharged = rangedCharged?.far?.[powerType]?.[armorType];
	if (chargeLevel !== undefined && targetNearCharged !== undefined && targetNear !== undefined)
		targetNear = lerp(targetNear, targetNearCharged, chargeLevel);
	if (chargeLevel !== undefined && targetFarCharged !== undefined && targetFar !== undefined)
		targetFar = lerp(targetFar, targetFarCharged, chargeLevel);

	let near = targetNear;
	let nearCharged: number | undefined;
	if (near === undefined) {
		near = profile.armor_damage_modifier_ranged?.near?.[powerType]?.[armorType];
		nearCharged = profile.armor_damage_modifier_ranged_charged?.near?.[powerType]?.[armorType];
	}
	let far = targetFar;
	let farCharged: number | undefined;
	if (far === undefined) {
		far = profile.armor_damage_modifier_ranged?.far?.[powerType]?.[armorType];
		farCharged = profile.armor_damage_modifier_ranged_charged?.far?.[powerType]?.[armorType];
	}

	let modifier: number;
	if (near !== undefined && far !== undefined) {
		if (chargeLevel !== undefined && nearCharged !== undefined) near = lerp(near, nearCharged, chargeLevel);
		if (chargeLevel !== undefined && farCharged !== undefined) far = lerp(far, farCharged, chargeLevel);
		modifier = lerp(near, far, dropoff ?? 0);
	} else {
		modifier =
			target.armor_damage_modifier?.[powerType]?.[armorType] ??
			profile.armor_damage_modifier?.[powerType]?.[armorType] ??
			POWER_LEVEL_SETTINGS.default_armor_damage_modifier[powerType]?.[armorType] ??
			0;
	}

	if (critical) {
		const critMod = profile.crit_mod?.[powerType]?.[armorType] ?? DAMAGE_PROFILE_SETTINGS.default_crit_mod;
		modifier = Math.max(modifier + critMod, DAMAGE_PROFILE_SETTINGS.min_crit_mod);
	}
	return modifier;
}

/**
 * Where a hit at a distance sits between the profile's close and far ranges:
 * 0 up to ranges.min, 1 from ranges.max (DamageProfile.dropoff_scalar).
 * Undefined if the profile has no ranges.
 */
export function dropoffScalar(distance: number, profile: ResolvedProfile): number | undefined {
	const ranges = profile.ranges;
	if (!ranges) return undefined;
	const { min, max } = ranges;
	if (distance >= max) return 1;
	if (distance <= min) return 0;
	return (distance - min) / (max - min);
}

/** A target's boost curve multiplier, such as for finesse (DamageProfile.boost_curve_multiplier). */
export const boostCurveMultiplier = (target: ResolvedTarget, name: string): number =>
	(target[name] as number | undefined) ?? POWER_LEVEL_SETTINGS.default_boost_curve_multiplier;
