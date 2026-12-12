// Checks the damage maths: hand-worked cases from damage_calculation.lua,
// then the port against the game's own DamageCalculation.calculate over a
// spread of weapons and enemies (damage.fixture.json, from
// scripts/damage-fixture.lua run with LuaJIT).

import { describe, expect, test } from 'bun:test';
import fixture from './damage.fixture.json';
import {
	aggregateStatBuffs,
	boostCurveValue,
	calculateDamage,
	cleaveTargets,
	explosionDropoffScalar,
	hitsToKill,
	maxHitMass,
	scaleByChargeLevel,
	type DamageInput,
	type StatBuffs
} from './damage.js';
import { ENEMIES, enemyHealth } from './enemies.js';
import { damageProfile, lerpValues, profileLerpValues, weaponAttacks, type DamageProfile } from './weapon-attacks.js';

const groaner = ENEMIES.chaos_newly_infected; // unarmoured, horde
const mauler = ENEMIES.renegade_executor; // armoured, Carapace head (headshot), elite

/** A melee profile with no stat ranges: 75 attack power (0.3 x 250) gives 75 base damage at power level 500. */
const simple = (extra: Partial<DamageProfile> = {}): DamageProfile => ({
	name: 'test',
	power_distribution: { attack: 0.3, impact: 0.1 },
	armor_damage_modifier: { attack: { unarmored: 1, armored: 0.5, super_armor: 0.2 } },
	targets: { default_target: {} },
	...extra
});

const hit = (input: Partial<DamageInput>) => calculateDamage({ profile: simple(), attackType: 'melee', ...input });

