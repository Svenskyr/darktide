// Power level: how an attack's power (500 for every player weapon) becomes
// attack power for damage, and cleave power for hit mass. Ports of
// utilities/attack/power_level.lua and the power parts of
// utilities/attack/damage_profile.lua.

import { lerpValueFromPath, type DamageProfile, type LerpValues, type ResolvedProfile, type ResolvedTarget, type PowerType } from '../weapon-attacks.js';
import { HEAVY, PL } from './settings.js';
import type { StatBuffs } from './stats.js';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export type ChargeLevelScaler = { start_modifier: number } & Record<string, number | { t: number; modifier: number }>;

/** PowerLevel.power_level_percentage. */
export const powerLevelPercentage = (powerLevel: number) =>
	(powerLevel - PL.min_power_level) / (PL.max_power_level - PL.min_power_level);

/** _scale_power_level_with_charge_curve (power_level.lua). Segment progress is t / segment.t, not relative to the previous segment, as in the game. */
function chargeCurveModifier(chargeLevel: number, scaler: ChargeLevelScaler): number {
	const segments = Object.keys(scaler)
		.filter((k) => /^\d+$/.test(k))
		.sort((a, b) => Number(a) - Number(b))
		.map((k) => scaler[k] as { t: number; modifier: number });
	let p1 = scaler.start_modifier;
	let p2 = 1;
	let progress = 0;
	for (const segment of segments) {
		if (chargeLevel <= segment.t) {
			p2 = segment.modifier;
			progress = segment.t === 0 ? 1 : chargeLevel / segment.t;
			break;
		}
		p1 = p2 = segment.modifier;
	}
	return lerp(p1, p2, progress);
}

/** PowerLevel.scale_by_charge_level: no charge level leaves power as is; a scaler curve if the profile has one, else power * charge. */
export function scaleByChargeLevel(powerLevel: number, chargeLevel: number | undefined, scaler?: unknown): number {
	if (chargeLevel === undefined) return powerLevel;
	if (scaler) return powerLevel * chargeCurveModifier(chargeLevel, scaler as ChargeLevelScaler);
	return chargeLevel * powerLevel;
}

/** What the target is doing, for power level buffs against aggroed elites and monsters. */
export interface PowerLevelTarget {
	isMinion: boolean;
	elite: boolean;
	boss: boolean;
	/** Aggroed and targeting the attacker. */
	aggroedOnAttacker: boolean;
}

/** PowerLevel.power_level_buff_modifier: the power level stat buffs, summed. */
export function powerLevelBuffModifier(
	stats: StatBuffs | undefined,
	attackType: string | undefined,
	weakspot: boolean,
	profile: Pick<DamageProfile, 'melee_attack_strength'>,
	target?: PowerLevelTarget
): number {
	if (!stats) return 1;
	const s = (cond: unknown, key: string) => (cond ? (stats[key] ?? 1) : 1);
	const melee = attackType === 'melee';
	let vsElites = 1;
	let vsMonsters = 1;
	if (target?.isMinion && target.aggroedOnAttacker) {
		if (target.elite) vsElites = stats.power_level_modifier_vs_aggroed_elites ?? 1;
		else if (target.boss) vsMonsters = stats.power_level_modifier_vs_aggroed_monsters ?? 1;
	}
	return (
		s(true, 'power_level_modifier') +
		s(melee, 'melee_power_level_modifier') +
		s(attackType === 'ranged', 'ranged_power_level_modifier') +
		s(weakspot, 'weakspot_power_level_modifier') +
		s(weakspot && melee, 'melee_weakspot_power_modifier') +
		vsElites +
		vsMonsters +
		s(melee && profile.melee_attack_strength === HEAVY, 'melee_heavy_power_level_modifier') -
		7
	);
}

/** PowerLevel.scale_power_level_to_power_type_curve: the power curve (flat with the current settings), then power level buffs. */
export function scalePowerLevelToPowerTypeCurve(powerLevel: number, powerType: PowerType | 'cleave', buffModifier: number): number {
	let scaled = powerLevel;
	const cap = PL.min_power_level_cap;
	if (powerLevel >= cap) {
		const { starting_bonus, starting_bonus_range, native_diff_ratio } = PL.power_level_curve_constants;
		const ratio = (PL.power_level_diff_ratio[powerType] - 1) / (native_diff_ratio - 1);
		const section =
			powerLevel >= cap + starting_bonus_range
				? (powerLevel - cap) * ratio
				: (powerLevel + starting_bonus * (1 - (powerLevel - cap) / starting_bonus_range) - cap) * ratio;
		scaled = cap + section;
	}
	return scaled * buffModifier;
}

