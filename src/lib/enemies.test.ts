import { expect, test } from 'bun:test';
import {
	DIFFICULTIES,
	ENEMIES,
	enemyHealth,
	enemyHitMass,
	enemyName,
	maxHitDamage,
	weakspot,
	zoneArmor,
	zoneDamageMultiplier
} from './enemies.js';

const mauler = ENEMIES.renegade_executor;
const crusher = ENEMIES.chaos_ogryn_executor;

test('health goes by challenge, so Damnation and Auric match', () => {
	// renegade_executor = { 1250, 1500, 1875, 2775, 3700 } by challenge; Uprising is challenge 2.
	expect(enemyHealth(mauler, 'uprising')).toBe(1500);
	expect(enemyHealth(mauler, 'heresy')).toBe(2775);
	expect(enemyHealth(mauler, 'damnation')).toBe(3700);
	expect(enemyHealth(mauler, 'auric')).toBe(3700);
	expect(enemyHealth(crusher, 'damnation')).toBe(6500);
});

test('challenges past the table use its last entry', () => {
	expect(enemyHealth(mauler, 7)).toBe(3700);
	expect(enemyHealth(mauler, 1)).toBe(1250);
});

test('health steps are applied to base health', () => {
	// _horde_health_steps(150): x1, x1.25, x1.5, x2, x2.5.
	expect(enemyHealth(ENEMIES.chaos_poxwalker, 'uprising')).toBe(187.5);
	expect(enemyHealth(ENEMIES.chaos_poxwalker, 'damnation')).toBe(375);
});

test('hit mass can depend on challenge', () => {
	expect(enemyHitMass(mauler, 'damnation')).toBe(10);
	// renegade_gunner = { 5, 5, 5, 5, 5, 8 }: the 8 is past challenge 5.
	expect(enemyHitMass(ENEMIES.renegade_gunner, 'auric')).toBe(5);
	expect(enemyHitMass(ENEMIES.renegade_gunner, 6)).toBe(8);
});

test('hit zones can have their own armour', () => {
	expect(zoneArmor(mauler, 'torso')).toBe('armored');
	expect(zoneArmor(mauler, 'head')).toBe('super_armor');
	expect(zoneArmor(mauler, 'head', { attackType: 'impact' })).toBe('armored');
	expect(zoneArmor(ENEMIES.renegade_captain, 'head', { shieldUp: true })).toBe('void_shield');
	expect(zoneArmor(ENEMIES.renegade_captain, 'head')).toBe('armored');
});

test('hit zone damage multipliers fall back to default', () => {
	expect(zoneDamageMultiplier(mauler, 'lower_left_arm', 'ranged')).toBe(0.5);
	expect(zoneDamageMultiplier(mauler, 'lower_left_arm', 'melee')).toBe(1);
	// The Bulwark's shield takes nothing, from `default`, whatever the attack.
	expect(zoneDamageMultiplier(ENEMIES.chaos_ogryn_bulwark, 'shield', 'melee')).toBe(0);
	expect(zoneDamageMultiplier(ENEMIES.chaos_ogryn_bulwark, 'head', 'melee')).toBe(1);
});

test('weakspots and per-hit caps', () => {
	expect(weakspot(mauler, 'head')).toBe('headshot');
	expect(weakspot(mauler, 'torso')).toBeUndefined();
	expect(maxHitDamage(ENEMIES.renegade_twin_captain, 24000)).toBeCloseTo(4800);
	expect(maxHitDamage(mauler, 3700)).toBe(Infinity);
});

test('every enemy has health for every difficulty', () => {
	expect(DIFFICULTIES.map((d) => d.name)).toEqual(['uprising', 'malice', 'heresy', 'damnation', 'auric']);
	for (const enemy of Object.values(ENEMIES)) {
		for (const d of DIFFICULTIES) expect(enemyHealth(enemy, d.name)).toBeGreaterThan(0);
		expect(enemy.armor).toBeString();
	}
});

test('enemies have names', () => {
	expect(enemyName('renegade_executor')).toBe('Scab Mauler');
	expect(enemyName('renegade_wizard')).toBe('renegade_wizard');
});
