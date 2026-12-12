// Breakpoints: a weapon's attacks, what their damage profiles do, and how
// many hits each takes to kill an enemy, for a build's buffs.
//
// This joins the pieces: weapon-attacks.ts gives the attacks and resolves
// their profiles for the weapon's stats, buffs.ts folds the build's buffs into
// stat tables, and damage.ts works out the hit. Covered: melee sweeps and
// direct ranged fire (hit scan, pellets, beams, projectiles), against the
// first enemy an attack hits. Not yet: explosions, charge levels, cleave
// targets past the first, damage over time.

import type { CritScaledBuff } from './buffs.js';
import {
	actionCritChance,
	attackProfile,
	armorDamageModifier,
	damageProfile,
	lerpValues,
	profileLerpValues,
	resolveProfile,
	targetSettings,
	weaponAttacks,
	type Attack,
	type DamageArmorType,
	type DamageProfile,
	type LerpValues,
	type ResolvedProfile,
	type ResolvedTarget
} from './weapon-attacks.js';
import { calculateDamage, healthDamage, hitsToKill, maxHitMass, type DamageResult, type TargetState } from './damage.js';
import { PL } from './damage/settings.js';
import { enemyHealth, type DifficultyName, type Enemy } from './enemies.js';
import type { BaseStat } from './weapon-stats.js';

/** The armour types a profile's modifiers cover, as the stats page lists them. */
export const ARMOR_TYPES = ['unarmored', 'armored', 'resistant', 'berserker', 'super_armor', 'disgustingly_resilient'] as const;
export type ArmorTypeName = (typeof ARMOR_TYPES)[number];

export const ARMOR_NAMES: Record<ArmorTypeName, string> = {
	unarmored: 'Unarmoured',
	armored: 'Flak',
	resistant: 'Unyielding',
	berserker: 'Maniac',
	super_armor: 'Carapace',
	disgustingly_resilient: 'Infested'
};

/** Action kinds the calculator handles, by the attack type the game gives their hits. */
const ACTION_ATTACK_TYPES: Record<string, 'melee' | 'ranged'> = {
	sweep: 'melee',
	shoot_hit_scan: 'ranged',
	shoot_pellets: 'ranged',
	shoot_beam: 'ranged',
	shoot_projectile: 'ranged',
	spawn_projectile: 'ranged'
};

export interface WeaponAttack extends Attack {
	/** "Light 1", "Heavy 2", "Special", "Primary", ... */
	label: string;
	kind: string;
	attackType: 'melee' | 'ranged';
	damageType?: string;
	profileName: string;
	profile: DamageProfile;
	/** The profile's lerp positions for the weapon's stats. */
	lerps: LerpValues;
	resolved: ResolvedProfile;
	/** Damage is per pellet. */
	pellets: boolean;
	/** The crit chance the action adds, for the weapon's stats (hatchets, knives, revolvers, ...). */
	critModifier: number;
	/** The weapon is ranged (its keywords), which decides the crit stats Channelled Devastation counts. */
	weaponRanged: boolean;
}

const GROUP_LABELS = {
	melee: { primary: 'Light', secondary: 'Heavy', special: 'Special' },
	ranged: { primary: 'Primary', secondary: 'Secondary', special: 'Special' }
} as const;

const humanizeAction = (action: string) => {
	const s = action.replace(/^action_/, '').replace(/_/g, ' ');
	return s.charAt(0).toUpperCase() + s.slice(1);
};

/**
 * A weapon mark's attacks the calculator handles, with their profiles
 * resolved for the weapon's stats. Groups in the game's order; within a group,
 * numbered when there's more than one ("Light 1", "Light 2"). Actions the
 * stats page doesn't list (pushes, push follow-ups, alternate chains) are
 * left out unless `other` is set.
 */
