// What each weapon stat does, line by line, as the game's inventory shows it
// when you hover a stat bar (bar_breakdown in WeaponStats.init, written out
// by ViewElementWeaponInfo._get_stats_text). The lines come from
// data/stat-breakdown.json; regenerate it with `bun scripts/stat-breakdown.ts`.
//
// A line holds either the values at stat 0 and 100, which the game lerps
// between, or, for lines a group function works out from several values
// (recoil, spread, sway), the value at every 5 points of the stat.
//
// The data is ~30 KB gzipped, so it is loaded on first use: see
// loadStatBreakdown.

export type DisplayType = 'default' | 'percentage' | 'inverse_percentage' | 'multiplier' | 'inverse_multiplier' | 'angle';

export interface BreakdownLine {
	/** Loc keys, written in this order: "groupPrefix prefix name suffix postfix". */
	groupPrefix?: string;
	prefix?: string;
	name: string;
	suffix?: string;
	postfix?: string;
	displayType: DisplayType;
	/** Written after the value, such as `%` or ` m`. */
	units?: string;
	/** Written before the value, such as `x`. */
	prefixUnits?: string;
	/** Shows a + on positive values. */
	signed?: boolean;
	inverted?: boolean;
	rounding?: 'floor' | 'ceil';
	/** time_scale: shown as 2 - value at 0 / value, so attack speed reads as a % gain. */
	normalize?: boolean;
	/** The value at stat 0 and 100. */
	lerp?: [number, number];
	/** Or the value at stat 0, 5, ..., 100. */
	values?: number[];
}

export interface StatBreakdownData {
	source: string;
	/** Mark, then stat id, then lines. */
	weapons: Record<string, Record<string, BreakdownLine[]>>;
}

let loading: Promise<StatBreakdownData> | undefined;

