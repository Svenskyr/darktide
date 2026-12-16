import { expect, test } from 'bun:test';
import { CALCULATOR_MARKS } from './calculator-state.js';
import { TREE_ARCHETYPES } from './talent-tree.js';
import { canEquip } from './weapon-classes.js';

test('classes equip their own weapons, in every mark', () => {
	expect(canEquip('ogryn', 'ogryn_club_p1_m3')).toBe(true);
	expect(canEquip('veteran', 'ogryn_club_p1_m3')).toBe(false);
	// The unlock list names only m1 of the Combat Axe.
	expect(canEquip('veteran', 'combataxe_p1_m3')).toBe(true);
	expect(canEquip('ogryn', 'combataxe_p1_m1')).toBe(false);
	expect(canEquip('psyker', 'forcestaff_p1_m1')).toBe(true);
	expect(canEquip('zealot', 'forcestaff_p1_m1')).toBe(false);
});

test('some class can equip every weapon but ability weapons and unused templates', () => {
	const none = CALCULATOR_MARKS.filter((m) => !TREE_ARCHETYPES.some((a) => canEquip(a, m)));
	expect(none.sort()).toEqual(['cryptic_transonic_claw', 'missile_launcher', 'transonic_knife_p1_m1', 'transonic_sword_p1_m1']);
});
