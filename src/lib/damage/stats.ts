// Stat buffs: the game's per-unit table of buffed stats (damage, rending_multiplier,
// critical_strike_damage, ...), which the damage maths reads.
//
// Buffs give deltas, as talents.json lists them ({ damage: 0.25 }); the game
// folds every active buff into one table per unit (Buff._calculate_stat_buffs
// in extension_systems/buff/buffs/buff.lua, from the base values in
// settings/buff/buff_settings.lua):
//
//   additive_multiplier        1 + sum of values           (most stats)
//   multiplicative_multiplier  1 * product of values       (damage_taken_multiplier, ...)
//   value                      0 + sum of values           (melee_damage_bonus, crit chance, ...)
//   max_value                  max(0, values)
//
// calculateDamage takes that folded table: `{ damage: 1.25 }` for +25% damage.
// A stat that is absent reads as the game's `or 1` (or `or 0`) default.

/** A unit's folded stat buffs, by stat name, as the game's stat_buffs table holds them. */
export type StatBuffs = Readonly<Record<string, number>>;

export type StatBuffType = 'additive_multiplier' | 'multiplicative_multiplier' | 'value' | 'max_value';

/**
 * The stat types the damage maths reads that are not additive_multiplier
 * (settings/buff/buff_settings.lua: stat_buff_types). Everything else it
 * reads is additive. Pass your own table to aggregateStatBuffs for other stats.
 */
export const DAMAGE_STAT_TYPES: Readonly<Record<string, StatBuffType>> = {
	captain_damage_taken_multiplier: 'multiplicative_multiplier',
	companion_damage_multiplier: 'multiplicative_multiplier',
	consumed_hit_mass_modifier: 'multiplicative_multiplier',
	consumed_hit_mass_modifier_on_ranged_critical_hit: 'multiplicative_multiplier',
	consumed_hit_mass_modifier_on_ranged_hit: 'multiplicative_multiplier',
	consumed_hit_mass_modifier_on_weakspot_hit: 'multiplicative_multiplier',
	critical_strike_chance: 'value',
	critical_strike_chance_to_damage_convert: 'value',
	damage_taken_from_toxic_gas_multiplier: 'multiplicative_multiplier',
	damage_taken_multiplier: 'multiplicative_multiplier',
	damage_taken_vs_burning_multiplier: 'multiplicative_multiplier',
	damage_vs_grudge_hex_source_multiplier: 'multiplicative_multiplier',
	finesse_ability_multiplier: 'multiplicative_multiplier',
	hit_mass_multiplier: 'multiplicative_multiplier',
	hit_mass_multiplier_vs_melee: 'multiplicative_multiplier',
	hit_mass_multiplier_vs_ranged: 'multiplicative_multiplier',
	melee_critical_strike_chance: 'value',
	melee_damage_bonus: 'value',
	melee_damage_taken_multiplier: 'multiplicative_multiplier',
	monster_damage_taken_multiplier: 'multiplicative_multiplier',
	non_warp_damage_taken_multiplier: 'multiplicative_multiplier',
	ogryn_damage_taken_multiplier: 'multiplicative_multiplier',
	ranged_critical_strike_chance: 'value',
	ranged_damage_taken_multiplier: 'multiplicative_multiplier',
	smite_damage_multiplier: 'multiplicative_multiplier',
	warp_damage_taken_multiplier: 'multiplicative_multiplier'
};

/** A stat's type: from `types`, then DAMAGE_STAT_TYPES, then additive (damage_taken_by_<breed>_multiplier is multiplicative). */
export function statBuffType(stat: string, types: Readonly<Record<string, string>> = {}): StatBuffType {
	const t = types[stat] ?? DAMAGE_STAT_TYPES[stat];
	if (t) return t as StatBuffType;
	if (/^damage_taken_by_.+_multiplier$/.test(stat)) return 'multiplicative_multiplier';
	return 'additive_multiplier';
}

/** One source of stat buffs: a buff's stats, with its stack count. */
export interface StatBuffSource {
	stats: Readonly<Record<string, number>>;
	/** Stacks of the buff, each applying its stats again (default 1). */
	stacks?: number;
}

/**
 * Folds buffs into the stat table the game reads, as
 * Buff._calculate_stat_buffs does. `types` maps stat names to their type,
 * such as talents.json's `statTypes`; stats not in it use DAMAGE_STAT_TYPES,
 * then additive.
 */
export function aggregateStatBuffs(
	sources: readonly (StatBuffSource | Readonly<Record<string, number>>)[],
	types: Readonly<Record<string, string>> = {}
): Record<string, number> {
	const out: Record<string, number> = {};
	for (const source of sources) {
		const { stats, stacks = 1 } = (
			'stats' in source && typeof source.stats === 'object' ? source : { stats: source }
		) as StatBuffSource;
		for (const [stat, value] of Object.entries(stats)) {
			const type = statBuffType(stat, types);
			let current = out[stat] ?? (type === 'additive_multiplier' || type === 'multiplicative_multiplier' ? 1 : 0);
			for (let i = 0; i < stacks; i++) {
				if (type === 'multiplicative_multiplier') current *= value;
				else if (type === 'max_value') current = Math.max(current, value);
				else current += value;
			}
			out[stat] = current;
		}
	}
	return out;
}
