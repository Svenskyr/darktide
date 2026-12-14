import { expect, test } from 'bun:test';
import data from './data/stat-breakdown.json';
import { WEAPONS } from './data/weapons.js';
import { comparedValues, formatValue, hasLabel, label, lineLabel, lineValue, statBreakdown, type BreakdownLine, type StatBreakdownData } from './stat-breakdown.js';

const DATA = data as unknown as StatBreakdownData;
const lines = (mark: string, stat: string) => DATA.weapons[mark][stat];
const find = (mark: string, stat: string, name: string) => lines(mark, stat).find((l) => l.name === name)!;

test('every stat of every mark has a breakdown', () => {
	for (const [mark, weapon] of Object.entries(WEAPONS)) {
		for (const id of Object.keys(weapon.stats)) expect(DATA.weapons[mark]?.[id], `${mark}.${id}`).toBeDefined();
	}
});

test('every loc key the breakdown uses has English', () => {
	const unknown = new Set<string>();
	for (const stats of Object.values(DATA.weapons))
		for (const ls of Object.values(stats))
			for (const l of ls)
				for (const key of [l.groupPrefix, l.prefix, l.name, l.suffix, l.postfix])
					if (key && !hasLabel(key)) unknown.add(key);
	expect([...unknown]).toEqual([]);
	// A key not in the list still reads as words.
	expect(label('loc_weapon_stats_display_new_thing')).toBe('New Thing');
});

test('a lerped line reads between its values at 0 and 100', () => {
	// Autogun Damage: near damage vs unarmoured goes from 83.5% to 116.5%.
	const line = find('autogun_p1_m1', 'autogun_p1_m1_dps_stat', 'loc_weapon_stats_display_near_vs_unarmored');
	expect(lineValue(line, 0)).toBeCloseTo(0.835);
	expect(lineValue(line, 0.8)).toBeCloseTo(1.099);
	expect(formatValue(line, lineValue(line, 0.8))).toBe('109.9%');
	expect(lineLabel(line)).toBe('Damage vs Unarmoured (Near)');
});

test('rounded lines round after the lerp, as the game does', () => {
	// Clip size 25 to 40: 34 at 60, 37 at 80.
	const clip = find('autogun_p1_m1', 'autogun_p1_m1_ammo_stat', 'loc_weapon_stats_display_clip_size');
	expect(clip.rounding).toBe('floor');
	expect(lineValue(clip, 0.6)).toBe(34);
	expect(lineValue(clip, 0.8)).toBe(37);
});

test('normalized lines show the gain over stat 0', () => {
	const line: BreakdownLine = { name: 'x', displayType: 'multiplier', units: '%', signed: true, normalize: true, lerp: [1, 1.25] };
	expect(lineValue(line, 0)).toBe(1);
	// 2 - 1 / 1.25
	expect(formatValue(line, lineValue(line, 1))).toBe('+20%');
});

test('grouped lines read their sampled values', () => {
	// Stub revolver reload speed: a looped reload, worked out from both reload actions.
	const [line] = lines('stubrevolver_p1_m1', 'stubrevolver_reload_speed_stat');
	expect(line.values).toHaveLength(21);
	expect(lineValue(line, 0)).toBe(0);
	expect(lineValue(line, 0.6)).toBe(line.values![12]);
	expect(lineValue(line, 0.625)).toBeCloseTo((line.values![12] + line.values![13]) / 2);
	expect(formatValue(line, line.values![20])).toMatch(/^\+\d+(\.\d+)?%$/);
});

test('a stat breakdown gives the values at 60 and 80', () => {
	const rows = statBreakdown(DATA, 'autogun_p1_m1', 'autogun_p1_m1_ammo_stat');
	expect(rows.map((r) => r.label)).toEqual(['Clip Size', 'Reserve Ammo']);
	expect(rows[0]).toEqual({ label: 'Clip Size', compared: ['34', '37'] });
	expect(statBreakdown(DATA, 'no_such_mark', 'x')).toEqual([]);
});

test('the tooltip compares 60, the max if it is neither, and 80', () => {
	expect(comparedValues(60)).toEqual([60, 80]);
	expect(comparedValues(80)).toEqual([60, 80]);
	expect(comparedValues(72)).toEqual([60, 72, 80]);
	expect(comparedValues(54)).toEqual([60, 54, 80]);
	const rows = statBreakdown(DATA, 'autogun_p1_m1', 'autogun_p1_m1_ammo_stat', comparedValues(70));
	expect(rows[0].compared).toHaveLength(3);
	expect(rows[0].compared[0]).toBe('34');
	expect(rows[0].compared[2]).toBe('37');
});
