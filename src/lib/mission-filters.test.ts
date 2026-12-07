import { describe, expect, test } from 'bun:test';
import type { RawMission } from '../../workers/board/src/index.js';
import { cycleOption, emptyFilters, filterOptions, matches } from './mission-filters.js';
import { difficulty } from './missions.js';

const NOW = 1_800_000_000_000;

function mission(overrides: Partial<RawMission> = {}): RawMission {
	return {
		id: 'm',
		map: 'cm_habs',
		circumstance: 'default',
		challenge: 4,
		resistance: 3,
		credits: 0,
		xp: 0,
		extraRewards: {},
		start: String(NOW - 60_000),
		expiry: String(NOW + 60_000),
		...overrides
	};
}

// "Hi-Intensity" + "Shock Troop"
const hiShock = mission({ circumstance: 'waves_of_specials_more_resistance_01' });
const hi = mission({ circumstance: 'more_resistance_01' });
const plain = mission();

test('difficulty names, with Auric for Damnation at the highest resistance', () => {
	expect(difficulty(mission({ challenge: 4 }))).toBe('Heresy');
	expect(difficulty(mission({ challenge: 5, resistance: 4 }))).toBe('Damnation');
	expect(difficulty(mission({ challenge: 5, resistance: 5 }))).toBe('Auric');
});

test('no filters let everything through', () => {
	expect([hiShock, hi, plain].every((m) => matches(m, emptyFilters(), NOW))).toBe(true);
});

describe('one group', () => {
	test('included options are alternatives', () => {
		const f = emptyFilters();
		f.options.difficulty = { Heresy: 'include', Damnation: 'include' };
		expect(matches(mission({ challenge: 4 }), f, NOW)).toBe(true);
		expect(matches(mission({ challenge: 5 }), f, NOW)).toBe(true);
		expect(matches(mission({ challenge: 3 }), f, NOW)).toBe(false);
	});
	test('an excluded option hides its missions', () => {
		const f = emptyFilters();
		f.options.modifier = { 'Shock Troop': 'exclude' };
		expect(matches(hiShock, f, NOW)).toBe(false);
		expect(matches(hi, f, NOW)).toBe(true);
	});
	test('modifiers need all included options, or any of them', () => {
		const f = emptyFilters();
		f.options.modifier = { 'Hi-Intensity': 'include', 'Shock Troop': 'include' };
		expect(matches(hiShock, f, NOW)).toBe(true);
		expect(matches(hi, f, NOW)).toBe(false);
		f.modifierMode = 'any';
		expect(matches(hi, f, NOW)).toBe(true);
		expect(matches(plain, f, NOW)).toBe(false);
	});
	test('missions without modifiers can be picked out', () => {
		const f = emptyFilters();
		f.options.modifier = { None: 'include' };
		expect(matches(plain, f, NOW)).toBe(true);
		expect(matches(hi, f, NOW)).toBe(false);
	});
});

test('groups combine', () => {
	const f = emptyFilters();
	f.options.status = { active: 'include' };
	f.options.map = { cm_habs: 'include' };
	expect(matches(plain, f, NOW)).toBe(true);
	expect(matches(mission({ expiry: String(NOW - 1) }), f, NOW)).toBe(false);
	expect(matches(mission({ map: 'cm_raid' }), f, NOW)).toBe(false);
});

test('cycling goes ignored, included, excluded, ignored', () => {
	const f = emptyFilters();
	cycleOption(f, 'map', 'cm_habs');
	expect(f.options.map.cm_habs).toBe('include');
	cycleOption(f, 'map', 'cm_habs');
	expect(f.options.map.cm_habs).toBe('exclude');
	cycleOption(f, 'map', 'cm_habs');
	expect(f.options.map).toEqual({});
});

test('options count the board and keep saved ones that left it', () => {
	const f = emptyFilters();
	f.options.map = { cm_raid: 'exclude' };
	const maps = filterOptions([plain, hi], f, NOW).find((g) => g.group === 'map')!.options;
	expect(maps.map((o) => [o.label, o.count, o.state])).toEqual([
		['Hab Dreyko', 2, undefined],
		['Warren 6-19', 0, 'exclude']
	]);
});
