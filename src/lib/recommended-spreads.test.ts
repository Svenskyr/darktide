import { expect, test } from 'bun:test';
import {
	RECOMMENDED_SPREADS,
	matchesRecommendedSpread,
	recommendedDump,
	recommendedSpread
} from './recommended-spreads.js';
import { DUMP_MAX, STAT_CAP, WEAPON_TEMPLATES, statName, statSpread, weaponStatIds } from './weapon-stats.js';

test('every mark is listed', () => {
	const players = WEAPON_TEMPLATES.filter((t) => !t.startsWith('high_bot'));
	expect(Object.keys(RECOMMENDED_SPREADS).sort()).toEqual(players.sort());
});

test('every spread covers exactly its mark’s stats', () => {
	for (const [template, spread] of Object.entries(RECOMMENDED_SPREADS)) {
		if (spread === null) continue;
		expect(spread.map((s) => s.id), template).toEqual(weaponStatIds(template)!);
	}
});

test('every listed stat is a stat of its mark', async () => {
	// A misspelt name would otherwise fall back to the cap without complaint.
	const source = await Bun.file(new URL('./recommended-spreads.ts', import.meta.url)).text();
	for (const [, template, body] of source.matchAll(/^\t(\w+): (.+?),(?: \/\/.*)?$/gm)) {
		const names = (weaponStatIds(template) ?? []).map(statName);
		for (const [, stat] of body.matchAll(/'([^']+)'/g)) expect(names, template).toContain(stat);
	}
});

test('every spread is one a fully upgraded weapon can reach', () => {
	for (const [template, spread] of Object.entries(RECOMMENDED_SPREADS)) {
		if (spread === null) continue;
		expect(spread.reduce((sum, s) => sum + s.max, 0), template).toBe(4 * STAT_CAP + DUMP_MAX);
		for (const s of spread) expect(s.max, `${template} ${s.name}`).toBeLessThanOrEqual(STAT_CAP);
	}
});

test('dumps are the full splits', () => {
	expect(recommendedDump('combataxe_p1_m2')).toBe('Cleave Targets');
	expect(recommendedDump('combatsword_p3_m1')).toBeUndefined(); // no recommendation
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
	expect(matchesRecommendedSpread(template, weapon(80, 80, 60, 80, 80))).toBe(false);
	expect(matchesRecommendedSpread('combatsword_p3_m1', weapon(80, 80, 60, 80, 80))).toBe(false);
});

test('a Mobility dump is always recommended', () => {
	const weapon = (template: string, ...values: number[]) =>
		statSpread(weaponStatIds(template)!.map((id, i) => ({ id, value: values[i] / 100 })));
	// No recommendation of its own; Mobility is its last stat.
	expect(matchesRecommendedSpread('combatsword_p3_m1', weapon('combatsword_p3_m1', 80, 80, 80, 80, 60))).toBe(true);
	// Recommends dumping Cleave Targets, but Mobility will do too.
	const axe = 'combataxe_p1_m2';
	const names = weaponStatIds(axe)!.map(statName);
	const dumping = (stat: string) => weapon(axe, ...names.map((n) => (n === stat ? 60 : 80)));
	expect(matchesRecommendedSpread(axe, dumping('Mobility'))).toBe(true);
	expect(matchesRecommendedSpread(axe, dumping('Cleave Targets'))).toBe(true);
	expect(matchesRecommendedSpread(axe, dumping(names.find((n) => n !== 'Mobility' && n !== 'Cleave Targets')!))).toBe(false);
});
