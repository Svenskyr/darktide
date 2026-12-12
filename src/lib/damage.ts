// Damage and breakpoint maths: the game's damage calculation ported from
// scripts/utilities/attack/ (damage_calculation.lua, damage_profile.lua,
// power_level.lua, attack.lua, hit_mass.lua). See src/lib/damage/ for the
// parts:
//
//   damage/calculate.ts    calculateDamage: one hit on one target, step by step
//   damage/power-level.ts  power level, charge, distribution, max hit mass
//   damage/stats.ts        folding buffs into the stat table the maths reads
//   damage/settings.ts     game constants not in the extracted data
//
// Typical use:
//
//   const weapon = weaponAttacks(mark)!;
//   const lerps = lerpValues(mark, stats);
//   const name = attackProfile(weapon, attack)!;
//   const { damage } = calculateDamage({
//     profile: damageProfile(name)!,
//     lerps: profileLerpValues(lerps[attack.action], name),
//     attackType: weapon.ranged ? 'ranged' : 'melee',
//     damageType: weapon.actions[attack.action].damageType,
//     enemy: ENEMIES.renegade_executor, hitZone: 'head',
//     stats: aggregateStatBuffs([...]),
//   });
//   hitsToKill(damage, ENEMIES.renegade_executor, 'damnation');

import { enemyHealth, enemyHitMass, maxHitDamage, type DifficultyName, type Enemy } from './enemies.js';
import type { StatBuffs } from './damage/stats.js';

export * from './damage/calculate.js';
export * from './damage/power-level.js';
export * from './damage/stats.js';
export {
	BRITTLENESS_MAX_STACKS,
	BRITTLENESS_PER_STACK,
	CLOSE_RANGE,
	FAR_RANGE,
	STAGGER_IMPACT,
	WARP_DAMAGE_TYPES
} from './damage/settings.js';

/**
 * Damage a hit takes off health: the breed's clamp_health_percent_damage
 * (Damage.deal_damage) caps it at a share of max health.
 */
export const healthDamage = (damage: number, enemy: Enemy | undefined, maxHealth: number) =>
	enemy ? Math.min(damage, maxHitDamage(enemy, maxHealth)) : damage;

/**
 * Hits of `damage` to kill an enemy from full health, on a difficulty (or at
 * a max health). The game kills when health - damage <= 0
 * (DamageTakenCalculation._calculate_health_damage_minion); there's no
 * rounding. Infinity if the hit does no damage.
 *
 * With `instakill`, a hit that leaves the enemy alive with less health than
 * its own damage kills it (Hyper-Critical's proc_func: current health after
 * the hit < damage dealt, so the hit took more than half what was left).
 */
export function hitsToKill(
	damage: number | readonly number[],
	enemy: Enemy | undefined,
	difficulty: DifficultyName | number | { maxHealth: number },
	{ instakill = false } = {}
): number {
	const maxHealth = typeof difficulty === 'object' ? difficulty.maxHealth : enemyHealth(enemy!, difficulty);
	const hits = typeof damage === 'number' ? [damage] : damage;
	if (!hits.length || hits.every((d) => healthDamage(d, enemy, maxHealth) <= 0)) return Infinity;
	// A sequence of hits repeats its last entry (such as a light attack chain's
	// later attacks); a single number is every hit.
	let health = maxHealth;
	let n = 0;
	// Tiny tolerance so float noise in summed damage doesn't cost a hit.
	const EPSILON = 1e-9 * maxHealth;
	while (health > EPSILON) {
		const d = healthDamage(hits[Math.min(n, hits.length - 1)], enemy, maxHealth);
		if (n >= hits.length - 1 && d <= 0) return Infinity;
		health -= d;
		n++;
		if (instakill && health < d) return n;
		if (n > 1e6) return Infinity;
	}
	return n;
}

/** Whether a hit of `damage` kills the enemy from full health in one. */
export const isOneShot = (damage: number, enemy: Enemy, difficulty: DifficultyName | number) => hitsToKill(damage, enemy, difficulty) === 1;

export interface CleaveTarget {
	/** The enemy's hit mass (enemyHitMass), or a number. */
	enemy?: Enemy;
	hitMass?: number;
	/** The hit zone struck is Carapace and nothing lets the attack through (Armor.aborts_attack): the attack stops on it. */
	abortsAttack?: boolean;
	weakspot?: boolean;
}

export interface CleaveOptions {
	difficulty?: DifficultyName | number;
	attackType?: 'melee' | 'ranged' | (string & {});
	isCrit?: boolean;
	/** Attacker stat buffs: consumed_hit_mass_modifier and friends (HitMass.target_hit_mass). */
	stats?: StatBuffs;
}

/**
 * How many of a line of enemies an attack hits, given its max hit mass (the
 * larger of maxHitMass's attack and impact for melee). Each enemy hit adds its
 * hit mass; the enemy that takes the total to the max is still hit, then the
 * attack stops (ActionSweep._process_hit, HitScan.process_hits). Target i of
 * the result uses targets[i] of the profile.
 */
export function cleaveTargets(maxMass: number, targets: readonly CleaveTarget[], options: CleaveOptions = {}): number {
	const { difficulty = 'damnation', attackType = 'melee', isCrit = false, stats = {} } = options;
	let used = 0;
	let hit = 0;
	for (const target of targets) {
		let mass = target.hitMass ?? (target.enemy ? enemyHitMass(target.enemy, difficulty) : 0);
		mass *= stats.consumed_hit_mass_modifier ?? 1;
		if (target.weakspot) mass *= stats.consumed_hit_mass_modifier_on_weakspot_hit ?? 1;
		if (attackType === 'ranged') {
			mass *= stats.consumed_hit_mass_modifier_on_ranged_hit ?? 1;
			if (isCrit) mass *= stats.consumed_hit_mass_modifier_on_ranged_critical_hit ?? 1;
		}
		used += mass;
		hit++;
		if (maxMass <= used || target.abortsAttack) break;
	}
	return hit;
}
