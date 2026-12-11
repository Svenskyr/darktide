// Each weapon mark's recommended stat spreads: the max each stat should reach
// once the weapon is fully upgraded. Most weapons want a full split, with the
// stat that matters least (the "dump") at 60 and the rest at 80, but some want
// something else, such as the Plasma Gun Mk II at 68/72/80/80/80. Marks of one
// weapon can differ (the Antax Mk V Combat Axe dumps Cleave Targets, the other
// Combat Axes Mobility), so every mark has its own.
//
// The spreads are in data/weapons.ts. Most are from the Steam guide "Hammer of
// the Emperor" (REFERENCES/), which gives "60% X, 80% everything else" per
// weapon or per mark. Where it offers two ("mobility or cleave targets"), the
// first was used. Some of its mark names are newer than ours; they were matched
// by weapon and mark order. It predates patch 1.14.0, so the Sisters Novitiate
// weapons have none from it.

import { WEAPONS, type Weapon } from './data/weapons.js';
import { DUMP_MAX, STAT_CAP, dumpStat, type StatSpread } from './weapon-stats.js';

/**
 * Most weapons want Mobility dumped, so a full split with Mobility at 60 always
 * counts as recommended, whatever the mark's own recommendations are (or if it has none).
 */
export const ALWAYS_RECOMMENDED_DUMP = 'Mobility';

export interface RecommendedStat {
	/** Stat id, such as `lasgun_p2_m2_dps_stat`. */
	id: string;
	name: string;
	/** What it should top out at once the weapon is fully upgraded. */
	max: number;
}

const PLAYER_WEAPONS: Record<string, Weapon> = WEAPONS;

/**
 * Each mark's recommended spreads, preferred first, each with every one of its
 * stats in the game's order. Empty for a mark with none.
 */
export const RECOMMENDED_SPREADS: Record<string, RecommendedStat[][]> = Object.fromEntries(
	Object.entries(PLAYER_WEAPONS).map(([template, w]) => [
		template,
		w.recommended.map((maxes) =>
			Object.entries(w.stats).map(([id, name]) => ({ id, name, max: maxes[name] ?? STAT_CAP }))
		)
	])
);

/** A weapon template's preferred recommended spread, if it has one. */
export const recommendedSpread = (template: string): RecommendedStat[] | undefined =>
	RECOMMENDED_SPREADS[template]?.[0];

/** A weapon template's recommended dump stat, if its preferred spread is a full split. */
export function recommendedDump(template: string): string | undefined {
	const spread = recommendedSpread(template);
	const low = spread?.filter((s) => s.max !== STAT_CAP) ?? [];
	return low.length === 1 && low[0].max === DUMP_MAX ? low[0].name : undefined;
}

/**
 * Whether a weapon tops out at exactly one of its mark's recommended spreads,
 * or at a full split with Mobility dumped.
 */
export function matchesRecommendedSpread(template: string, spread: StatSpread[]): boolean {
	if (dumpStat(spread)?.name === ALWAYS_RECOMMENDED_DUMP) return true;
	return (RECOMMENDED_SPREADS[template] ?? []).some(
		(recommended) =>
			spread.length === recommended.length &&
			recommended.every((r) => spread.find((s) => s.id === r.id)?.max === r.max)
	);
}
