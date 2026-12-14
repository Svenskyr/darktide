import { expect, test } from 'bun:test';
import {
	RECOMMENDED_SPREADS,
	matchesRecommendedSpread,
	recommendedDump,
	recommendedSpread,
	sameWeaponMarks,
	spreadAsMark
} from './recommended-spreads.js';
import { statName, statSpread, weaponStatIds } from './weapon-stats.js';

test('every mark has its spreads, with all of its stats in order', () => {
	// The data itself is checked in weapons.test.ts.
	for (const [template, spreads] of Object.entries(RECOMMENDED_SPREADS)) {
		for (const spread of spreads) expect(spread.map((s) => s.id), template).toEqual(weaponStatIds(template)!);
	}
});

test('dumps are the full splits', () => {
	expect(recommendedDump('combataxe_p1_m2')).toBe('Cleave Targets');
	expect(recommendedDump('shotgun_p3_m1')).toBeUndefined(); // no recommendation
	expect(recommendedDump('plasmagun_p1_m1')).toBeUndefined(); // a custom spread
	expect(recommendedSpread('plasmagun_p1_m1')!.map((s) => [s.name, s.max])).toEqual([
		['Damage', 80],
		['Stopping Power', 80],
		['Thermal Resistance', 68],
		['Charge Rate', 72],
		['Ammo', 80]
	]);
});

test('matching a weapon against its recommended spread', () => {
	const template = 'plasmagun_p1_m1';
	const ids = weaponStatIds(template)!;
	const weapon = (...values: number[]) => statSpread(values.map((v, i) => ({ id: ids[i], value: v / 100 })));
	const custom = weapon(80, 80, 68, 72, 80);
	expect(custom.map((s) => s.max)).toEqual([80, 80, 68, 72, 80]);
	expect(matchesRecommendedSpread(template, custom)).toBe(true);
	// Thermal Resistance at 60 is the other mark's recommendation, so it counts too.
	expect(matchesRecommendedSpread(template, weapon(80, 80, 60, 80, 80))).toBe(true);
	expect(matchesRecommendedSpread(template, weapon(60, 80, 80, 80, 80))).toBe(false);
	expect(matchesRecommendedSpread('combatsword_p3_m1', weapon(80, 80, 60, 80, 80))).toBe(false);
});

test('a Mobility dump is always recommended', () => {
	const weapon = (template: string, ...values: number[]) =>
		statSpread(weaponStatIds(template)!.map((id, i) => ({ id, value: values[i] / 100 })));
	// No recommendation of its own; Mobility is its last stat.
	expect(matchesRecommendedSpread('shotgun_p3_m1', weapon('shotgun_p3_m1', 80, 80, 80, 80, 60))).toBe(true);
	// Recommends dumping Cleave Targets, but Mobility will do too.
	const axe = 'combataxe_p1_m2';
	const names = weaponStatIds(axe)!.map(statName);
	const dumping = (stat: string) => weapon(axe, ...names.map((n) => (n === stat ? 60 : 80)));
	expect(matchesRecommendedSpread(axe, dumping('Mobility'))).toBe(true);
	expect(matchesRecommendedSpread(axe, dumping('Cleave Targets'))).toBe(true);
	expect(matchesRecommendedSpread(axe, dumping(names.find((n) => n !== 'Mobility' && n !== 'Cleave Targets')!))).toBe(false);
});

test("any mark's recommended spread counts, since marks can be switched", () => {
	const weapon = (template: string, values: Record<string, number>) =>
		statSpread(weaponStatIds(template)!.map((id) => ({ id, value: (values[statName(id)] ?? 80) / 100 })));
	// Mk I recommends a Mobility dump only; Mk V (combataxe_p1_m2) recommends dumping
	// Cleave Targets, which a Mk I's Finesse becomes when switched to it.
	expect(sameWeaponMarks('combataxe_p1_m1')).toEqual(['combataxe_p1_m1', 'combataxe_p1_m2', 'combataxe_p1_m3']);
	const finesseDumped = weapon('combataxe_p1_m1', { Finesse: 60 });
	expect(spreadAsMark(finesseDumped, 'combataxe_p1_m2')!.find((s) => s.max === 60)!.name).toBe('Cleave Targets');
	expect(matchesRecommendedSpread('combataxe_p1_m1', finesseDumped)).toBe(true);
	expect(matchesRecommendedSpread('combataxe_p1_m1', weapon('combataxe_p1_m1', { Damage: 60 }))).toBe(false);
	// One pattern, three weapons (Kickback, Rumbler, Thugshot), none with other marks.
	for (const t of ['ogryn_thumper_p1_m1', 'ogryn_thumper_p1_m2', 'ogryn_thumper_p1_m3']) expect(sameWeaponMarks(t)).toEqual([t]);
});
