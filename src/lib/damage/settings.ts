// Game constants the damage calculation reads that weapon-attacks.json doesn't
// carry. Each comes from the file named beside it, under
// REFERENCES/Darktide-Source-Code/scripts/.

import { POWER_LEVEL_SETTINGS } from '../weapon-attacks.js';
import type { ArmorModifiers, DamageArmorType } from '../weapon-attacks.js';

/** settings/damage/damage_settings.lua: ranged_close and ranged_far, in metres. */
export const CLOSE_RANGE = 12.5;
export const FAR_RANGE = 30;

/** settings/damage/damage_settings.lua: warp_damage_types. */
export const WARP_DAMAGE_TYPES = new Set([
	'biomancer_soul',
	'electrocution',
	'force_staff_bfg',
	'force_staff_explosion',
	'force_staff_single_target',
	'force_sword_cleave',
	'forcesword_force_slash_high',
	'forcesword_force_slash_low',
	'forcesword_force_slash_middle',
	'psyker_biomancer_discharge',
	'smite',
	'throwing_knife',
	'warp',
	'warpfire'
]);

/** settings/damage/armor_settings.lua: overdamage_rending_multiplier (missing = 0). */
export const OVERDAMAGE_RENDING_MULTIPLIER: Partial<Record<DamageArmorType, number>> = {
	armored: 0.25,
	super_armor: 0.25,
	resistant: 0.25,
	berserker: 0.25
};

/** settings/damage/armor_settings.lua: rending_armor_type_multiplier (missing = 0, so rending does nothing to unarmoured or Infested). */
export const RENDING_ARMOR_TYPE_MULTIPLIER: Partial<Record<DamageArmorType, number>> = {
	armored: 1,
	super_armor: 1,
	resistant: 1,
	berserker: 1
};

/** utilities/attack/damage_calculation.lua: ARMOR_TYPE_TO_STAT_BUFF. */
export const ARMOR_TYPE_TO_STAT_BUFF: Partial<Record<DamageArmorType, string>> = {
	unarmored: 'unarmored_damage',
	armored: 'armored_damage',
	resistant: 'resistant_damage',
	berserker: 'berserker_damage',
	super_armor: 'super_armor_damage',
	disgustingly_resilient: 'disgustingly_resilient_damage'
};

/** utilities/attack/damage_calculation.lua: HEALTHY_MIN_PERCENTAGE. */
export const HEALTHY_MIN_PERCENTAGE = 0.75;

/** settings/damage/stagger_settings.lua: stagger_impact_comparison, for the stagger types the damage maths compares against. */
export const STAGGER_IMPACT = {
	light: 1,
	medium: 2,
	heavy: 3,
	explosion: 4
} as const;

/** settings/damage/weakspot_settings.lua: finesse_boost_modifiers. */
export const FINESSE_BOOST_MODIFIERS: Record<string, (amount: number) => number> = {
	headshot: (a) => a,
	weakspot: (a) => a,
	protected: (a) => a - 0.5,
	protected_weakspot: (a) => a * 0.25,
	shield: () => 0,
	explosive_backpack: (a) => a
};

/** settings/damage/attack_settings.lua: melee_attack_strength.heavy. */
export const HEAVY = 'heavy';

/** settings/buff/weapon_buff_templates.lua: rending_debuff (Brittleness), +2.5% rending per stack, up to 16 stacks. */
export const BRITTLENESS_PER_STACK = 0.025;
export const BRITTLENESS_MAX_STACKS = 16;

interface Range {
	min: number;
	max: number;
}

/** settings/damage/power_level_settings.lua, as extracted into weapon-attacks.json. */
export const PL = POWER_LEVEL_SETTINGS as typeof POWER_LEVEL_SETTINGS & {
	min_power_level: number;
	max_power_level: number;
	min_power_level_cap: number;
	power_level_diff_ratio: Record<string, number>;
	power_level_curve_constants: { native_diff_ratio: number; starting_bonus: number; starting_bonus_range: number };
	damage_output: Partial<Record<DamageArmorType, Range>>;
	cleave_output: Range;
	default_power_distribution: Record<string, number>;
	default_cleave_distribution: Record<string, number>;
	default_finesse_boost_amount: Partial<Record<DamageArmorType, number>>;
	default_finesse_boost_no_base_damage_amount: Partial<Record<DamageArmorType, number>>;
	default_crit_boost_amount: number;
	boost_damage_armor_conversion: Partial<Record<DamageArmorType, DamageArmorType>>;
	finesse_min_damage_multiplier: number;
	default_armor_damage_modifier: ArmorModifiers<number>;
};
