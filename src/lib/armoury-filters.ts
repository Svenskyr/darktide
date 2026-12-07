// Filters for the armoury's offers. Only what can't change after purchase is
// filtered on: a curio's blessing, and how far a weapon's stats can be
// upgraded. Perks and weapon blessings can be swapped afterwards.
//
// An offer is shown when it matches any of its category's filters, or when the
// category has none.

import type { Offer } from './armoury.js';
import { curioBlessingAmount } from './curios.js';
import { matchesRecommendedSpread } from './recommended-spreads.js';
import { DUMP_MAX, STAT_CAP, dumpStat, statSpread, type StatSpread } from './weapon-stats.js';

/** A curio blessing at least this strong, such as Health at +21% or more. */
export interface CurioRule {
	id: string;
	blessing: string;
	min: number;
}

export type Range = [min: number, max: number];

/** One weapon with each stat's max in a range, keyed by stat id. */
export interface SpreadRule {
	id: string;
	weapon: string;
	max: Record<string, Range>;
}

/**
 * Weapons that top out at a full split (80/80/80/80/60) with an acceptable
 * stat at 60, plus custom spreads for weapons that want something else.
 */
export interface WeaponFilters {
	/** Each weapon's recommended spread, usually a full split with its recommended dump. */
	recommended: boolean;
	/** Any full split, whichever stat is at 60. */
	any: boolean;
	/** Stat names, such as "Defences", to accept as the dump. */
	dumps: string[];
	/** The custom spreads below. */
	custom: boolean;
	/** Preferred spreads for weapons that want something else, kept when switched off. */
	spreads: SpreadRule[];
}

export interface Filters {
	curios: CurioRule[];
	weapons: WeaponFilters;
}

const emptyWeaponFilters = (): WeaponFilters => ({ recommended: false, any: false, dumps: [], custom: false, spreads: [] });

export const emptyFilters = (): Filters => ({ curios: [], weapons: emptyWeaponFilters() });

export const ruleId = () => crypto.randomUUID();

/** A spread rule's starting range for a stat: anything a full split allows. */
export const openMaxRange = (): Range => [DUMP_MAX, STAT_CAP];

const inRange = (v: number, [lo, hi]: Range) => v >= lo && v <= hi;

export function curioRuleMatches(offer: Offer, rule: CurioRule): boolean {
	return offer.traits.some((t) => {
		if (t.id !== rule.blessing) return false;
		const amount = curioBlessingAmount(t);
		return amount !== null && amount >= rule.min;
	});
}

export function spreadRuleMatches(offer: Offer, spread: StatSpread[], rule: SpreadRule): boolean {
	return (
		rule.weapon === offer.template &&
		spread.every((s) => {
			const r = rule.max[s.id];
			return !r || inRange(s.max, r);
		})
	);
}

/** Whether any weapon filter is on. */
export const weaponFiltersActive = (w: WeaponFilters) =>
	w.recommended || w.any || w.dumps.length > 0 || (w.custom && w.spreads.length > 0);

export function weaponMatches(offer: Offer, w: WeaponFilters): boolean {
	const spread = statSpread(offer.stats);
	const dump = dumpStat(spread)?.name;
	if (dump !== undefined && (w.any || w.dumps.includes(dump))) return true;
	if (w.recommended && matchesRecommendedSpread(offer.template, spread)) return true;
	return w.custom && w.spreads.some((r) => spreadRuleMatches(offer, spread, r));
}

/**
 * Whether a weapon tops out at the split you'd want: its recommended spread, or
 * one of your custom spreads (whether or not they're switched on as a filter).
 */
export function preferredSplit(offer: Offer, spread: StatSpread[], w: WeaponFilters): boolean {
	if (matchesRecommendedSpread(offer.template, spread)) return true;
	return w.spreads.some((r) => spreadRuleMatches(offer, spread, r));
}

/** Whether the filters let an offer through. Offers other than weapons and curios always pass. */
export function offerMatches(offer: Offer, filters: Filters): boolean {
	if (offer.slot === 'curio') {
		return filters.curios.length === 0 || filters.curios.some((r) => curioRuleMatches(offer, r));
	}
	if (offer.slot === 'melee' || offer.slot === 'ranged') {
		return !weaponFiltersActive(filters.weapons) || weaponMatches(offer, filters.weapons);
	}
	return true;
}

// --- Saving. Filters live in localStorage and apply to every character. ---

const STORAGE_KEY = 'armoury-filters';

const isWeaponFilters = (w: unknown): w is WeaponFilters =>
	typeof w === 'object' &&
	w !== null &&
	Array.isArray((w as WeaponFilters).dumps) &&
	Array.isArray((w as WeaponFilters).spreads);

export function loadFilters(): Filters {
	try {
		const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
		if (saved && Array.isArray(saved.curios)) {
			// Weapon filters saved in an older shape are dropped; curio ones are kept.
			return { curios: saved.curios, weapons: isWeaponFilters(saved.weapons) ? { ...emptyWeaponFilters(), ...saved.weapons } : emptyWeaponFilters() };
		}
	} catch {
		// Unreadable filters are dropped rather than breaking the page.
	}
	return emptyFilters();
}

export function saveFilters(filters: Filters) {
	localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
}
