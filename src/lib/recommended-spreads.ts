// Each weapon mark's recommended stat spreads: the max each stat should reach
// once the weapon is fully upgraded. Most weapons want a full split, with the
// stat that matters least (the "dump") at 60 and the rest at 80, but some want
// something else, such as the Plasma Gun Mk II at 68/72/80/80/80. Marks of one
// weapon can differ (the Antax Mk V Combat Axe dumps Cleave Targets, the other
// Combat Axes Mobility), so every mark has its own. Marks can be switched
// freely, so a weapon matches if it fits the spreads of any of its marks.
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
 * The marks a weapon can be switched between: those of its pattern (such as
 * `combataxe_p1` for `combataxe_p1_m2`) and family. The family matters too, as
 * a pattern can hold separate weapons: `ogryn_thumper_p1` is the Kickback,
 * Rumbler and Thugshot, each with its own blessings and no other marks.
 */
const weaponKey = (template: string) => `${template.replace(/_m\d+$/, '')}|${PLAYER_WEAPONS[template]?.family}`;

const MARKS_BY_WEAPON: Record<string, string[]> = {};
for (const template of Object.keys(PLAYER_WEAPONS)) (MARKS_BY_WEAPON[weaponKey(template)] ??= []).push(template);

/** Every mark a weapon can be switched to, its own first. */
export const sameWeaponMarks = (template: string): string[] => [
	template,
	...(MARKS_BY_WEAPON[weaponKey(template)] ?? []).filter((t) => t !== template)
];

/**
 * A weapon's spread once switched to another mark, as the game does it
 * (InventoryWeaponMarksView._generate_preview_mark_item): each value stays with
 * the stat of the same name, and values whose stat the mark lacks go to the
 * mark's stats that are left over. The game pairs those in no set order, which
 * only matters when two or more are left over (Pickaxe Mk II to Mk III); here
 * they go in the game's stat order.
 */
export function spreadAsMark(spread: StatSpread[], template: string): StatSpread[] | undefined {
	const stats = PLAYER_WEAPONS[template]?.stats;
	if (!stats || Object.keys(stats).length !== spread.length) return undefined;
	const names = Object.values(stats);
	const leftover = spread.filter((s) => !names.includes(s.name));
	return Object.entries(stats).map(([id, name]) => {
		const from = spread.find((s) => s.name === name) ?? leftover.shift()!;
		return { ...from, id, name };
	});
}

const matchesOwnSpreads = (template: string, spread: StatSpread[]) =>
	(RECOMMENDED_SPREADS[template] ?? []).some(
		(recommended) =>
			spread.length === recommended.length &&
			recommended.every((r) => spread.find((s) => s.id === r.id)?.max === r.max)
	);

/**
 * Whether a weapon tops out at a full split with Mobility dumped, or at exactly
 * one of the recommended spreads of any mark it can be switched to.
 */
export function matchesRecommendedSpread(template: string, spread: StatSpread[]): boolean {
	if (dumpStat(spread)?.name === ALWAYS_RECOMMENDED_DUMP) return true;
	return sameWeaponMarks(template).some((mark) => {
		const asMark = mark === template ? spread : spreadAsMark(spread, mark);
		return asMark !== undefined && matchesOwnSpreads(mark, asMark);
	});
}