describe('hand-worked from damage_calculation.lua', () => {
	test('unarmoured body hit: 500 power x 0.3 x 250 over 10000 x 20 = 75', () => {
		const r = hit({ enemy: groaner, hitZone: 'torso' });
		expect(r.armorType).toBe('unarmored');
		expect(r.isWeakspot).toBe(false);
		expect(r.parts.baseDamage).toBeCloseTo(75, 10);
		expect(r.damage).toBeCloseTo(75, 10);
		expect(r.efficiency).toBe('full');
	});

	test('additive damage buffs sum before multiplying', () => {
		// damage +10%, melee +15%, vs horde +20%: 1 + 0.1 + 0.15 + 0.2 = 1.45.
		const stats = aggregateStatBuffs([{ damage: 0.1 }, { melee_damage: 0.15 }, { damage_vs_horde: 0.2 }]);
		const r = hit({ enemy: groaner, stats });
		expect(r.parts.damageBuff).toBeCloseTo(1.45, 10);
		expect(r.damage).toBeCloseTo(75 * 1.45, 10);
	});

	test('Carapace weakspot: armour 0.2, then finesse boost 0.5 on the curve x0.5', () => {
		// 75 x 0.2 = 15. Finesse: default boost 0.5 (headshot keeps it), curve
		// [0, .3, .6, .8, 1] at 0.5 = 0.6, x default multiplier 0.5 = 0.3.
		// max(rending 0, 15, min 75 x 0.2 = 15) x 0.3 = 4.5. Total 19.5.
		const r = hit({ enemy: mauler, hitZone: 'head' });
		expect(r.armorType).toBe('super_armor');
		expect(r.isWeakspot).toBe(true);
		expect(r.parts.armorDamageModifier).toBeCloseTo(0.2, 10);
		expect(r.parts.finesseDamage).toBeCloseTo(4.5, 10);
		expect(r.damage).toBeCloseTo(19.5, 10);
		expect(r.efficiency).toBe('reduced');
	});

	test('crit: crit_mod 0, boost 0.5, then crit damage buffs on the finesse part', () => {
		// 75 + 75 x 0.3 = 97.5.
		expect(hit({ enemy: groaner, isCrit: true }).damage).toBeCloseTo(97.5, 10);
		// +50% crit damage: finesse buffs 1.5, so 75 + 22.5 x 1.5 = 108.75.
		const stats = aggregateStatBuffs([{ critical_strike_damage: 0.5 }]);
		expect(hit({ enemy: groaner, isCrit: true, stats }).damage).toBeCloseTo(108.75, 10);
		// Crit headshot: boost 0.5 + 0.5 = 1, the curve's top: x 1 x 0.5.
		expect(hit({ enemy: groaner, hitZone: 'head', isCrit: true }).damage).toBeCloseTo(75 * 1.5, 10);
	});

	test('a crit on armour adds the profile crit_mod, at least 0.25', () => {
		const r = hit({ enemy: mauler, hitZone: 'head', isCrit: true });
		// adm max(0.2 + 0, 0.25) = 0.25: 18.75; boost 1 -> curve 1 x 0.5: max(18.75, 15) x 0.5.
		expect(r.parts.armorDamageModifier).toBeCloseTo(0.25, 10);
		expect(r.damage).toBeCloseTo(18.75 * 1.5, 10);
	});

	test('rending lifts the armour modifier, and past full counts a quarter', () => {
		const stats = aggregateStatBuffs([{ rending_multiplier: 0.3 }]);
		const r = hit({ enemy: mauler, hitZone: 'torso', stats });
		// 0.5 + 0.3 = 0.8.
		expect(r.parts.rendingDamage).toBeCloseTo(22.5, 10);
		expect(r.damage).toBeCloseTo(60, 10);
		// With 16 stacks of Brittleness (+0.4): 0.7 > 0.5 lost, so 1 + 0.2 x 0.25 = 1.05.
		const brittle = hit({ enemy: mauler, hitZone: 'torso', stats, brittleness: 0.4 });
		expect(brittle.damage).toBeCloseTo(75 * 1.05, 10);
		// Rending does nothing to unarmoured.
		expect(hit({ enemy: groaner, stats }).damage).toBeCloseTo(75, 10);
	});

	test('ranged near and far: power and armour blend by range', () => {
		const profile = simple({
			power_distribution: undefined,
			power_distribution_ranged: { attack: { near: 100, far: 50 }, impact: { near: 5, far: 5 } },
			armor_damage_modifier_ranged: {
				near: { attack: { armored: 1 }, impact: { armored: 1 } },
				far: { attack: { armored: 0.5 }, impact: { armored: 0.5 } }
			},
			ranges: { min: 10, max: 30 }
		});
		const at = (distance: number) => calculateDamage({ profile, attackType: 'ranged', enemy: mauler, hitZone: 'torso', distance });
		// Close: dropoff 0, 100 x 500 / 10000 x 20 = 100, armour 1. No x250: there's a dropoff scalar.
		expect(at(5).parts.dropoffScalar).toBe(0);
		expect(at(5).damage).toBeCloseTo(100, 10);
		// Far: 50 x armour 0.5.
		expect(at(30).damage).toBeCloseTo(25, 10);
		// Mid (20 m): dropoff 0.5; power by sqrt(0.5), armour linearly.
		const mid = 100 + (50 - 100) * Math.SQRT1_2;
		expect(at(20).damage).toBeCloseTo(mid * 0.75, 10);
		// damage_near +20%: lerp(1.2, 1, sqrt((20 - 12.5) / 17.5)).
		const stats = aggregateStatBuffs([{ damage_near: 0.2 }]);
		const near = calculateDamage({ profile, attackType: 'ranged', enemy: mauler, hitZone: 'torso', distance: 20, stats });
		const buff = 1.2 - 0.2 * Math.sqrt(7.5 / 17.5);
		expect(near.damage).toBeCloseTo(mid * buff * 0.75, 10);
		// Ranged hits to a Mauler's lower arm do half.
		expect(calculateDamage({ profile, attackType: 'ranged', enemy: mauler, hitZone: 'lower_left_arm', distance: 5 }).damage).toBeCloseTo(50, 10);
	});

	test('cleave: later targets use their own settings, and first-target buffs only hit the first', () => {
		const profile = simple({
			power_distribution: undefined,
			targets: {
				'1': { power_distribution: { attack: 0.3 } },
				'2': { power_distribution: { attack: 0.15 } },
				default_target: { power_distribution: { attack: 0.1 } }
			}
		});
		const stats = aggregateStatBuffs([{ first_target_melee_damage_modifier: 0.2 }]);
		const at = (targetIndex: number) => calculateDamage({ profile, attackType: 'melee', enemy: groaner, targetIndex, stats }).damage;
		expect(at(1)).toBeCloseTo(75 * 1.2, 10);
		expect(at(2)).toBeCloseTo(37.5, 10);
		expect(at(3)).toBeCloseTo(25, 10);
	});

	test('stat lerp values place [min, max] values', () => {
		const profile = simple({ power_distribution: { attack: [0.2, 0.4], impact: 0.1 } });
		// No lerp value: 0.5, so 0.3.
		expect(calculateDamage({ profile, attackType: 'melee', enemy: groaner }).damage).toBeCloseTo(75, 10);
		const lerps = { power_distribution: { attack: 0.75 } };
		expect(calculateDamage({ profile, lerps, attackType: 'melee', enemy: groaner }).damage).toBeCloseTo(87.5, 10);
	});

	test('charge level scales power, through the profile curve if it has one', () => {
		expect(hit({ enemy: groaner, chargeLevel: 0.5 }).damage).toBeCloseTo(37.5, 10);
		const curve = { start_modifier: 0.5, 1: { t: 1, modifier: 1.5 } };
		expect(scaleByChargeLevel(500, 0.5, curve)).toBeCloseTo(500, 10);
		expect(scaleByChargeLevel(500, 1, curve)).toBeCloseTo(750, 10);
		expect(scaleByChargeLevel(500, undefined, curve)).toBe(500);
	});

	test('power level buffs scale the attack power', () => {
		const stats = aggregateStatBuffs([{ power_level_modifier: 0.1 }, { melee_power_level_modifier: 0.1 }]);
		expect(hit({ enemy: groaner, stats }).damage).toBeCloseTo(75 * 1.2, 10);
	});

	test('backstab and target damage taken', () => {
		const stats = aggregateStatBuffs([{ backstab_damage: 0.5 }]);
		expect(hit({ enemy: groaner, stats, isBackstab: true }).damage).toBeCloseTo(112.5, 10);
		const targetStats = aggregateStatBuffs([{ damage_taken_multiplier: 1.25 }]);
		expect(hit({ enemy: groaner, targetStats }).damage).toBeCloseTo(93.75, 10);
	});

	test('boost curve', () => {
		const curve = [0, 0.3, 0.6, 0.8, 1];
		expect(boostCurveValue(curve, 0)).toBe(0);
		expect(boostCurveValue(curve, 0.5)).toBeCloseTo(0.6, 10);
		expect(boostCurveValue(curve, 0.625)).toBeCloseTo(0.7, 10);
		expect(boostCurveValue(curve, 1)).toBe(1);
	});
});