export function weaponAttackList(mark: string, stats: BaseStat[], { other = false } = {}): WeaponAttack[] {
	const weapon = weaponAttacks(mark);
	if (!weapon) return [];
	const lerps = lerpValues(mark, stats);
	const out: WeaponAttack[] = [];
	for (const attack of weapon.attacks) {
		if (attack.group === 'other' && !other) continue;
		const action = weapon.actions[attack.action];
		const attackType = action && ACTION_ATTACK_TYPES[action.kind];
		const profileName = attackProfile(weapon, attack);
		const profile = profileName ? damageProfile(profileName) : undefined;
		if (!action || !attackType || !profileName || !profile) continue;
		const profileLerps = profileLerpValues(lerps[attack.action], profileName);
		out.push({
			...attack,
			label: '',
			kind: action.kind,
			attackType,
			damageType: action.damageType,
			profileName,
			profile,
			lerps: profileLerps,
			resolved: resolveProfile(profile, profileLerps),
			pellets: action.kind === 'shoot_pellets',
			critModifier: actionCritChance(mark, attack.action, stats),
			weaponRanged: weapon.ranged
		});
	}
	// Labels: by group, numbered when a group has several.
	const counts = new Map<string, number>();
	for (const a of out) counts.set(a.group, (counts.get(a.group) ?? 0) + 1);
	const seen = new Map<string, number>();
	for (const a of out) {
		if (a.group === 'other') {
			a.label = humanizeAction(a.action);
			continue;
		}
		const n = (seen.get(a.group) ?? 0) + 1;
		seen.set(a.group, n);
		const base = GROUP_LABELS[a.attackType][a.group];
		a.label = (counts.get(a.group) ?? 0) > 1 ? `${base} ${n}` : base;
	}
	return out;
}

/** The parts of a build the maths reads. */
export interface BuildStats {
	stats?: Record<string, number>;
	targetStats?: Record<string, number>;
	keywords?: ReadonlySet<string>;
	/** The class's base crit chance. */
	baseCritChance?: number;
	/** Buffs sized by crit chance (Channelled Devastation). */
	critScaled?: readonly CritScaledBuff[];
}

/**
 * Crit chance as CriticalStrike.chance works it out: class base, plus crit
 * buffs (melee or ranged ones by `type`), plus the action's own bonus,
 * clamped to 0-1; then, unless `beforeConversion`, less the share
 * critical_strike_chance_to_damage_convert turns into damage.
 */
function critChanceFor(attack: WeaponAttack, build: BuildStats, type: 'melee' | 'ranged' | undefined, beforeConversion = false) {
	const stats = build.stats ?? {};
	const typed = type === 'melee' ? (stats.melee_critical_strike_chance ?? 0) : type === 'ranged' ? (stats.ranged_critical_strike_chance ?? 0) : 0;
	const chance = Math.min(Math.max((build.baseCritChance ?? 0) + (stats.critical_strike_chance ?? 0) + typed + attack.critModifier, 0), 1);
	return beforeConversion ? chance : chance * (1 - (stats.critical_strike_chance_to_damage_convert ?? 0));
}

export interface CritChance {
	/** The chance an attack crits, 0 to 1. */
	chance: number;
	/** Set when a keyword decides it instead: guaranteed or prevented. */
	forced?: 'guaranteed' | 'prevented';
}

/** The chance an attack crits with a build, as ActionWeaponBase._check_for_critical_strike rolls it. */
export function attackCritChance(attack: WeaponAttack, build: BuildStats = {}): CritChance {
	const k = build.keywords;
	if (k?.has('prevent_critical_strike')) return { chance: 0, forced: 'prevented' };
	if (
		k?.has('guaranteed_critical_strike') ||
		(attack.attackType === 'ranged' && k?.has('guaranteed_ranged_critical_strike')) ||
		(attack.attackType === 'melee' && k?.has('guaranteed_melee_critical_strike'))
	)
		return { chance: 1, forced: 'guaranteed' };
	return { chance: critChanceFor(attack, build, attack.attackType) };
}

/**
 * The build's stats with crit-scaled buffs added for this attack. Channelled
 * Devastation reads crit chance after conversion, and melee or ranged by the
 * weapon's keywords, not the attack's.
 */
function critScaledStats(attack: WeaponAttack, build: BuildStats): Record<string, number> {
	const stats = build.stats ?? {};
	if (!build.critScaled?.length) return stats;
	const out = { ...stats };
	const chance = critChanceFor(attack, build, attack.weaponRanged ? 'ranged' : 'melee');
	for (const b of build.critScaled) {
		// Rounded first, as the game's chance is a float sum (0.1 + 0.05 + ...).
		const stacks = Math.min(Math.floor(Number((chance / b.critPerStack).toFixed(9))), b.maxStacks);
		out[b.stat] = (out[b.stat] ?? 1) + b.perStack * stacks;
	}
	return out;
}

