// Checks the hand-edited data/weapons.ts against the game data.

import { expect, test } from 'bun:test';
import { WEAPONS, type Weapon } from './data/weapons.js';
import { DUMP_MAX, STAT_CAP, WEAPON_TEMPLATES, statName, weaponFamily, weaponMark, weaponStatIds } from './weapon-stats.js';

const weapons: [string, Weapon][] = Object.entries(WEAPONS);

/** Marks in the game's scripts that players can't get, commented out in data/weapons.ts. */
const UNIMPLEMENTED = new Set([
	'combatsword_p4_m2',
	'cryptic_transonic_claw',
	'missile_launcher',
	'needlepistol_p1_m3',
	'ogryn_powermaul_p1_m2',
	'shotgun_p3_m1',
	'transonic_knife_p1_m1',
	'transonic_sword_p1_m1'
]);

test('every implemented player weapon is listed, and nothing else', () => {
	const players = WEAPON_TEMPLATES.filter((t) => !t.startsWith('high_bot') && !UNIMPLEMENTED.has(t));
	expect(Object.keys(WEAPONS).sort()).toEqual(players.sort());
});

test('stats are the game’s, in its order', () => {
	for (const [template, w] of weapons) {
		expect(Object.keys(w.stats), template).toEqual(weaponStatIds(template)!);
		for (const [id, name] of Object.entries(w.stats)) expect(name, `${template} ${id}`).toBe(statName(id));
	}
});

test('every recommended stat is a stat of its mark', () => {
	// A misspelt name would otherwise fall back to the cap without complaint.
	for (const [template, w] of weapons) {
		const names = Object.values(w.stats);
		for (const r of w.recommended) for (const stat of Object.keys(r)) expect(names, template).toContain(stat);
	}
});

test('every recommended spread is one a fully upgraded weapon can reach', () => {
	for (const [template, w] of weapons) {
		for (const r of w.recommended) {
			const maxes = Object.values(w.stats).map((name) => r[name] ?? STAT_CAP);
			expect(maxes.reduce((a, b) => a + b, 0), template).toBe(4 * STAT_CAP + DUMP_MAX);
			// Stats at the cap are left out, so a listed one is below it.
			for (const v of Object.values(r)) expect(v, template).toBeLessThan(STAT_CAP);
		}
	}
});

test('names are trimmed', () => {
	for (const [template, w] of weapons) {
		for (const v of [w.family, w.manufacturer, w.mark]) if (v !== undefined) expect(v, template).toBe(v.trim());
		expect(w.family, template).not.toBe('');
	}
});

test('families and marks', () => {
	expect(weaponFamily('lasgun_p1_m1')).toBe('Infantry Lasgun');
	expect(weaponMark('lasgun_p1_m1')).toBe('Kantrael Mk VII');
	expect(weaponFamily('high_bot_lasgun_killshot')).toBe('Infantry Lasgun'); // from the game data
});
