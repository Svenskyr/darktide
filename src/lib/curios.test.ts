import { expect, test } from 'bun:test';
import { curioBlessingEffect, curioPowerLevel } from './curios.js';

const id = (name: string) => `content/items/traits/gadget_inate_trait/trait_inate_gadget_${name}`;

test('Health lerps from 5% to 25% Max Health', () => {
	expect(curioBlessingEffect({ id: id('health'), rarity: 4, value: 0.65 })).toBe('+18% Max Health');
	expect(curioBlessingEffect({ id: id('health'), rarity: 3, value: 0.8 })).toBe('+21% Max Health');
	expect(curioBlessingEffect({ id: id('health'), rarity: 4, value: 1 })).toBe('+25% Max Health');
});

test('Toughness, Stamina and Wounds', () => {
	expect(curioBlessingEffect({ id: id('toughness'), rarity: 4, value: 1 })).toBe('+20% Toughness');
	expect(curioBlessingEffect({ id: id('stamina'), rarity: 4, value: 0.8 })).toBe('+3 Max Stamina');
	expect(curioBlessingEffect({ id: id('stamina'), rarity: 4, value: 0.5 })).toBe('+2 Max Stamina');
	expect(curioBlessingEffect({ id: id('health_segment'), rarity: 4, value: null })).toBe('+1 Wound');
});

test('unknown blessings and missing values have no effect text', () => {
	expect(curioBlessingEffect({ id: 'content/items/traits/other', rarity: 4, value: 0.5 })).toBeNull();
	expect(curioBlessingEffect({ id: id('health'), rarity: 4, value: null })).toBeNull();
});

test('Power Level comes from the base item level', () => {
	expect(curioPowerLevel(65)).toBe(350);
	expect(curioPowerLevel(80)).toBe(430);
	expect(curioPowerLevel(92)).toBe(500);
	expect(curioPowerLevel(null)).toBeNull();
});