export interface ProfileSummary {
	/** Power distribution against the first target, near and far for ranged profiles with a ranged distribution. */
	power: { attack: number; impact: number; far?: { attack: number; impact: number } };
	/** Max hit mass the attack cuts through (cleave), for attack and impact. */
	cleave: { attack: number; impact: number };
	/** Armour damage modifiers for attack, against the first target: near (or melee) and far for ranged, then the same on a crit. */
	adm: Record<ArmorTypeName, { near: number; far?: number; crit: number; critFar?: number }>;
	/** Finesse boost on a weakspot hit, by armour. */
	finesseBoost: Record<ArmorTypeName, number>;
	critBoost: number;
	/** The chance the attack crits with the build. */
	critChance: CritChance;
	/** Close and far range in metres, for ranged profiles with dropoff. */
	ranges?: { min: number; max: number };
}

/** What an attack's profile does against its first target, after the weapon's stats. */
export function profileSummary(attack: WeaponAttack, build: BuildStats = {}): ProfileSummary {
	const p = attack.resolved;
	const t: ResolvedTarget = targetSettings(p, 1) ?? {};
	const rangedDist = (t.power_distribution_ranged ?? p.power_distribution_ranged) as ResolvedTarget['power_distribution_ranged'];
	const dist = t.power_distribution ?? p.power_distribution ?? {};
	const hasFar = attack.attackType === 'ranged' && !!p.ranges;
	const power = rangedDist && hasFar
		? {
				attack: rangedDist.attack?.near ?? 0,
				impact: rangedDist.impact?.near ?? 0,
				far: { attack: rangedDist.attack?.far ?? 0, impact: rangedDist.impact?.far ?? 0 }
			}
		: { attack: dist.attack ?? 0, impact: dist.impact ?? 0 };
	const adm = {} as ProfileSummary['adm'];
	const finesseBoost = {} as ProfileSummary['finesseBoost'];
	for (const armor of ARMOR_TYPES) {
		const near = armorDamageModifier('attack', p, t, armor, { dropoff: hasFar ? 0 : undefined });
		adm[armor] = {
			near,
			far: hasFar ? armorDamageModifier('attack', p, t, armor, { dropoff: 1 }) : undefined,
			crit: armorDamageModifier('attack', p, t, armor, { critical: true, dropoff: hasFar ? 0 : undefined }),
			critFar: hasFar ? armorDamageModifier('attack', p, t, armor, { critical: true, dropoff: 1 }) : undefined
		};
		finesseBoost[armor] =
			t.finesse_boost?.[armor] ?? (PL.default_finesse_boost_amount as Partial<Record<DamageArmorType, number>>)[armor] ?? 0;
	}
	return {
		power,
		cleave: maxHitMass(attack.profile, attack.lerps, {
			attackType: attack.attackType,
			stats: build.stats,
			keywords: build.keywords
		}),
		adm,
		finesseBoost,
		critBoost: t.crit_boost ?? (p.crit_boost as number | undefined) ?? PL.default_crit_boost_amount,
		critChance: attackCritChance(attack, build),
		ranges: hasFar ? (p.ranges as { min: number; max: number }) : undefined
	};
}

export type HitZoneChoice = 'body' | 'head';

/** The hit zone for body or head shots on an enemy: torso and head where it has them. */
export function hitZone(enemy: Enemy, zone: HitZoneChoice): string | undefined {
	if (zone === 'head') return enemy.hitZones.includes('head') ? 'head' : undefined;
	return enemy.hitZones.includes('torso') ? 'torso' : (enemy.hitZones.find((z) => z !== 'head') ?? enemy.hitZones[0]);
}

export interface HitOptions {
	enemy: Enemy;
	zone: HitZoneChoice;
	difficulty: DifficultyName;
	crit?: boolean;
	build?: BuildStats;
	target?: TargetState;
	/** Metres, for ranged dropoff and close/far damage buffs. Default 0. */
	distance?: number;
	/** Brittleness stacks on the target, on top of the build's. */
	brittleness?: number;
}

/**
 * Whether Hyper-Critical (broker_passive_melee_crit_instakill) can kill on
 * this hit: a melee crit, on a human-sized enemy (Breed.human_sized: no ogryn
 * or monster tag) that isn't a captain by Breed.enemy_type. That only reads
 * the `captain` tag, so the Dreg captain (`cultist_captain`) isn't spared.
 */
