// The damage one hit does: a port of DamageCalculation.calculate
// (scripts/utilities/attack/damage_calculation.lua) and the parts of
// Attack.execute (utilities/attack/attack.lua) that feed it, in the game's
// order of operations. Each step names the Lua function it comes from.
//
// Inputs the game reads from live units (the target's buffs, stagger state,
// aggro, health) are plain options here; see DamageInput.

import {
	ARMOR_TYPE_TO_STAT_BUFF,
	CLOSE_RANGE,
	FAR_RANGE,
	FINESSE_BOOST_MODIFIERS,
	HEALTHY_MIN_PERCENTAGE,
	HEAVY,
	OVERDAMAGE_RENDING_MULTIPLIER,
	PL,
	RENDING_ARMOR_TYPE_MULTIPLIER,
	STAGGER_IMPACT,
	WARP_DAMAGE_TYPES
} from './settings.js';
import {
	boostCurveValue,
	distributePowerLevel,
	powerLevelBuffModifier,
	powerLevelPercentage,
	scaleByChargeLevel,
	scalePowerLevelToPowerTypeCurve,
	type PowerLevelTarget
} from './power-level.js';
import type { StatBuffs } from './stats.js';
import {
	armorDamageModifier,
	dropoffScalar as profileDropoffScalar,
	lerpValueFromPath,
	resolveProfile,
	targetLerpValues,
	targetSettings,
	type DamageArmorType,
	type DamageProfile,
	type LerpValues,
	type ResolvedProfile,
	type ResolvedTarget
} from '../weapon-attacks.js';
import { zoneArmor, zoneDamageMultiplier, type Enemy } from '../enemies.js';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** settings/damage/attack_settings.lua: attack_types. */
export type AttackType = 'melee' | 'ranged' | 'explosion' | 'push' | 'shout' | 'buff' | (string & {});

/** settings/damage/attack_settings.lua: damage_efficiencies. */
export type DamageEfficiency = 'full' | 'reduced' | 'negated' | 'push';

/** The target's live state, which the game reads from its blackboard and buffs. Defaults: a fresh, aggroed enemy at full health attacking you. */
export interface TargetState {
	/** Currently staggered (num_triggered_staggers > 0, or a count_as_staggered buff). */
	staggered?: boolean;
	/** The current stagger's strength: light 1, medium 2, heavy 3, explosion 4 (stagger_impact_comparison). Only read when staggered. */
	staggerImpact?: number | keyof typeof STAGGER_IMPACT;
	/** Staggers so far (stagger_component.count), for stagger_count_damage; capped at 7. */
	staggerCount?: number;
	suppressed?: boolean;
	burning?: boolean;
	bleeding?: boolean;
	electrocuted?: boolean;
	/** Has a toxin (Chem) status, for melee_weakspot_damage_vs_toxin_status. */
	toxin?: boolean;
	/** Health left, from 0 to 1 (damage_vs_healthy reads above 0.75). Default 1. */
	healthPercent?: number;
	/** Aggro state is "aggroed" (else damage_vs_unaggroed). Default true. */
	aggroed?: boolean;
	/** Its target is the attacker (else damage_vs_nonthreat applies). Default true. */
	targetingAttacker?: boolean;
	/** Marked by a grudge hex (damage_vs_grudge_hex_source_multiplier). */
	hexSource?: boolean;
}

