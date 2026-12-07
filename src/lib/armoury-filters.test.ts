import { expect, test } from 'bun:test';
import type { Offer } from './armoury.js';
import { emptyFilters, offerMatches, openMaxRange, preferredSplit, type Filters, type WeaponFilters } from './armoury-filters.js';
import { CURIO_BLESSINGS } from './curios.js';
import { recommendedDump } from './recommended-spreads.js';
import { statName, statSpread, weaponStatIds } from './weapon-stats.js';

const [health, toughness] = CURIO_BLESSINGS;
const template = 'lasgun_p2_m2';
const ids = weaponStatIds(template)!;

const offer = (o: Partial<Offer>): Offer => ({
	id: '1',
	itemId: `content/items/weapons/player/ranged/${template}`,
	template,
	slot: 'ranged',
	price: 100,
	currency: 'credits',
	rarity: 4,
	itemLevel: null,
	baseItemLevel: null,
	traits: [],
	perks: [],
	stats: [],
	purchased: false,
	...o
});
const curio = (blessing: string, value: number) =>
	offer({ slot: 'curio', template: 'curio', traits: [{ id: blessing, rarity: 4, value }] });
const weapon = (...values: number[]) => offer({ stats: values.map((v, i) => ({ id: ids[i], value: v / 100 })) });
const filters = (f: Partial<Filters>) => ({ ...emptyFilters(), ...f });
const weapons = (w: Partial<WeaponFilters>) => filters({ weapons: { ...emptyFilters().weapons, ...w } });

test('no rules lets everything through', () => {
	expect(offerMatches(curio(health.id, 0), emptyFilters())).toBe(true);
	expect(offerMatches(weapon(10, 10, 10, 10, 10), emptyFilters())).toBe(true);
});

test('curio rules are minimums, and any rule will do', () => {
	const f = filters({
		curios: [
			{ id: 'a', blessing: health.id, min: 21 },
			{ id: 'b', blessing: toughness.id, min: 17 }
		]
	});
	expect(offerMatches(curio(health.id, 0.8), f)).toBe(true); // +21%
	expect(offerMatches(curio(health.id, 0.65), f)).toBe(false); // +18%
	expect(offerMatches(curio(toughness.id, 0.8), f)).toBe(true); // +17%
	// Curio rules leave weapons alone.
	expect(offerMatches(weapon(10, 10, 10, 10, 10), f)).toBe(true);
});

test('dump stats', () => {
	const dumpLast = weapon(75, 75, 75, 75, 20);
	const even = weapon(70, 65, 60, 55, 50);
	expect(offerMatches(dumpLast, weapons({ any: true }))).toBe(true);
	expect(offerMatches(even, weapons({ any: true }))).toBe(false);

	expect(offerMatches(dumpLast, weapons({ dumps: [statName(ids[4])] }))).toBe(true);
	expect(offerMatches(dumpLast, weapons({ dumps: [statName(ids[0])] }))).toBe(false);
	expect(offerMatches(dumpLast, weapons({ dumps: [statName(ids[0]), statName(ids[4])] }))).toBe(true);
});

test('recommended dump stats', () => {
	// The Lucius Mk II Helbore Lasgun dumps Stability, its second stat.
	expect(recommendedDump(template)).toBe(statName(ids[1]));
	expect(offerMatches(weapon(75, 20, 75, 75, 75), weapons({ recommended: true }))).toBe(true);
	expect(offerMatches(weapon(75, 75, 75, 75, 20), weapons({ recommended: true }))).toBe(false);
});

test('preferred splits', () => {
	const max = Object.fromEntries(ids.map((id) => [id, openMaxRange()]));
	max[ids[4]] = [60, 60];
	const w = weapons({ spreads: [{ id: 'a', weapon: template, max }] }).weapons;
	const spread = (o: Offer) => statSpread(o.stats);
	const recommended = weapon(75, 20, 75, 75, 75);
	const custom = weapon(75, 75, 75, 75, 20);
	expect(preferredSplit(recommended, spread(recommended), w)).toBe(true);
	// Custom spreads count even with Custom unticked.
	expect(preferredSplit(custom, spread(custom), w)).toBe(true);
	const neither = weapon(20, 75, 75, 75, 75);
	expect(preferredSplit(neither, spread(neither), w)).toBe(false);
});

test('custom spreads check each max', () => {
	const max = Object.fromEntries(ids.map((id) => [id, openMaxRange()]));
	// A 72/68 split on the last two stats.
	max[ids[3]] = [72, 72];
	max[ids[4]] = [68, 68];
	const f = weapons({ custom: true, spreads: [{ id: 'a', weapon: template, max }] });
	expect(offerMatches(weapon(80, 80, 80, 47, 43), f)).toBe(true);
	expect(offerMatches(weapon(75, 75, 75, 75, 20), f)).toBe(false);
	// Switched off, the spreads are kept but don't filter.
	expect(offerMatches(weapon(75, 75, 75, 75, 20), { ...f, weapons: { ...f.weapons, custom: false } })).toBe(true);
	// A spread for one weapon skips the others.
	expect(offerMatches(offer({ template: 'plasmagun_p1_m1', stats: weapon(80, 80, 80, 47, 43).stats }), f)).toBe(false);
});