export function critInstakills(attack: WeaponAttack, enemy: Enemy, crit: boolean, build: BuildStats = {}): boolean {
	if (!crit || attack.attackType !== 'melee' || !build.keywords?.has('melee_crit_instakill')) return false;
	const tags = new Set(enemy.tags);
	if (tags.has('ogryn') || tags.has('monster')) return false;
	const captain = tags.has('captain') && !tags.has('elite') && !tags.has('special');
	return !captain;
}

export interface Hit {
	result: DamageResult;
	/** Hits to kill from full health on the difficulty; Infinity if it can't. */
	hits: number;
	/** Hyper-Critical's instakill makes the last hit kill, saving hits. */
	instakill?: boolean;
	health: number;
	zone: string;
}

/** The hit attack makes on an enemy, and how many it takes to kill. Undefined if the enemy has no such hit zone. */
export function attackHit(attack: WeaponAttack, options: HitOptions): Hit | undefined {
	const { enemy, difficulty, crit = false, build = {}, target, distance, brittleness = 0 } = options;
	const zone = hitZone(enemy, options.zone);
	if (!zone) return undefined;
	const stats = critScaledStats(attack, build);
	// critical_strike_chance_to_damage_convert reads the chance before conversion.
	const critChance = critChanceFor(attack, build, attack.attackType, true);
	const result = calculateDamage({
		profile: attack.profile,
		lerps: attack.lerps,
		attackType: attack.attackType,
		damageType: attack.damageType,
		enemy,
		hitZone: zone,
		isCrit: crit,
		stats,
		targetStats: build.targetStats,
		armorPenetrating: build.keywords?.has('armor_penetrating'),
		critChance,
		distance,
		brittleness: brittleness * 0.025,
		target
	});
	const health = enemyHealth(enemy, difficulty);
	const hits = hitsToKill(result.damage, enemy, difficulty);
	if (critInstakills(attack, enemy, crit, build)) {
		const executed = hitsToKill(result.damage, enemy, difficulty, { instakill: true });
		if (executed < hits) return { result, hits: executed, instakill: true, health, zone };
	}
	return { result, hits, health, zone };
}

/** One hit of a chain, with the build and scenario it was made in. */
export interface ChainHit {
	attack: WeaponAttack;
	zone: HitZoneChoice;
	crit: boolean;
	build: BuildStats;
	target?: TargetState;
	distance?: number;
	brittleness?: number;
}

export interface ChainStep {
	/** Damage to health, after the breed's max-hit clamp; undefined if the enemy has no such zone. */
	damage?: number;
	/** Health left after the hit, never below 0. */
	health: number;
	result?: DamageResult;
	/** Hyper-Critical killed the enemy on this hit. */
	instakill?: boolean;
}

export interface ChainResult {
	maxHealth: number;
	steps: ChainStep[];
	/** The 1-based hit that kills, if one does. */
	killedAt?: number;
	/** Damage dealt by the whole chain (up to the kill). */
	total: number;
}

/**
 * A chain of hits on one enemy, in order, from full health. Each hit sees the
 * health left (damage_vs_healthy only counts above 75%); hits after the kill
 * are skipped.
 */
export function chainDamage(hits: readonly ChainHit[], enemy: Enemy, difficulty: DifficultyName): ChainResult {
	const maxHealth = enemyHealth(enemy, difficulty);
	let health = maxHealth;
	const steps: ChainStep[] = [];
	let killedAt: number | undefined;
	// The same tolerance hitsToKill uses, so float noise doesn't miss a kill.
	const EPSILON = 1e-9 * maxHealth;
	for (const [i, h] of hits.entries()) {
		if (killedAt !== undefined) break;
		const zone = hitZone(enemy, h.zone);
		if (!zone) {
			steps.push({ health });
			continue;
		}
		const hit = attackHit(h.attack, {
			enemy,
			zone: h.zone,
			difficulty,
			crit: h.crit,
			build: h.build,
			target: { ...h.target, healthPercent: health / maxHealth },
			distance: h.distance,
			brittleness: h.brittleness
		})!;
		const damage = healthDamage(hit.result.damage, enemy, maxHealth);
		health = Math.max(health - damage, 0);
		// Hyper-Critical: alive with less health than the hit did.
		const instakill = health > EPSILON && health < damage && critInstakills(h.attack, enemy, h.crit, h.build);
		if (health <= EPSILON || instakill) {
			health = 0;
			killedAt = i + 1;
		}
		steps.push({ damage, health, result: hit.result, instakill: instakill || undefined });
	}
	return { maxHealth, steps, killedAt, total: maxHealth - health };
}