/**
 * _distribute_power_level_to_power_type (damage_profile.lua): power times the
 * profile's power distribution. With a dropoff scalar (ranged hits on a
 * profile with ranges, explosions with falloff) and a ranged distribution, it
 * blends near and far by sqrt(dropoff). Without one, a multiplier between 0
 * and 2 is a fraction: x250 for attack, x50 for impact.
 */
export function distributePowerLevel(
	powerType: PowerType,
	powerLevel: number,
	profile: ResolvedProfile,
	target: ResolvedTarget,
	dropoff: number | undefined
): number {
	const ranged = (target.power_distribution_ranged ?? profile.power_distribution_ranged) as ResolvedTarget['power_distribution_ranged'];
	let multiplier: number;
	if (dropoff !== undefined && ranged) {
		const table = ranged[powerType];
		multiplier = lerp(table?.near ?? 0, table?.far ?? 0, Math.sqrt(dropoff));
	} else {
		const distribution =
			target.power_distribution ?? profile.power_distribution ?? (PL.default_power_distribution as Record<PowerType, number>);
		multiplier = distribution[powerType] ?? 0;
	}
	if (dropoff === undefined && multiplier > 0 && multiplier < 2) multiplier *= powerType === 'attack' ? 250 : 50;
	return powerLevel * multiplier;
}

/** _boost_curve_multiplier (damage_calculation.lua): the curve's value at percent, by linear interpolation between its points. */
export function boostCurveValue(curve: readonly number[], percent: number): number {
	const n = curve.length;
	const t = (n - 1) * percent;
	const index = Math.floor(t);
	const p0 = curve[index];
	const p1 = curve[Math.min(index + 1, n - 1)];
	const local = t - Math.floor(t);
	return p0 * (1 - local) + p1 * local;
}

export interface MaxHitMassOptions {
	powerLevel?: number;
	chargeLevel?: number;
	isCrit?: boolean;
	attackType?: string;
	stats?: StatBuffs;
	/** Buff keywords: critical_hit_infinite_cleave, critical_melee_hit_infinite_cleave, ranged_attack_infinite_cleave. */
	keywords?: ReadonlySet<string>;
}

/**
 * DamageProfile.max_hit_mass: how much hit mass an attack can cut through,
 * for attack and impact. A melee sweep stops at the larger of the two
 * (ActionSweep._calculate_max_hit_mass); a hit-scan shot at both.
 */
export function maxHitMass(
	profile: DamageProfile,
	lerps: LerpValues = {},
	{ powerLevel = PL.default_power_level, chargeLevel = 1, isCrit = false, attackType, stats, keywords = new Set() }: MaxHitMassOptions = {}
): { attack: number; impact: number } {
	const scaled = scaleByChargeLevel(powerLevel, chargeLevel, profile.charge_level_scaler);
	const cleavePower = scalePowerLevelToPowerTypeCurve(
		scaled,
		'cleave',
		powerLevelBuffModifier(stats, attackType, false, profile)
	);
	const { min, max } = PL.cleave_output;
	const distribution = (profile.cleave_distribution ?? PL.default_cleave_distribution) as Partial<Record<PowerType, number | [number, number]>>;
	const mass = (powerType: PowerType) => {
		let d = distribution[powerType] ?? 0;
		// The game reads the attack lerp value for both (_max_hit_mass).
		if (Array.isArray(d)) d = lerp(d[0], d[1], lerpValueFromPath(lerps, 'cleave_distribution', 'attack'));
		return min + (max - min) * powerLevelPercentage(cleavePower * d);
	};
	const s = (cond: unknown, key: string) => (cond && stats ? (stats[key] ?? 1) : 1);
	const melee = attackType === 'melee';
	const ranged = attackType === 'ranged';
	const smite = profile.psyker_smite;
	let attack =
		mass('attack') *
		(s(true, 'max_hit_mass_attack_modifier') +
			s(smite, 'psyker_smite_max_hit_mass_attack_modifier') +
			s(melee, 'max_melee_hit_mass_attack_modifier') +
			s(ranged, 'ranged_max_hit_mass_attack_modifier') -
			3);
	const impact = mass('impact') * (s(true, 'max_hit_mass_impact_modifier') + s(smite, 'psyker_smite_max_hit_mass_impact_modifier') - 1);
	const critCleave = keywords.has('critical_hit_infinite_cleave') || (melee && keywords.has('critical_melee_hit_infinite_cleave'));
	if (isCrit && critCleave) attack = Infinity;
	if (ranged && keywords.has('ranged_attack_infinite_cleave')) attack = Infinity;
	return { attack, impact };
}
