import { expect, test } from 'bun:test';
import { CURIO_BLESSINGS, curioBlessingEffect, curioPowerLevel, isTopCurio } from './curios.js';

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

test('top curios: power 410+ with +21% Health, +17% Toughness or +3 Stamina', () => {
	const [health, toughness, stamina, wounds] = CURIO_BLESSINGS.map((b) => b.id);
	const b = (id: string, value: number) => [{ id, rarity: 4, value }];
	expect(isTopCurio(410, b(health, 0.8))).toBe(true); // +21%
	expect(isTopCurio(410, b(toughness, 0.8))).toBe(true); // +17%
	expect(isTopCurio(410, b(stamina, 1))).toBe(true); // +3
	expect(isTopCurio(410, b(health, 0.75))).toBe(false); // +20%
	expect(isTopCurio(400, b(health, 0.8))).toBe(false);
	expect(isTopCurio(null, b(health, 0.8))).toBe(false);
	expect(isTopCurio(500, b(wounds, 1))).toBe(false);
});