export interface DamageInput {
	/** The damage profile, unresolved: [min, max] values are placed by `lerps`. */
	profile: DamageProfile;
	/** The profile's lerp positions from the weapon's stats (profileLerpValues). Empty puts everything at 0.5. */
	lerps?: LerpValues;
	/** Which enemy along the cleave this is, from 1. */
	targetIndex?: number;
	/** The enemy hit. Without one the hit is on an unarmoured, tagless target with no hit zones. */
	enemy?: Enemy;
	/** Default `torso`. */
	hitZone?: string;
	/** Overrides the armour the hit zone gives (Armor.armor_type). */
	armorType?: DamageArmorType;
	/** Hit the enemy's void shield (captains): armour becomes void_shield. */
	shieldUp?: boolean;
	attackType?: AttackType;
	/** The action's damage type (WeaponAction.damageType); default the profile's damage_type. */
	damageType?: string;
	/** Default 500 (PowerLevelSettings.default_power_level), as every player weapon uses. */
	powerLevel?: number;
	/** From 0 to 1; default 1, as melee sweeps and shots use unless charged. null for no charge level (the game's nil). */
	chargeLevel?: number | null;
	/** Metres from attacker to target: close/far damage buffs, close range rending and finesse, and ranged dropoff. */
	distance?: number;
	/**
	 * 0 at a ranged profile's close range to 1 at its far range. Default: from
	 * distance for ranged attacks on a profile with ranges
	 * (DamageProfile.dropoff_scalar), else none (melee). Give explosions theirs
	 * from explosionDropoffScalar.
	 */
	dropoffScalar?: number | null;
	isCrit?: boolean;
	/** Default: the hit zone is a weakspot of the enemy's, other than a shield (Weakspot.hit_weakspot). */
	isWeakspot?: boolean;
	isBackstab?: boolean;
	isFlanking?: boolean;
	/** An armour-penetrating buff: armoured hits count as unarmoured, Carapace as armoured, for the armour modifier only. */
	armorPenetrating?: boolean;
	/** A fully charged heavy melee attack (auto_completed_action), for melee_fully_charged_damage. */
	autoCompletedAction?: boolean;
	/** The attacker's folded stat buffs (see aggregateStatBuffs). */
	stats?: StatBuffs;
	/** The target's folded stat buffs: debuffs such as damage_taken_multiplier, rending_multiplier (Brittleness). */
	targetStats?: StatBuffs;
	/** Extra Brittleness on the target, added to its rending_multiplier: 0.025 a stack. */
	brittleness?: number;
	/** Extra rending for the attacker, added to its rending_multiplier. */
	rending?: number;
	target?: TargetState;
	/** The attacker's crit chance, 0 to 1, for critical_strike_chance_to_damage_convert. */
	critChance?: number;
	/** The attacker's player breed, for target buffs keyed on it (ogryn_damage_taken_multiplier, damage_taken_by_<breed>_multiplier). Default human. */
	attackerBreed?: 'human' | 'ogryn';
	/** The breed's explosion_power_multiplier, applied to frag grenade damage (Attack._execute). Not in enemies.json. */
	explosionPowerMultiplier?: number;
}

export interface DamageStep {
	/** What happened, such as "armor damage modifier". */
	step: string;
	/** The Lua function or file it comes from. */
	source: string;
	/** The step's own value: a multiplier, an amount added, or a power level. */
	value: number;
	/** Running damage after the step, where the step changes it. */
	damage?: number;
}

export interface DamageResult {
	/** Damage to health, as DamageCalculation.calculate returns it (before the breed's max-hit clamp; see hitsToKill). */
	damage: number;
	efficiency: DamageEfficiency;
	armorType: DamageArmorType;
	isWeakspot: boolean;
	/** The other values DamageCalculation.calculate returns. */
	parts: {
		baseDamage: number;
		buffDamage: number;
		rendingDamage: number;
		finesseDamage: number;
		backstabDamage: number;
		flankingDamage: number;
		armorDamageModifier: number;
		hitZoneMultiplier: number;
		/** The summed additive damage buffs (_calculate_damage_buff), before target damage-taken buffs. */
		damageBuff: number;
		/** The target's damage taken buffs (_base_damage). */
		damageTaken: number;
		rendingMultiplier: number;
		dropoffScalar: number | undefined;
		powerLevel: number;
	};
	steps: DamageStep[];
	/** Every non-default stat buff term that went into the result, by stat name. */
	terms: Record<string, number>;
}

/** The hit zone's weakspot type, if the enemy has one there (_weakspot_type, weakspot.lua). */
const weakspotType = (enemy: Enemy | undefined, zone: string) => enemy?.weakspots?.[zone];

/** Resolves [min, max] values under a node by lerp positions, like resolveProfile does for a whole profile. */
function resolveTarget(settings: Record<string, unknown>, lerps: LerpValues): ResolvedTarget {
	const resolved = resolveProfile({ name: '', targets: { t: settings } }, { targets: { t: lerps } });
	return resolved.targets.t;
}

const STAGE = 'utilities/attack/damage_calculation.lua';

/**
 * The damage one hit does to one target, as the game's
 * DamageCalculation.calculate works it out, with each step recorded.
 */