/** The breakdown data, loaded once. */
export function loadStatBreakdown(): Promise<StatBreakdownData> {
	return (loading ??= import('./data/stat-breakdown.json').then((m) => m.default as unknown as StatBreakdownData));
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A line's value at a stat value from 0 to 1, as the game works it out. */
export function lineValue(line: BreakdownLine, t: number): number {
	if (line.values) {
		const steps = line.values.length - 1;
		const x = Math.min(Math.max(t, 0), 1) * steps;
		const i = Math.min(Math.floor(x), steps - 1);
		return lerp(line.values[i], line.values[i + 1], x - i);
	}
	const [min, max] = line.lerp ?? [0, 0];
	let value = lerp(min, max, t);
	if (line.normalize) value = 2 - min / value;
	if (line.rounding === 'floor') value = Math.floor(value);
	else if (line.rounding === 'ceil') value = Math.ceil(value);
	return value;
}

/** ViewElementWeaponInfo._scale_value_by_type. */
export function scaleByType(value: number, type: DisplayType): number {
	switch (type) {
		case 'multiplier':
			return (value - 1) * 100;
		case 'inverse_multiplier':
			return (1 - 1 / value) * 100;
		case 'inverse_percentage':
			return (1 / value - 1) * 100;
		case 'percentage':
			return value * 100;
		case 'angle':
			return (value * 180) / Math.PI;
		default:
			return value;
	}
}

/**
 * A value as the tooltip shows it: scaled by its display type, with its
 * units. The game always writes two decimals; trailing zeros are dropped here.
 */
export function formatValue(line: BreakdownLine, value: number): string {
	let v = scaleByType(value, line.displayType);
	if (v >= Infinity) return 'Unlimited';
	if (line.inverted) v = -v;
	const text = String(Number(v.toFixed(2)));
	const sign = line.signed && v >= 0 ? '+' : '';
	return `${line.prefixUnits ?? ''}${sign}${text}${line.units ?? ''}`;
}

/** English for the loc keys the breakdown uses. */
const LABELS: Record<string, string> = {
	loc_glossary_term_charge: 'Charged',
	loc_ingame_action_one: 'Primary',
	loc_ingame_action_two: 'Secondary',
	loc_ranged_attack_primary: 'Primary',
	loc_ranged_attack_secondary_ads: 'Aimed',
	loc_ranged_attack_secondary_braced: 'Braced',
	loc_weapon_action_title_heavy: 'Heavy',
	loc_weapon_action_title_light: 'Light',
	loc_weapon_action_title_primary: 'Primary',
	loc_weapon_action_title_special: 'Special',
	loc_weapon_stats_display_accumulative_stagger: 'Stagger Build-up',
	loc_weapon_stats_display_ads: 'Aimed',
	loc_weapon_stats_display_arc_damage: 'Arc Damage',
	loc_weapon_stats_display_area_suppression: 'Area Suppression',
	loc_weapon_stats_display_area_suppression_size: 'Area Suppression Radius',
	loc_weapon_stats_display_attack_speed: 'Attack Speed',
	loc_weapon_stats_display_base_damage: 'Damage',
	loc_weapon_stats_display_blast_radius: 'Blast Radius',
	loc_weapon_stats_display_braced: 'Braced',
	loc_weapon_stats_display_braced_damage: 'Braced Damage',
	loc_weapon_stats_display_burn_apply_rate: 'Burn Application Rate',
	loc_weapon_stats_display_capacity_gain_efficiency: 'Capacity Gain',
	loc_weapon_stats_display_capacity_loss_efficiency: 'Capacity Loss',
	loc_weapon_stats_display_charge_speed: 'Charge Time',
	loc_weapon_stats_display_cleave_armored: 'Cleave vs Flak',
	loc_weapon_stats_display_cleave_disgustingly_resilient: 'Cleave vs Infested',
	loc_weapon_stats_display_cleave_mass_damage: 'Cleave Damage',
	loc_weapon_stats_display_cleave_mass_stagger: 'Cleave Stagger',
	loc_weapon_stats_display_cleave_unarmored: 'Cleave vs Unarmoured',
	loc_weapon_stats_display_clip_size: 'Clip Size',
	loc_weapon_stats_display_crit_chance_melee: 'Critical Chance',
	loc_weapon_stats_display_crit_chance_ranged: 'Critical Chance',
	loc_weapon_stats_display_crit_vs_armored: 'Crit Bonus vs Flak',
	loc_weapon_stats_display_crit_vs_berzerker: 'Crit Bonus vs Maniac',
	loc_weapon_stats_display_crit_vs_disgustingly_resilient: 'Crit Bonus vs Infested',
	loc_weapon_stats_display_crit_vs_resistant: 'Crit Bonus vs Unyielding',
	loc_weapon_stats_display_crit_vs_super_armor: 'Crit Bonus vs Carapace',
	loc_weapon_stats_display_crit_vs_unarmored: 'Crit Bonus vs Unarmoured',
	loc_weapon_stats_display_dmg_vs_armored: 'Damage vs Flak',
	loc_weapon_stats_display_dmg_vs_berzerker: 'Damage vs Maniac',
	loc_weapon_stats_display_dmg_vs_disgustingly_resilient: 'Damage vs Infested',
	loc_weapon_stats_display_dmg_vs_resistant: 'Damage vs Unyielding',
	loc_weapon_stats_display_dmg_vs_super_armor: 'Damage vs Carapace',
	loc_weapon_stats_display_dmg_vs_unarmored: 'Damage vs Unarmoured',
	loc_weapon_stats_display_dodge_distance: 'Dodge Distance',
	loc_weapon_stats_display_dodge_speed: 'Dodge Speed',
	loc_weapon_stats_display_effective_dodges: 'Effective Dodges',
	loc_weapon_stats_display_effective_range: 'Effective Range',
	loc_weapon_stats_display_far: '(Far)',
	loc_weapon_stats_display_far_vs_armored: 'Damage vs Flak (Far)',
	loc_weapon_stats_display_far_vs_berzerker: 'Damage vs Maniac (Far)',
	loc_weapon_stats_display_far_vs_disgustingly_resilient: 'Damage vs Infested (Far)',
	loc_weapon_stats_display_far_vs_resistent: 'Damage vs Unyielding (Far)',
	loc_weapon_stats_display_far_vs_super_armor: 'Damage vs Carapace (Far)',
	loc_weapon_stats_display_far_vs_unarmored: 'Damage vs Unarmoured (Far)',
	loc_weapon_stats_display_finesse_power: 'Finesse Boost',
	loc_weapon_stats_display_first_target_damage: 'First Target Damage',
	loc_weapon_stats_display_first_target_power: 'First Target Power',
	loc_weapon_stats_display_heat_decay: 'Heat Decay Time',
	loc_weapon_stats_display_heat_generation: 'Heat Generation',
	loc_weapon_stats_display_hip_fire: 'Hip Fire',
	loc_weapon_stats_display_inner_blast: 'Inner Blast',
	loc_weapon_stats_display_inner_blast_radius: 'Inner Blast Radius',
	loc_weapon_stats_display_max_burn_stacks: 'Max Burn Stacks',
	loc_weapon_stats_display_melee_damage: 'Melee',
	loc_weapon_stats_display_mobility_recoil: 'Moving Recoil',
	loc_weapon_stats_display_movement_spread: 'Moving Spread',
	loc_weapon_stats_display_near: '(Near)',
	loc_weapon_stats_display_near_vs_armored: 'Damage vs Flak (Near)',
	loc_weapon_stats_display_near_vs_berzerker: 'Damage vs Maniac (Near)',
	loc_weapon_stats_display_near_vs_disgustingly_resilient: 'Damage vs Infested (Near)',
	loc_weapon_stats_display_near_vs_resistent: 'Damage vs Unyielding (Near)',
	loc_weapon_stats_display_near_vs_super_armor: 'Damage vs Carapace (Near)',
	loc_weapon_stats_display_near_vs_unarmored: 'Damage vs Unarmoured (Near)',
	loc_weapon_stats_display_outer_blast: 'Outer Blast',
	loc_weapon_stats_display_peril_cost: 'Peril Cost',
	loc_weapon_stats_display_peril_decay: 'Peril Decay',
	loc_weapon_stats_display_power: 'Power',
	loc_weapon_stats_display_power_output_angle: 'Angle',
	loc_weapon_stats_display_power_output_range: 'Range',
	loc_weapon_stats_display_push_cost: 'Push Cost',
	loc_weapon_stats_display_quell_speed: 'Quell Speed',
	loc_weapon_stats_display_radius: 'Radius',
	loc_weapon_stats_display_ramp: 'Ramp-up Time',
	loc_weapon_stats_display_recoil: 'Recoil',
	loc_weapon_stats_display_reload_speed: 'Reload Speed',
	loc_weapon_stats_display_reserve_ammo: 'Reserve Ammo',
	loc_weapon_stats_display_sawing: 'Sawing',
	loc_weapon_stats_display_sawing_final: 'Final Saw',
	loc_weapon_stats_display_spread: 'Spread',
	loc_weapon_stats_display_sprint_cost: 'Sprint Cost',
	loc_weapon_stats_display_sprint_speed: 'Sprint Speed',
	loc_weapon_stats_display_stagger: 'Stagger',
	loc_weapon_stats_display_stagger_duration: 'Stagger Duration',
	loc_weapon_stats_display_stagger_vs_armored: 'Stagger vs Flak',
	loc_weapon_stats_display_stagger_vs_berzerker: 'Stagger vs Maniac',
	loc_weapon_stats_display_stagger_vs_disgustingly_resilient: 'Stagger vs Infested',
	loc_weapon_stats_display_stagger_vs_resistant: 'Stagger vs Unyielding',
	loc_weapon_stats_display_stagger_vs_super_armor: 'Stagger vs Carapace',
	loc_weapon_stats_display_stagger_vs_unarmored: 'Stagger vs Unarmoured',
	loc_weapon_stats_display_suppression: 'Suppression',
	loc_weapon_stats_display_suppression_on_kill: 'Suppression on Kill',
	loc_weapon_stats_display_suppression_on_kill_size: 'Suppression on Kill Radius',
	loc_weapon_stats_display_sway_number: 'Sway'
};

/** Whether a loc key has English here (and not just a readable form of the key). */
export const hasLabel = (key: string) => key in LABELS;

/** English for a loc key, or a readable form of the key for one not in the list. */
export function label(key: string): string {
	if (LABELS[key]) return LABELS[key];
	const words = key.replace(/^loc_(weapon_stats_display_|weapon_action_title_)?/, '').split('_');
	return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/** A line's full label: "Hip Fire Recoil", "Damage (Near)". */
export function lineLabel(line: BreakdownLine): string {
	return [line.groupPrefix, line.prefix, line.name, line.suffix, line.postfix]
		.filter((k): k is string => !!k)
		.map(label)
		.join(' ');
}

/** The stat values the tooltip always compares, as the game shows them (0 to 100). */
export const COMPARED_VALUES = [60, 80] as const;

/** The values to compare for a stat that upgrades to `max`: 60, then the max if it is neither, then 80. */
export function comparedValues(max: number): number[] {
	const [low, high] = COMPARED_VALUES;
	return max === low || max === high ? [low, high] : [low, max, high];
}

export interface BreakdownRow {
	label: string;
	/** At each of the compared values. */
	compared: string[];
}

/** What one of a weapon's stats does at each of `compared` (0 to 100). */
export function statBreakdown(
	data: StatBreakdownData,
	mark: string,
	statId: string,
	compared: readonly number[] = COMPARED_VALUES
): BreakdownRow[] {
	const lines = data.weapons[mark]?.[statId] ?? [];
	return lines.map((line) => ({
		label: lineLabel(line),
		compared: compared.map((v) => formatValue(line, lineValue(line, v / 100)))
	}));
}
