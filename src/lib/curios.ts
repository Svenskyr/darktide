// What a curio's numbers come out as in game. The armoury sends a curio
// blessing as an id plus a `value` from 0 to 1, and the curio's base rating;
// the game turns those into "+21% Max Health" and "Power Level 430".
//
// The ranges and formulas come from the game's scripts (REFERENCES/Darktide-Source-Code):
//   scripts/settings/buff/gadget_buff_templates.lua   blessing ranges
//   scripts/utilities/trait_value_parser.lua          stepped values
//   scripts/utilities/items.lua (expertise_level)     power level

import type { Blessing } from './armoury.js';

const INNATE = 'content/items/traits/gadget_inate_trait/trait_inate_gadget_';

type Effect =
	/** A percentage lerped between min and max, rounded to 2 decimal places as the game does. */
	| { kind: 'percent'; min: number; max: number }
	/** One of a few steps, picked by rounding the lerp over the step indices. */
	| { kind: 'stepped'; steps: number[] }
	/** The same whatever the value. */
	| { kind: 'fixed'; amount: number };

export interface CurioBlessing {
	id: string;
	/** The blessing's name, such as "Health". */
	name: string;
	/** What the amount adds, such as "Max Health". */
	label: string;
	/** Whether the amount is a percentage. */
	percent: boolean;
	/** The smallest and largest amount the armoury offers. */
	range: [number, number];
	effect: Effect;
}

function blessing(suffix: string, name: string, label: string, effect: Effect, max: number): CurioBlessing {
	const min =
		effect.kind === 'percent'
			? Math.round(effect.min * 100)
			: effect.kind === 'stepped'
				? effect.steps[0]
				: effect.amount;
	const range: [number, number] = [min, max];
	return { id: INNATE + suffix, name, label, percent: effect.kind === 'percent', range, effect };
}

/** Every curio blessing, in the order the filters list them. */
export const CURIO_BLESSINGS: CurioBlessing[] = [
	blessing('health', 'Health', 'Max Health', { kind: 'percent', min: 0.05, max: 0.25 }, 21),
	blessing('toughness', 'Toughness', 'Toughness', { kind: 'percent', min: 0.05, max: 0.2 }, 17),
	blessing('stamina', 'Stamina', 'Max Stamina', { kind: 'stepped', steps: [1, 2, 3] }, 3),
	blessing('health_segment', 'Wounds', 'Wound', { kind: 'fixed', amount: 1 }, 1)
];

const BY_ID = new Map(CURIO_BLESSINGS.map((b) => [b.id, b]));
export const curioBlessing = (id: string) => BY_ID.get(id);

const lerp = (a: number, b: number, t: number) => a * (1 - t) + b * t;

/** How much a curio blessing adds (21 for "+21% Max Health"), or null if we can't tell. */
export function curioBlessingAmount(b: Blessing): number | null {
	const effect = BY_ID.get(b.id)?.effect;
	if (!effect) return null;
	if (effect.kind === 'fixed') return effect.amount;
	if (b.value === null) return null;
	const t = Math.min(1, Math.max(0, b.value));
	if (effect.kind === 'stepped') return effect.steps[Math.round(lerp(1, effect.steps.length, t)) - 1];
	return Math.round(lerp(effect.min, effect.max, t) * 100);
}

/** An amount worded as the game does, such as "+21% Max Health". */
export function formatCurioAmount(blessing: CurioBlessing, amount: number): string {
	return `+${amount}${blessing.percent ? '%' : ''} ${blessing.label}`;
}

/** A curio blessing's effect as the game words it, or null if we don't know it. */
export function curioBlessingEffect(b: Blessing): string | null {
	const known = BY_ID.get(b.id);
	const amount = curioBlessingAmount(b);
	return known && amount !== null ? formatCurioAmount(known, amount) : null;
}

const MAX_CURIO_BASE_LEVEL = 92;
const MAX_POWER_LEVEL = 500;

/** A curio's Power Level as shown in game, from its base item level. */
export function curioPowerLevel(baseItemLevel: number | null): number | null {
	if (baseItemLevel === null) return null;
	// floor(base / 92 * 300 / 6) * 10 in the game; 300 / 6 * 10 is 500.
	return Math.floor((baseItemLevel / MAX_CURIO_BASE_LEVEL) * (MAX_POWER_LEVEL / 10)) * 10;
}

/** Curios at this power or more, with a top blessing, are highlighted. */
export const HIGH_POWER = 410;

/** Blessings worth highlighting at their top amount; Wounds is always +1, so it isn't one. */
const TOP_BLESSINGS = new Set(['health', 'toughness', 'stamina'].map((s) => INNATE + s));

/**
 * Whether a curio is one to grab: power HIGH_POWER or more with Health,
 * Toughness or Stamina at its top amount (+21%, +17%, +3).
 */
export function isTopCurio(power: number | null, blessings: Blessing[]): boolean {
	if (power === null || power < HIGH_POWER) return false;
	return blessings.some((b) => TOP_BLESSINGS.has(b.id) && curioBlessingAmount(b) === BY_ID.get(b.id)!.range[1]);
}