export function calculateDamage(input: DamageInput): DamageResult {
	const {
		profile,
		lerps = {},
		targetIndex = 1,
		enemy,
		hitZone = 'torso',
		shieldUp = false,
		attackType,
		isCrit = false,
		isBackstab = false,
		isFlanking = false,
		armorPenetrating = false,
		autoCompletedAction = false,
		critChance = 0,
		attackerBreed = 'human',
		target = {}
	} = input;
	const chargeLevel = input.chargeLevel === null ? undefined : (input.chargeLevel ?? 1);
	const damageType = input.damageType ?? profile.damage_type;
	const stats: Record<string, number> = { ...input.stats };
	const targetStats: Record<string, number> = { ...input.targetStats };
	if (input.rending) stats.rending_multiplier = (stats.rending_multiplier ?? 1) + input.rending;
	if (input.brittleness) targetStats.rending_multiplier = (targetStats.rending_multiplier ?? 1) + input.brittleness;

	const steps: DamageStep[] = [];
	const terms: Record<string, number> = {};
	const step = (s: string, source: string, value: number, damage?: number) => steps.push({ step: s, source, value, damage });

	const tags = new Set(enemy?.tags ?? []);
	const isMinion = !!enemy;
	const melee = attackType === 'melee';
	const strictRanged = attackType === 'ranged';
	const ranged = strictRanged || !!profile.count_as_ranged_attack;
	const heavyMelee = melee && profile.melee_attack_strength === HEAVY;
	const warp = !!damageType && WARP_DAMAGE_TYPES.has(damageType);
	const staggered = !!target.staggered;
	const staggerImpact =
		typeof target.staggerImpact === 'string' ? STAGGER_IMPACT[target.staggerImpact] : (target.staggerImpact ?? 0);

	// Attack._execute: settings and lerp values for this cleave target
	// (DamageProfile.target_settings, DamageProfile.lerp_values).
	const rawTarget = (targetSettings(profile, targetIndex) ?? {}) as Record<string, unknown>;
	const resolvedProfile: ResolvedProfile = resolveProfile({ ...profile, targets: {} }, lerps);
	const resolvedTarget = resolveTarget(rawTarget, targetLerpValues(lerps, targetIndex));

	// Attack._execute: armour (Armor.armor_type) and weakspot (Weakspot.hit_weakspot).
	const armorType: DamageArmorType =
		input.armorType ?? (enemy ? zoneArmor(enemy, hitZone, { attackType, shieldUp }) : 'unarmored');
	const wsType = weakspotType(enemy, hitZone);
	const isWeakspot = input.isWeakspot ?? (wsType !== undefined && wsType !== 'shield');
	const hitShield = wsType === 'shield';

	// Attack._execute: dropoff from range (RangedAction.execute_attack -> DamageProfile.dropoff_scalar).
	let dropoff: number | undefined;
	if (input.dropoffScalar !== undefined) dropoff = input.dropoffScalar ?? undefined;
	else if (strictRanged) dropoff = profileDropoffScalar(input.distance ?? 0, resolvedProfile);

	// Attack._execute: power_stat_buffs on the profile multiply power level.
	let powerLevel = input.powerLevel ?? PL.default_power_level;
	step('power level', 'Attack._execute', powerLevel);
	const powerStatBuffs = profile.power_stat_buffs as string[] | undefined;
	if (powerStatBuffs) {
		let m = 1;
		for (const name of Object.values(powerStatBuffs)) m += (stats[name] ?? 1) - 1;
		powerLevel *= m;
		step('power_stat_buffs', 'Attack._execute', m);
	}
	// Attack._execute: frag grenades scale by the breed's explosion_power_multiplier.
	if (damageType === 'grenade_frag' && input.explosionPowerMultiplier !== undefined) {
		powerLevel *= input.explosionPowerMultiplier;
		step('explosion_power_multiplier', 'Attack._execute', input.explosionPowerMultiplier);
	}

	// calculate: targets[n].power_level_multiplier, lerped from targets[1]'s lerp value whatever the target.
	const plm = rawTarget.power_level_multiplier as number | [number, number] | undefined;
	if (plm !== undefined) {
		const m = Array.isArray(plm) ? lerp(plm[0], plm[1], lerpValueFromPath(lerps, 'targets', 1, 'power_level_multiplier')) : plm;
		powerLevel *= m;
		step('target power_level_multiplier', 'DamageCalculation.calculate', m);
	}

	const plTarget: PowerLevelTarget = {
		isMinion,
		elite: tags.has('elite'),
		boss: !!enemy?.boss,
		aggroedOnAttacker: (target.aggroed ?? true) && (target.targetingAttacker ?? true)
	};

	// _power_level_scaled_damage: charge, power curve and buffs, distribution, then damage_output.
	const powerLevelScaledDamage = (armor: DamageArmorType) => {
		const out = PL.damage_output[armor] ?? { min: 0, max: 0 };
		const chargePower = scaleByChargeLevel(powerLevel, chargeLevel, profile.charge_level_scaler);
		const scaled = scalePowerLevelToPowerTypeCurve(
			chargePower,
			'attack',
			powerLevelBuffModifier(stats, attackType, isWeakspot, profile, plTarget)
		);
		const attackPower = distributePowerLevel('attack', scaled, resolvedProfile, resolvedTarget, dropoff);
		return { damage: out.min + (out.max - out.min) * powerLevelPercentage(attackPower), chargePower, scaled, attackPower };
	};

	// _base_damage -> _power_level_scaled_damage
	const base = powerLevelScaledDamage(armorType);
	if (chargeLevel !== undefined) step('charge level', 'PowerLevel.scale_by_charge_level', base.chargePower);
	step('scaled power level', 'PowerLevel.scale_power_level_to_power_type_curve', base.scaled);
	step('attack power', 'DamageProfile.power_distribution_from_power_level', base.attackPower);
	const baseDamage = base.damage;
	step('base damage', '_power_level_scaled_damage', baseDamage, baseDamage);

	// _base_damage -> _calculate_damage_buff: additive damage buffs.
	const s = (cond: unknown, key: string, from: Record<string, number> = stats) => {
		const v = cond ? (from[key] ?? 1) - 1 : 0;
		if (v !== 0) terms[from === stats ? key : `target.${key}`] = v;
		return v;
	};
	let damageBuff = 1;
	let damageMultiplier = 1;
	let damageBonus = 0;
	damageBuff += s(true, 'damage');
	// Crit chance converted to damage (players only).
	{
		let critDamage = stats.critical_strike_damage ?? 1;
		if (melee) critDamage += (stats.melee_critical_strike_damage ?? 1) - 1;
		else if (ranged) critDamage += (stats.ranged_critical_strike_damage ?? 1) - 1;
		const convert = (stats.critical_strike_chance_to_damage_convert ?? 0) * critChance * critDamage;
		if (convert) terms.critical_strike_chance_to_damage_convert = convert;
		damageBuff += convert;
	}
	// (Companion damage buffs apply to companions' attacks only.)
	if (enemy) damageBuff += s(true, `damage_vs_${enemy.id}`);
	{
		const distance = input.distance ?? 0;
		const close = stats.damage_near ?? 1;
		const far = stats.damage_far ?? 1;
		const rangedFar = ranged ? (stats.ranged_damage_far ?? 1) : 1;
		const scalar = clamp((distance - CLOSE_RANGE) / (FAR_RANGE - CLOSE_RANGE), 0, 1);
		const v = lerp(close, far + rangedFar - 1, Math.sqrt(scalar)) - 1;
		if (v) terms['damage_near/damage_far'] = v;
		damageBuff += v;
		if (distance < CLOSE_RANGE) {
			damageBuff += s(melee, 'close_range_melee_damage_modifier') + s(ranged, 'close_range_ranged_damage_modifier');
		}
	}
	damageBuff += s(melee, 'melee_damage');
	damageBonus += melee ? (stats.melee_damage_bonus ?? 0) : 0;
	const first = targetIndex === 1;
	damageBuff += s(first && melee, 'first_target_melee_damage_modifier');
	damageBuff += s(heavyMelee, 'melee_heavy_damage');
	damageBuff += s(first && heavyMelee, 'first_target_heavy_melee_damage_modifier');
	damageBuff += s(autoCompletedAction && heavyMelee, 'melee_fully_charged_damage');
	damageBuff += s(ranged, 'ranged_damage');
	damageBuff += s(profile.weapon_special, 'weapon_special_damage');
	damageBuff += s(chargeLevel === 1, 'fully_charged_damage');
	{
		const v = ((stats.stagger_count_damage ?? 1) - 1) * clamp(target.staggerCount ?? 0, 0, 7);
		if (v) terms.stagger_count_damage = v;
		damageBuff += v;
	}
	const elite = tags.has('elite');
	damageBuff += s(elite, 'damage_vs_elites') + s(elite && ranged, 'ranged_damage_vs_elites');
	damageBuff += s(elite && heavyMelee, 'melee_heavy_damage_vs_elites');
	damageBuff += s(tags.has('special'), 'damage_vs_specials');
	damageBuff += s(target.electrocuted, 'damage_vs_electrocuted');
	damageBuff += s(target.burning, 'damage_vs_burning');
	damageBuff += s(target.bleeding, 'damage_vs_bleeding');
	damageBuff += s(tags.has('horde'), 'damage_vs_horde');
	damageBuff += s(isMinion && (target.healthPercent ?? 1) > HEALTHY_MIN_PERCENTAGE, 'damage_vs_healthy');
	const ogryn = tags.has('ogryn');
	damageBuff += s(ogryn, 'damage_vs_ogryn') + s(ogryn && ranged, 'ranged_damage_vs_ogryn');
	damageBuff += s(ogryn || tags.has('monster'), 'damage_vs_ogryn_and_monsters');
	const captain = tags.has('captain') || tags.has('cultist_captain');
	damageBuff += s(captain, 'damage_vs_captains') + s(captain && ranged, 'ranged_damage_vs_captains');
	const monster = tags.has('monster');
	damageBuff += s(monster, 'damage_vs_monsters') + s(monster && ranged, 'ranged_damage_vs_monsters');
	damageBuff += s(tags.has('psyker'), 'damage_vs_psyker');
	damageBuff += s(isMinion && !(target.aggroed ?? true), 'damage_vs_unaggroed');
	damageBuff += s(isMinion && !(target.targetingAttacker ?? true), 'damage_vs_nonthreat');
	damageBuff += s(target.suppressed, 'damage_vs_suppressed');
	damageBuff += s(staggered, 'damage_vs_staggered') + s(staggered, 'damage_vs_staggered', targetStats);
	if (staggered) {
		if (staggerImpact >= STAGGER_IMPACT.heavy)
			damageBuff += s(true, 'damage_vs_heavy_staggered') + s(true, 'damage_vs_heavy_staggered', targetStats);
		if (staggerImpact >= STAGGER_IMPACT.medium)
			damageBuff += s(true, 'damage_vs_medium_staggered') + s(true, 'damage_vs_medium_staggered', targetStats);
	}
	// (damage_taken_vs_taunted needs a taunted attacker: not a player.)
	damageBuff += s(profile.force_weapon_damage, 'force_weapon_damage');
	damageBuff += s(damageType === 'throwing_knife', 'psyker_throwing_knives_damage_multiplier');
	damageBuff += s(profile.force_staff_primary || damageType === 'force_staff_single_target', 'force_staff_single_target_damage');
	damageBuff += s(profile.force_staff_secondary, 'force_staff_secondary_damage');
	damageBuff += s(profile.force_staff_melee, 'force_staff_melee_damage');
	damageBuff += s(attackType === 'shout', 'shout_damage');
	const smite = damageType === 'smite';
	damageBuff += s(smite, 'smite_damage');
	damageMultiplier *= smite ? (stats.smite_damage_multiplier ?? 1) : 1;
	damageBuff += s(profile.chain_lightning, 'chain_lightning_damage');
	damageBuff += s(warp, 'warp_damage');
	damageBuff += s(profile.finesse_ability_damage_multiplier, 'finesse_ability_multiplier');
	damageBuff += s(attackType === 'explosion', 'damage_taken_from_explosions', targetStats);
	damageBuff += s(profile.is_prop_explosion, 'damage_taken_from_prop_explosions', targetStats);
	damageBuff += s(damageType === 'burning', 'damage_taken_from_burning', targetStats);
	damageBuff += s(damageType === 'toxin', 'damage_taken_from_toxin', targetStats);
	damageBuff += s(damageType === 'bleeding', 'damage_taken_from_bleeding', targetStats);
	damageBuff += s(damageType === 'electrocution', 'damage_taken_from_electrocution', targetStats);
	damageBuff += s(damageType === 'kinetic', 'damage_taken_from_kinetic', targetStats);
	damageBuff += s(damageType === 'ogryn_friend_rock', 'ogryn_friendly_rock_damage_modifier');
	for (const name of Object.values((profile.stat_buffs as string[] | undefined) ?? [])) damageBuff += s(true, name);
	damageBuff *= damageMultiplier;
	step('damage buffs (summed)', '_calculate_damage_buff', damageBuff);
	if (damageBonus) step('melee_damage_bonus', '_calculate_damage_buff', damageBonus);

	// _base_damage: the target's damage taken buffs.
	const t = (cond: unknown, key: string) => (cond ? (targetStats[key] ?? 1) : 1);
	const attackerOgryn = attackerBreed === 'ogryn';
	const damageTakenModifiers = t(true, 'damage_taken_modifier') + t(melee, 'melee_damage_taken_modifier') - 1;
	const damageTakenMultipliers =
		t(true, 'damage_taken_multiplier') *
		t(strictRanged, 'ranged_damage_taken_multiplier') *
		t(melee, 'melee_damage_taken_multiplier') *
		// monster_, captain_ and damage_taken_vs_burning_multiplier need a monster, captain or burning attacker.
		t(attackerOgryn, 'ogryn_damage_taken_multiplier') *
		t(warp, 'warp_damage_taken_multiplier') *
		t(!warp, 'non_warp_damage_taken_multiplier') *
		t(profile.toxic_gas, 'damage_taken_from_toxic_gas_multiplier') *
		(target.hexSource ? (stats.damage_vs_grudge_hex_source_multiplier ?? 1) : 1) *
		(targetStats[`damage_taken_by_${attackerBreed}_multiplier`] ?? 1);
	const damageTaken = damageTakenModifiers * damageTakenMultipliers;
	if (damageTaken !== 1) step('target damage taken', '_base_damage', damageTaken);
	const buffDamage = baseDamage * (damageBuff * damageTaken - 1) + damageBonus;
	let damage = baseDamage + buffDamage;
	step('buffed damage', '_base_damage', buffDamage, damage);

	// _rending_multiplier: rending and brittleness, each term over 1 summed, capped at 1.
	const a = (cond: unknown, key: string) => (cond ? (stats[key] ?? 1) : 1);
	const closeRange = (input.distance ?? 0) < CLOSE_RANGE;
	let rendingMultiplier = Math.min(
		a(true, 'rending_multiplier') +
			t(true, 'rending_multiplier') +
			a(isBackstab, 'backstab_rending_multiplier') +
			t(isBackstab, 'backstab_rending_multiplier') +
			a(isCrit, 'critical_strike_rending_multiplier') +
			t(isCrit, 'critical_strike_rending_multiplier') +
			a(isCrit && ranged, 'ranged_critical_strike_rending_multiplier') +
			a(isFlanking, 'flanking_rending_multiplier') +
			t(isFlanking, 'flanking_rending_multiplier') +
			a(staggered, 'rending_vs_staggered_multiplier') +
			a(staggered && melee, 'melee_rending_vs_staggered_multiplier') +
			a(target.electrocuted, 'rending_vs_electrocuted_multiplier') +
			a(target.burning, 'rending_vs_burning_multiplier') +
			a(melee, 'melee_rending_multiplier') +
			a(warp, 'warp_attacks_rending_multiplier') +
			a(ranged, 'ranged_rending_multiplier') +
			a(closeRange, 'close_range_rending_multiplier') +
			a(heavyMelee, 'melee_heavy_rending_multiplier') -
			18,
		1
	);

	// _base_boost_damage: base damage against the boost armour, plus melee damage buffs (_apply_damage_type_buffs_to_damage).
	let baseBoostDamage = powerLevelScaledDamage(PL.boost_damage_armor_conversion[armorType] ?? armorType).damage;
	if (melee) {
		let m = stats.melee_damage ?? 1;
		if (first) {
			m += (stats.first_target_melee_damage_modifier ?? 1) - 1;
			if (profile.melee_attack_strength === HEAVY) m += (stats.first_target_heavy_melee_damage_modifier ?? 1) - 1;
		}
		baseBoostDamage = baseBoostDamage * m + (stats.melee_damage_bonus ?? 0);
	}
	const boostCurve = resolvedTarget.boost_curve ?? PL.boost_curves.default;

	// DamageProfile.armor_damage_modifier
	const adm = armorDamageModifier('attack', resolvedProfile, resolvedTarget, armorType, {
		critical: isCrit,
		dropoff,
		armorPenetrating,
		chargeLevel
	});
	step('armor damage modifier', 'DamageProfile.armor_damage_modifier', adm);

	// calculate: rending lifts the armour modifier; past 1 it only counts a quarter (overdamage_rending_multiplier).
	const admLost = Math.max(1 - adm, 0);
	const overdamage = OVERDAMAGE_RENDING_MULTIPLIER[armorType] ?? 0;
	rendingMultiplier *= RENDING_ARMOR_TYPE_MULTIPLIER[armorType] ?? 0;
	let rendedAdm: number;
	if (adm >= 1) rendedAdm = adm + rendingMultiplier * overdamage;
	else if (admLost < rendingMultiplier) rendedAdm = 1 + (rendingMultiplier - admLost) * overdamage;
	else rendedAdm = adm + rendingMultiplier;
	const rendingDamage = damage * (rendedAdm - adm);
	damage *= rendedAdm;
	if (rendingMultiplier) step('rending', '_rending_multiplier', rendingMultiplier);
	step('armor (with rending)', 'DamageCalculation.calculate', rendedAdm, damage);

	// _finesse_boost_damage: crit and weakspot boost, then finesse buffs.
	let finesseDamage = 0;
	if (isCrit || isWeakspot) {
		let boost = 0;
		if (!profile.no_finesse_boost && isWeakspot) {
			if (damage > 0) {
				const table = resolvedTarget.finesse_boost;
				boost += table?.[armorType] ?? PL.default_finesse_boost_amount[armorType] ?? 0;
			} else {
				const table = resolvedTarget.finesse_boost_no_base_damage as Partial<Record<DamageArmorType, number>> | undefined;
				boost += table?.[armorType] ?? PL.default_finesse_boost_no_base_damage_amount[armorType] ?? 0;
			}
			// Weakspot.finesse_boost_modifier: by weakspot type; a zone without one gives 1, as in the game.
			boost = wsType ? (FINESSE_BOOST_MODIFIERS[wsType]?.(boost) ?? boost) : 1;
		}
		if (!profile.no_crit_boost && isCrit) {
			boost += resolvedTarget.crit_boost ?? (resolvedProfile.crit_boost as number | undefined) ?? PL.default_crit_boost_amount;
		}
		const minDamage = baseBoostDamage * PL.finesse_min_damage_multiplier;
		let baseFinesse: number;
		if (boostCurve && boost > 0) {
			boost = Math.min(boost, 1);
			const curveMultiplier =
				(resolvedTarget.boost_curve_multiplier_finesse as number | undefined) ?? PL.default_boost_curve_multiplier;
			const finesseMultiplier = boostCurveValue(boostCurve, boost) * curveMultiplier;
			baseFinesse = Math.max(rendingDamage, damage, minDamage) * finesseMultiplier;
			step('finesse boost', '_boost_curve_multiplier', finesseMultiplier);
		} else {
			baseFinesse = minDamage;
		}

		let weakspotBuff = 1;
		if (isWeakspot) {
			weakspotBuff = targetStats.weakspot_damage_taken ?? 1;
			if (weakspotBuff !== 1) terms['target.weakspot_damage_taken'] = weakspotBuff - 1;
			weakspotBuff += s(true, 'weakspot_damage') + s(strictRanged, 'ranged_weakspot_damage') + s(melee, 'melee_weakspot_damage');
			weakspotBuff += s(strictRanged && staggered, 'ranged_weakspot_damage_vs_staggered');
			weakspotBuff += s(melee && staggered, 'melee_weakspot_damage_vs_staggered');
			weakspotBuff += s(melee && target.bleeding, 'melee_weakspot_damage_vs_bleeding');
			weakspotBuff += s(melee && target.toxin, 'melee_weakspot_damage_vs_toxin_status');
		}
		let critBuff = 1;
		if (isCrit) {
			critBuff = 1 + s(true, 'critical_strike_damage') + s(strictRanged, 'ranged_critical_strike_damage') + s(melee, 'melee_critical_strike_damage');
		}
		const closeRangeBuff =
			1 + s(strictRanged && input.distance !== undefined && input.distance < CLOSE_RANGE, 'finesse_close_range_modifier');
		const critWeakspotBuff = 1 + s(isCrit && isWeakspot, 'critical_strike_weakspot_damage');
		const finesseBuff =
			weakspotBuff +
			critBuff +
			critWeakspotBuff +
			(1 + s(true, 'finesse_modifier_bonus')) -
			3 +
			(1 + s(melee, 'melee_finesse_modifier_bonus')) +
			(1 + s(strictRanged, 'ranged_finesse_modifier_bonus')) +
			closeRangeBuff -
			3;
		finesseDamage = baseFinesse * finesseBuff;
		step('finesse buffs', '_finesse_boost_damage', finesseBuff);
	}
	damage += finesseDamage;
	if (finesseDamage) step('finesse damage', '_finesse_boost_damage', finesseDamage, damage);

	// _backstab_damage, _flanking_damage: on the damage so far.
	const backstabDamage = isBackstab
		? damage * ((stats.backstab_damage ?? 1) + ((profile.backstab_bonus as number | undefined) ?? 0) - 1)
		: 0;
	const flankingDamage = isFlanking ? damage * ((stats.flanking_damage ?? 1) - 1) : 0;
	damage += backstabDamage + flankingDamage;
	if (backstabDamage) step('backstab', '_backstab_damage', backstabDamage, damage);
	if (flankingDamage) step('flanking', '_flanking_damage', flankingDamage, damage);

	// _hit_zone_damage_multiplier
	let hitZoneMultiplier = 1;
	if (enemy && !profile.ignore_hitzone_multiplier) {
		const ignoreTags = (profile.ignore_hitzone_multipliers_breed_tags as string[] | undefined) ?? [];
		if (!Object.values(ignoreTags).some((tag) => tags.has(tag)))
			hitZoneMultiplier = zoneDamageMultiplier(enemy, hitZone, attackType ?? 'default');
	}
	damage *= hitZoneMultiplier;
	if (hitZoneMultiplier !== 1) step('hit zone', '_hit_zone_damage_multiplier', hitZoneMultiplier, damage);

	// _dot_damage_multiplier: no breed has a dot_damage_multiplier, so always 1.

	// _apply_armor_type_buffs_to_damage: attacker's, then the target's, buff against this armour.
	const armorStat = ARMOR_TYPE_TO_STAT_BUFF[armorType];
	if (armorStat) {
		const m = (stats[armorStat] ?? 1) * (targetStats[armorStat] ?? 1);
		if (stats[armorStat] !== undefined && stats[armorStat] !== 1) terms[armorStat] = stats[armorStat] - 1;
		damage *= m;
		if (m !== 1) step(armorStat, '_apply_armor_type_buffs_to_damage', m, damage);
	}
	// calculate: armor_stat_buffs_damage on the profile.
	const armorStatBuff = (profile.armor_stat_buffs_damage as Record<string, string> | undefined)?.[armorType];
	if (armorStatBuff) {
		const m = stats[armorStatBuff] ?? 1;
		damage *= m;
		step(armorStatBuff, 'armor_stat_buffs_damage', m, damage);
	}
	// _apply_diminishing_returns_to_damage: no breed sets diminishing_returns_damage.
	// _apply_damage_brackets_to_damage: only the Saints' grudge boss keyword (not modelled).

	// calculate: damage efficiency (armor_damage_modifier_to_damage_efficiency).
	const isPush = !!profile.is_push || (armorType !== 'super_armor' && adm === 0);
	let efficiency: DamageEfficiency;
	if (isPush) efficiency = 'push';
	else if (hitShield && damage <= 0) efficiency = 'negated';
	else if (((armorType === 'super_armor' || armorType === 'armored') && adm <= 0.1 && rendingDamage === 0) || armorType === 'void_shield')
		efficiency = 'negated';
	else if (adm > 0.6) efficiency = 'full';
	else efficiency = 'reduced';

	step('damage', STAGE, damage, damage);

	return {
		damage,
		efficiency,
		armorType,
		isWeakspot,
		parts: {
			baseDamage,
			buffDamage,
			rendingDamage,
			finesseDamage,
			backstabDamage,
			flankingDamage,
			armorDamageModifier: adm,
			hitZoneMultiplier,
			damageBuff,
			damageTaken,
			rendingMultiplier,
			dropoffScalar: dropoff,
			powerLevel
		},
		steps,
		terms
	};
}

/**
 * The dropoff scalar for an explosion hit at a distance (WeaponSystem's
 * explosion handling): none for a close hit or an explosion without falloff,
 * else ((d - close) / (radius - close))^2, clamped to 0..1.
 */
export function explosionDropoffScalar(
	distance: number,
	closeRadius: number,
	radius: number,
	damageFalloff: boolean
): number | null {
	if (!damageFalloff || distance <= closeRadius) return null;
	const d = (distance - closeRadius) / (radius - closeRadius);
	return clamp(d * d, 0, 1);
}
