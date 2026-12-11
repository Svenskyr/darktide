// Weapon stats as the game shows them: "Damage [62/80]%", the current value
// and the most it can reach once the weapon is fully upgraded.
//
// The armoury only sends current values, as fractions. The max comes from how
// the game spends the rest of the upgrade budget, ported from
// Items.preview_stats_change in scripts/utilities/items.lua: a weapon's
// stats can total 380, and the points left are added one at a time to each
// stat in turn, skipping stats that have reached 80. So a weapon tops out at
// 80/80/80/80/60 (a "full split") unless its stats are too close together.
//
// Regenerate the stat table with `bun scripts/weapon-stats.ts`.

import data from './data/weapon-stats.json';
import { WEAPONS, type Weapon } from './data/weapons.js';

const STAT_NAMES: Record<string, string> = data.stats;
const WEAPON_STATS: Record<string, string[]> = data.weapons;

/** The highest any stat can be upgraded to. */
export const STAT_CAP = 80;
/** What all of a weapon's stats can total once it is fully upgraded. */
const MAX_TOTAL = 380;
/** The dump stat's max in a full split: what's left of the total once the others are at the cap. */
export const DUMP_MAX = MAX_TOTAL - 4 * STAT_CAP;

export interface BaseStat {
	/** Stat id, such as `lasgun_p2_m2_dps_stat`. */
	id: string;
	/** Current value as a fraction, from 0 to 1. */
	value: number;
}

export interface StatSpread {
	id: string;
	name: string;
	/** Current value, as the percentage the game shows. */
	current: number;
	/** The most it can be upgraded to. */
	max: number;
}

/** The in-game name of a stat id. */
export const statName = (id: string) => STAT_NAMES[id] ?? id;

/** A weapon template's stat ids in the game's order, such as for `lasgun_p2_m2`. */
export const weaponStatIds = (template: string): string[] | undefined => WEAPON_STATS[template];

/** Every weapon template we have stats for. */
export const WEAPON_TEMPLATES = Object.keys(WEAPON_STATS);

/** Every stat name any weapon has, for filters that work across weapons. */
export const STAT_NAMES_SORTED = [...new Set(Object.values(STAT_NAMES))].sort();

const round = (v: number) => Math.floor(v + 0.5);

/** Each stat's current value and the most it can reach, in the order given. */
export function statSpread(stats: BaseStat[]): StatSpread[] {
	const values = stats.map((s) => s.value * 100);
	const total = round(stats.reduce((sum, s) => sum + s.value, 0) * 100);

	// The game offers whatever upgrades remain (500 expertise less the current
	// level, at 6 stat points per 10 expertise), but never past the total.
	const expertise = Math.max(0, Math.floor((total - 80) / 6) * 10);
	let budget = Math.max(0, Math.min(((500 - expertise) / 10) * 6, MAX_TOTAL - total));

	let open = values.flatMap((v, i) => (round(v) < STAT_CAP ? [i] : []));
	while (budget > 0 && open.length) {
		const full: number[] = [];
		for (const i of open) {
			if (round(values[i]) < STAT_CAP) {
				values[i] += 1;
				budget -= 1;
			} else full.push(i);
			if (budget <= 0) break;
		}
		open = open.filter((i) => !full.includes(i));
	}

	return stats.map((s, i) => ({
		id: s.id,
		name: statName(s.id),
		current: Math.min(round(s.value * 100), 100),
		max: Math.min(round(values[i]), 100)
	}));
}

/** Whether a weapon tops out at 80/80/80/80/60, in any order. */
export function isFullSplit(spread: StatSpread[]): boolean {
	const maxes = spread.map((s) => s.max).sort((a, b) => a - b);
	return maxes.length === 5 && maxes[0] === DUMP_MAX && maxes.slice(1).every((m) => m === STAT_CAP);
}

/** The stat that stays at 60 in a full split, or null if the weapon isn't one. */
export function dumpStat(spread: StatSpread[]): StatSpread | null {
	return isFullSplit(spread) ? spread.reduce((a, b) => (b.max < a.max ? b : a)) : null;
}

const FAMILIES: Record<string, string> = data.families;
const PLAYER_WEAPONS: Record<string, Weapon> = WEAPONS;

/**
 * A weapon's name without its manufacturer and mark, which is what the game
 * shows, such as "Assault Chainsword" for `chainsword_p1_m1`. From
 * data/weapons.ts, then the game data (for bots' weapons), then a readable form
 * of the template for weapons in neither ("Arc Rifle").
 */
export function weaponFamily(template: string): string {
	return (
		PLAYER_WEAPONS[template]?.family ??
		FAMILIES[template] ??
		template
			.replace(/_p\d+(_m\d+)?$/, '')
			.split('_')
			.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
			.join(' ')
	);
}

/**
 * What tells a weapon's marks apart: its manufacturer and mark, such as
 * "Kantrael Mk VII" for `lasgun_p1_m1`. Undefined for marks known by their
 * family alone.
 */
export function weaponMark(template: string): string | undefined {
	const w = PLAYER_WEAPONS[template];
	return [w?.manufacturer, w?.mark].filter(Boolean).join(' ') || undefined;
}