describe('stat buffs', () => {
	test('additive stats sum from 1, multiplicative multiply, values sum from 0', () => {
		const s = aggregateStatBuffs([
			{ stats: { damage: 0.1, damage_taken_multiplier: 0.8 }, stacks: 2 },
			{ damage: 0.05, melee_damage_bonus: 3 }
		]);
		expect(s.damage).toBeCloseTo(1.25, 10);
		expect(s.damage_taken_multiplier).toBeCloseTo(0.64, 10);
		expect(s.melee_damage_bonus).toBe(3);
	});
});

describe('hits to kill and cleave', () => {
	test('hits to kill from full health', () => {
		const health = enemyHealth(mauler, 'damnation');
		expect(hitsToKill(health, mauler, 'damnation')).toBe(1);
		expect(hitsToKill(health / 4, mauler, 'damnation')).toBe(4);
		expect(hitsToKill(health / 4 - 0.01, mauler, 'damnation')).toBe(5);
		expect(hitsToKill(0, mauler, 'damnation')).toBe(Infinity);
		// A sequence repeats its last hit.
		expect(hitsToKill([health / 2, health / 4], mauler, 'damnation')).toBe(3);
	});

	test('instakill: a hit leaving less health than its damage kills', () => {
		const health = enemyHealth(mauler, 'damnation');
		const instakill = { instakill: true };
		// Over half: one hit. Exactly half leaves health equal to the damage: no.
		expect(hitsToKill(health * 0.51, mauler, 'damnation', instakill)).toBe(1);
		expect(hitsToKill(health / 2, mauler, 'damnation', instakill)).toBe(2);
		// A quarter: after 3 hits a quarter is left, equal to the hit, so still 4.
		expect(hitsToKill(health / 4, mauler, 'damnation', instakill)).toBe(4);
		// 30%: 4 hits plain; after 3, 10% is left, less than 30%: 3.
		expect(hitsToKill(health * 0.3, mauler, 'damnation')).toBe(4);
		expect(hitsToKill(health * 0.3, mauler, 'damnation', instakill)).toBe(3);
	});

	test('a breed’s max hit clamps damage per hit', () => {
		const captain = ENEMIES.renegade_twin_captain;
		expect(captain.maxHitPercent).toBe(0.2);
		expect(hitsToKill(1e9, captain, { maxHealth: 1000 })).toBe(5);
	});

	test('max hit mass and cleave', () => {
		// cleave power 500 x 10 = 5000: 0.5 of the way to 20.
		const mass = maxHitMass(simple({ cleave_distribution: { attack: 10, impact: 5 } }), {}, { attackType: 'melee' });
		expect(mass.attack).toBeCloseTo(10, 10);
		expect(mass.impact).toBeCloseTo(5, 10);
		// Hit masses 4, 4, 4: the third takes the total to 12 >= 10 and is still hit.
		expect(cleaveTargets(10, [{ hitMass: 4 }, { hitMass: 4 }, { hitMass: 4 }, { hitMass: 4 }])).toBe(3);
		expect(cleaveTargets(10, [{ hitMass: 2, abortsAttack: true }, { hitMass: 2 }])).toBe(1);
	});

	test('explosion dropoff', () => {
		expect(explosionDropoffScalar(1, 2, 6, true)).toBeNull();
		expect(explosionDropoffScalar(4, 2, 6, true)).toBeCloseTo(0.25, 10);
		expect(explosionDropoffScalar(4, 2, 6, false)).toBeNull();
	});
});

