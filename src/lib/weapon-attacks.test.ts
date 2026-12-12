// Checks the weapon attack data against itself and the hand-edited weapon
// list, and the maths in weapon-attacks.ts against the game's own code
// (weapon-attacks.fixture.json, from scripts/weapon-attacks-fixture.lua).

import { describe, expect, test } from 'bun:test';
import { WEAPONS } from './data/weapons.js';
import fixture from './weapon-attacks.fixture.json';
import {
	ATTACK_MARKS,
	SOURCE,
	armorDamageModifier,
	attackProfile,
	boostCurveMultiplier,
	damageProfile,
	explosionTemplate,
	lerpValues,
	profileLerpValues,
	resolveAttacks,
	resolveProfile,
	statTweakTemplate,
	targetSettings,
	weaponAttacks,
	type DamageArmorType,
	type PowerType
} from './weapon-attacks.js';

const marks = Object.keys(WEAPONS);

test('every mark in the weapon list has attack data, and nothing else', () => {
	expect(ATTACK_MARKS.sort()).toEqual(marks.sort());
});

test('every mark has attacks, and the stats page’s attacks lead', () => {
	for (const mark of marks) {
		const { attacks } = weaponAttacks(mark)!;
		expect(attacks.length, mark).toBeGreaterThan(0);
		const groups = attacks.map((a) => a.group);
		// "other" only after the page's own groups.
		expect(groups.slice(groups.indexOf('other')).every((g) => g === 'other') || !groups.includes('other'), mark).toBe(true);
	}
});

/** Melee marks without separate light and heavy attacks. */
const NO_LIGHT_HEAVY = new Set([
	// A combat ability (registered under combat_abilities): one sticky attack
	// and stabs, not a light and heavy chain.
	'cryptic_transonic_claw'
]);

test('melee marks have light and heavy attacks', () => {
	for (const mark of marks) {
		const w = weaponAttacks(mark)!;
		if (w.ranged || NO_LIGHT_HEAVY.has(mark)) continue;
		const groups = new Set(w.attacks.map((a) => a.group));
		expect(groups.has('primary') && groups.has('secondary'), mark).toBe(true);
	}
});

test('every attack has a profile, and every profile and explosion named exists', () => {
	for (const mark of marks) {
		const w = weaponAttacks(mark)!;
		for (const attack of w.attacks) {
			const profile = attackProfile(w, attack);
			expect(profile && damageProfile(profile), `${mark} ${attack.action}`).toBeTruthy();
		}
		for (const [name, action] of Object.entries(w.actions)) {
			for (const p of action.profiles) expect(damageProfile(p.profile), `${mark} ${name} ${p.path}`).toBeTruthy();
			for (const e of action.explosions ?? []) {
				const template = explosionTemplate(e.template);
				expect(template, `${mark} ${name} ${e.path}`).toBeTruthy();
				for (const key of ['close_damage_profile', 'damage_profile'] as const) {
					const p = template![key];
					if (p) expect(damageProfile(p), `${e.template} ${key}`).toBeTruthy();
				}
			}
		}
	}
});

test('stat tweaks are for the mark’s own stats and actions, and their templates exist', () => {
	for (const mark of marks) {
		const w = weaponAttacks(mark)!;
		for (const [stat, byType] of Object.entries(w.stats)) {
			expect(Object.keys(WEAPONS[mark as keyof typeof WEAPONS].stats), mark).toContain(stat);
			for (const [type, byAction] of Object.entries(byType)) {
				for (const [action, tweaks] of Object.entries(byAction)) {
					expect(w.actions[action], `${mark} ${stat} ${action}`).toBeDefined();
					for (const name of [...tweaks.templates, ...Object.values(tweaks.overrides ?? {}).flat()])
						expect(statTweakTemplate(type as 'damage' | 'explosion', name), name).toBeDefined();
				}
			}
		}
	}
});