describe('against the game’s DamageCalculation.calculate', () => {
	type Row = [number, string, string, boolean, number, number, string, string, boolean, number, string, number, number, number, number, number, number, number];
	const f = fixture as unknown as {
		stat_value: number;
		stat_sets: Record<string, {
			attacker: StatBuffs;
			target: StatBuffs;
			staggered?: boolean;
			stagger_impact?: number;
			stagger_count?: number;
			suppressed?: boolean;
			backstab?: boolean;
		}>;
		attacks: { mark: string; action: string; profile: string; damage_type: string; attack_type: string; charge_level: number }[];
		rows: Row[];
	};

	const lerpCache = new Map<number, ReturnType<typeof profileLerpValues>>();
	const lerpsFor = (i: number) => {
		if (!lerpCache.has(i)) {
			const a = f.attacks[i - 1];
			const stats = Object.keys(weaponAttacks(a.mark)!.stats).map((id) => ({ id, value: f.stat_value }));
			lerpCache.set(i, profileLerpValues(lerpValues(a.mark, stats)[a.action], a.profile));
		}
		return lerpCache.get(i)!;
	};

	test('fixture covers every attack, and the profiles exist', () => {
		expect(f.rows.length).toBeGreaterThan(500);
		for (const a of f.attacks) expect(damageProfile(a.profile), a.profile).toBeTruthy();
	});

	test('every case matches', () => {
		const failures: string[] = [];
		const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
		for (const row of f.rows) {
			const [attack, enemy, zone, crit, targetIndex, distance, setName, armorType, weakspot, damage, efficiency, base, buff, rending, finesse, backstab, adm, hzm] = row;
			const a = f.attacks[attack - 1];
			const set = f.stat_sets[setName];
			const r = calculateDamage({
				profile: damageProfile(a.profile)!,
				lerps: lerpsFor(attack),
				targetIndex,
				enemy: ENEMIES[enemy],
				hitZone: zone,
				attackType: a.attack_type,
				damageType: a.damage_type,
				chargeLevel: a.charge_level,
				distance,
				isCrit: crit,
				isBackstab: set.backstab,
				stats: set.attacker,
				targetStats: set.target,
				target: {
					staggered: set.staggered,
					staggerImpact: set.stagger_impact,
					staggerCount: set.stagger_count,
					suppressed: set.suppressed
				}
			});
			const got = [r.armorType, r.isWeakspot, r.damage, r.efficiency, r.parts.baseDamage, r.parts.buffDamage, r.parts.rendingDamage, r.parts.finesseDamage, r.parts.backstabDamage, r.parts.armorDamageModifier, r.parts.hitZoneMultiplier];
			const want = [armorType, weakspot, damage, efficiency, base, buff, rending, finesse, backstab, adm, hzm];
			const ok = got.every((g, i) => (typeof g === 'number' ? close(g, want[i] as number) : g === want[i]));
			if (!ok) failures.push(`${a.mark} ${a.action} vs ${enemy} ${zone} crit=${crit} t=${targetIndex} d=${distance} ${setName}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
		}
		expect(failures.slice(0, 5)).toEqual([]);
	});
});