test('a resolved profile has no [min, max] pairs left', () => {
	const pairs = (v: unknown): boolean =>
		Array.isArray(v)
			? v.length === 2 && v.every((x) => typeof x === 'number')
			: !!v && typeof v === 'object' && Object.values(v).some(pairs);
	for (const mark of marks) {
		for (const attack of resolveAttacks(mark, [])) {
			const { targets, ...rest } = attack.profile;
			// Boost curves are lists of points, not pairs; leave them out.
			const withoutCurves = Object.values(targets).map(({ boost_curve: _, ...t }) => t);
			expect(pairs(rest) || pairs(withoutCurves), `${mark} ${attack.action}`).toBe(false);
		}
	}
});

test('stats move values: a higher Damage stat gives more attack power', () => {
	const stat = 'combatsword_p1_m1_dps_stat';
	const power = (value: number) => {
		const [light] = resolveAttacks('combatsword_p1_m1', [{ id: stat, value }]);
		return targetSettings(light.profile, 1)!.power_distribution!.attack!;
	};
	// light_combatsword_linesman: [80, 130], Damage moves it 0.25 to 0.75 of the way.
	expect(power(0)).toBeCloseTo(80 + 50 * 0.25);
	expect(power(1)).toBeCloseTo(80 + 50 * 0.75);
});

// Values the game's own code gives for a sample of marks; see
// scripts/weapon-attacks-fixture.lua.
interface FixtureTarget {
	power: Partial<Record<PowerType, number>>;
	finesse: number;
	armor: Record<PowerType, Record<DamageArmorType, [number, number, number, number]>>;
}
interface FixtureProfile {
	ranges?: [number, number];
	charged?: boolean;
	targets: Record<string, FixtureTarget>;
}
const FIXTURE = fixture as unknown as {
	source: string;
	marks: Record<string, { stats: Record<string, number>; attacks: Record<string, Record<string, FixtureProfile>> }>;
};

describe('matches the game’s own code', () => {
	test('fixture is from the same game version as the data', () => {
		expect(FIXTURE.source).toBe(SOURCE);
	});

	for (const [mark, { stats, attacks }] of Object.entries(FIXTURE.marks)) {
		test(mark, () => {
			const lerps = lerpValues(mark, Object.entries(stats).map(([id, value]) => ({ id, value })));
			for (const [action, byProfile] of Object.entries(attacks)) {
				for (const [name, expected] of Object.entries(byProfile)) {
					const where = `${mark} ${action} ${name}`;
					const profile = resolveProfile(damageProfile(name)!, profileLerpValues(lerps[action], name));
					if (expected.ranges) {
						expect(profile.ranges!.min, `${where} ranges`).toBeCloseTo(expected.ranges[0], 9);
						expect(profile.ranges!.max, `${where} ranges`).toBeCloseTo(expected.ranges[1], 9);
					}
					for (const [index, t] of Object.entries(expected.targets)) {
						const target = targetSettings(profile, Number(index))!;
						const at = `${where} target ${index}`;
						const pd = target.power_distribution ?? profile.power_distribution;
						for (const [type, value] of Object.entries(t.power)) expect(pd?.[type as PowerType], `${at} ${type} power`).toBeCloseTo(value, 9);
						expect(boostCurveMultiplier(target, 'boost_curve_multiplier_finesse'), `${at} finesse`).toBeCloseTo(t.finesse, 9);
						for (const [type, byArmor] of Object.entries(t.armor)) {
							for (const [armor, [close, far, critClose, critFar]] of Object.entries(byArmor)) {
								const mod = (critical: boolean, dropoff: number) =>
									armorDamageModifier(type as PowerType, profile, target, armor as DamageArmorType, {
										critical,
										dropoff,
										chargeLevel: expected.charged ? 1 : undefined
									});
								const label = `${at} ${type} ${armor}`;
								expect(mod(false, 0), label).toBeCloseTo(close, 9);
								expect(mod(false, 1), `${label} far`).toBeCloseTo(far, 9);
								expect(mod(true, 0), `${label} crit`).toBeCloseTo(critClose, 9);
								expect(mod(true, 1), `${label} crit far`).toBeCloseTo(critFar, 9);
							}
						}
					}
				}
			}
		});
	}
});
