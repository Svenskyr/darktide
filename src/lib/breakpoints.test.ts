// Checks breakpoints.ts: that it lists a weapon's attacks, and that build
// buffs and target debuffs reach the damage maths. The maths itself is
// checked against the game in damage.test.ts.

import { describe, expect, test } from 'bun:test';
import { attackCritChance, attackHit, chainDamage, hitZone, profileSummary, weaponAttackList } from './breakpoints.js';
import { CRIT_SCALED_BUFFS, resolveBuild } from './buffs.js';
import { ENEMIES } from './enemies.js';
import { weaponStatIds } from './weapon-stats.js';

const at80 = (mark: string) => (weaponStatIds(mark) ?? []).map((id) => ({ id, value: 0.8 }));
const sword = () => weaponAttackList('combatsword_p1_m1', at80('combatsword_p1_m1'));

describe('weaponAttackList', () => {
	test('labels a melee chain by group, numbered', () => {
		expect(sword().map((a) => a.label)).toEqual(['Light 1', 'Light 2', 'Light 3', 'Heavy 1', 'Heavy 2', 'Special']);
	});

	test('pushes and alternate chains only on request', () => {
		const all = weaponAttackList('combatsword_p1_m1', at80('combatsword_p1_m1'), { other: true });
		expect(all.some((a) => a.group === 'other')).toBe(true);
		// Pushes are a kind the calculator doesn't handle.
		expect(all.some((a) => a.kind === 'push')).toBe(false);
	});

	test('a ranged weapon’s fire is ranged, and a shotgun’s per pellet', () => {
		const [hip] = weaponAttackList('lasgun_p1_m1', at80('lasgun_p1_m1'));
		expect(hip.attackType).toBe('ranged');
		expect(hip.label).toBe('Primary');
		expect(weaponAttackList('shotgun_p1_m1', at80('shotgun_p1_m1'))[0].pellets).toBe(true);
	});

	test('higher stats move the profile', () => {
		const low = weaponAttackList('combatsword_p1_m1', at80('combatsword_p1_m1').map((s) => ({ ...s, value: 0 })))[0];
		const high = sword()[0];
		const hit = (a: typeof low) => attackHit(a, { enemy: ENEMIES.chaos_poxwalker, zone: 'body', difficulty: 'damnation' })!;
		expect(hit(high).result.damage).toBeGreaterThan(hit(low).result.damage);
	});
});

describe('profileSummary', () => {
	test('a ranged profile with dropoff has near and far modifiers', () => {
		const [hip] = weaponAttackList('lasgun_p1_m1', at80('lasgun_p1_m1'));
		const s = profileSummary(hip);
		expect(s.ranges).toBeDefined();
		expect(s.adm.armored.far).toBeDefined();
	});

	test('a melee profile has no far modifiers', () => {
		const s = profileSummary(sword()[0]);
		expect(s.adm.armored.far).toBeUndefined();
		expect(s.cleave.attack).toBeGreaterThan(0);
	});
});

describe('attackHit', () => {
	const light = () => sword()[0];

	test('body hits land on the torso, head hits on the head', () => {
		expect(hitZone(ENEMIES.renegade_executor, 'body')).toBe('torso');
		expect(hitZone(ENEMIES.renegade_executor, 'head')).toBe('head');
	});

	test('a Rager’s torso is Carapace', () => {
		const hit = attackHit(light(), { enemy: ENEMIES.renegade_berzerker, zone: 'body', difficulty: 'damnation' })!;
		expect(hit.result.armorType).toBe('super_armor');
	});

	test('a perk raises damage', () => {
		const build = resolveBuild({ perks: [{ id: 'weapon_trait_increase_damage', tier: 4 }] });
		const opts = { enemy: ENEMIES.chaos_poxwalker, zone: 'body', difficulty: 'damnation' } as const;
		const base = attackHit(light(), opts)!.result.damage;
		expect(attackHit(light(), { ...opts, build })!.result.damage).toBeGreaterThan(base);
	});

	test('Brittleness on the target raises damage through Flak', () => {
		const opts = { enemy: ENEMIES.renegade_gunner, zone: 'body', difficulty: 'damnation' } as const;
		const base = attackHit(light(), opts)!;
		const brittle = attackHit(light(), { ...opts, brittleness: 8 })!;
		expect(base.result.armorType).toBe('armored');
		expect(brittle.result.damage).toBeGreaterThan(base.result.damage);
	});

	test('hits to kill come from health on the difficulty', () => {
		const hit = attackHit(light(), { enemy: ENEMIES.chaos_poxwalker, zone: 'head', difficulty: 'damnation' })!;
		expect(hit.hits).toBe(Math.ceil(hit.health / hit.result.damage));
	});
});

describe('chainDamage', () => {
	const light = () => sword()[0];
	const heavy = () => sword()[3];

	test('adds hits up until one kills, and stops there', () => {
		const enemy = ENEMIES.renegade_rifleman;
		const one = attackHit(light(), { enemy, zone: 'head', difficulty: 'damnation' })!;
		const n = one.hits;
		const hits = Array.from({ length: n + 2 }, () => ({ attack: light(), zone: 'head' as const, crit: false, build: {} }));
		const r = chainDamage(hits, enemy, 'damnation');
		expect(r.killedAt).toBe(n);
		expect(r.steps).toHaveLength(n);
		expect(r.steps.at(-1)!.health).toBe(0);
		expect(r.total).toBe(r.maxHealth);
	});

	test('a chain short of a kill leaves health', () => {
		const r = chainDamage([{ attack: light(), zone: 'body', crit: false, build: {} }], ENEMIES.renegade_executor, 'damnation');
		expect(r.killedAt).toBeUndefined();
		expect(r.steps[0].health).toBeCloseTo(r.maxHealth - r.steps[0].damage!);
	});

	test('mixes attacks, zones and crits', () => {
		const enemy = ENEMIES.renegade_gunner;
		const r = chainDamage(
			[
				{ attack: heavy(), zone: 'head', crit: true, build: {} },
				{ attack: light(), zone: 'body', crit: false, build: {} }
			],
			enemy,
			'damnation'
		);
		const first = attackHit(heavy(), { enemy, zone: 'head', difficulty: 'damnation', crit: true })!;
		expect(r.steps[0].damage).toBeCloseTo(first.result.damage);
	});

	test('damage vs healthy only counts while the enemy is above 75% health', () => {
		// A big damage_vs_healthy bonus: the first hit gets it, later hits below 75% don't.
		const build = { stats: { damage_vs_healthy: 2 } };
		const hit = { attack: light(), zone: 'body' as const, crit: false, build };
		const r = chainDamage(Array(6).fill(hit), ENEMIES.renegade_rifleman, 'damnation');
		const healthyAt = r.steps.map((_, i) => (i === 0 ? r.maxHealth : r.steps[i - 1].health) / r.maxHealth > 0.75);
		expect(healthyAt).toContain(true);
		expect(healthyAt).toContain(false);
		for (const [i, step] of r.steps.entries())
			expect(step.damage!).toBeCloseTo(healthyAt[i] ? r.steps[0].damage! : r.steps[0].damage! / 2);
	});
});

describe('crit chance', () => {
	const first = (mark: string) => weaponAttackList(mark, at80(mark))[0];
	const chance = (mark: string, archetype: string, talents: Record<string, number> = {}, buffs = {}) =>
		attackCritChance(first(mark), resolveBuild({ archetype, talents, buffs })).chance;

	test('starts at the class base', () => {
		expect(chance('combatsword_p1_m1', 'veteran')).toBeCloseTo(0.1);
		expect(chance('combatsword_p1_m1', 'ogryn')).toBeCloseTo(0.025);
	});

	test('adds talent crit chance', () => {
		expect(chance('combatsword_p1_m1', 'broker', { base_crit_chance_node_buff_low_1: 1 })).toBeCloseTo(0.15);
	});

	test("adds the action's own bonus, lerped by the crit stat where it has one", () => {
		// Knives: a flat +15% (ninja_crit_bump).
		expect(chance('combatknife_p1_m1', 'veteran')).toBeCloseTo(0.25);
		// Revolvers: 5% to 25% by the crit stat; 80% gives 21%.
		expect(chance('stubrevolver_p1_m1', 'veteran')).toBeCloseTo(0.31);
		// Autoguns lose 2%.
		expect(chance('autogun_p1_m1', 'veteran')).toBeCloseTo(0.08);
	});

	test('guaranteed and prevented crits by keyword', () => {
		expect(attackCritChance(sword()[0], { keywords: new Set(['guaranteed_melee_critical_strike']) })).toEqual({ chance: 1, forced: 'guaranteed' });
		expect(attackCritChance(sword()[0], { keywords: new Set(['guaranteed_ranged_critical_strike']) }).forced).toBeUndefined();
		expect(attackCritChance(sword()[0], { keywords: new Set(['prevent_critical_strike']) }).chance).toBe(0);
	});

	test('shows in the profile summary', () => {
		expect(profileSummary(sword()[0], resolveBuild({ archetype: 'zealot' })).critChance.chance).toBeCloseTo(0.05);
	});
});

describe('Channelled Devastation', () => {
	const melee = (mark: string, talents: Record<string, number>) =>
		attackHit(weaponAttackList(mark, at80(mark))[0], {
			enemy: ENEMIES.chaos_poxwalker,
			zone: 'body',
			difficulty: 'damnation',
			build: resolveBuild({ archetype: 'broker', talents })
		})!.result;
	const CD = 'broker_passive_crit_grants_damage';

	test('gives +0.5% melee damage per 1% crit chance', () => {
		// 10% base: 10 stacks, +5%.
		expect(melee('combatsword_p1_m1', { [CD]: 1 }).terms.melee_damage).toBeCloseTo(0.05);
		// And the crit node: 15%, +7.5%.
		expect(melee('combatsword_p1_m1', { [CD]: 1, base_crit_chance_node_buff_low_1: 1 }).terms.melee_damage).toBeCloseTo(0.075);
		// A knife's +15%: 25%, +12.5%.
		expect(melee('combatknife_p1_m1', { [CD]: 1 }).terms.melee_damage).toBeCloseTo(0.125);
	});

	test('stops at 30 stacks', () => {
		const build = { baseCritChance: 0.5, critScaled: [CRIT_SCALED_BUFFS[CD]] };
		const r = attackHit(sword()[0], { enemy: ENEMIES.chaos_poxwalker, zone: 'body', difficulty: 'damnation', build })!.result;
		expect(r.terms.melee_damage).toBeCloseTo(0.15);
	});

	test('raises damage, and does nothing without the talent', () => {
		expect(melee('combatsword_p1_m1', {}).terms.melee_damage).toBeUndefined();
		expect(melee('combatsword_p1_m1', { [CD]: 1 }).damage).toBeGreaterThan(melee('combatsword_p1_m1', {}).damage);
	});
});

describe('Hyper-Critical', () => {
	const HC = { broker_passive_melee_crit_instakill: 1 };
	const build = resolveBuild({ archetype: 'broker', talents: HC });
	const plain = resolveBuild({ archetype: 'broker' });
	const hit = (enemy: keyof typeof ENEMIES, b = build, crit = true, attack = sword()[0]) =>
		attackHit(attack, { enemy: ENEMIES[enemy], zone: 'body', difficulty: 'damnation', crit, build: b })!;

	test('is always on, as a keyword', () => {
		expect(build.keywords.has('melee_crit_instakill')).toBe(true);
		expect(build.options.find((o) => o.buff === 'broker_passive_melee_crit_instakill')?.always).toBe(true);
	});

	test('saves hits on melee crits against human-sized enemies', () => {
		// The same damage either way; the kill comes a hit sooner.
		const withIt = hit('renegade_executor');
		const without = hit('renegade_executor', plain);
		expect(withIt.result.damage).toBeCloseTo(without.result.damage);
		expect(withIt.instakill).toBe(true);
		expect(withIt.hits).toBeLessThan(without.hits);
		// Health after the second-last hit is under twice the damage.
		const d = withIt.result.damage;
		expect(withIt.health - (withIt.hits - 1) * d).toBeLessThan(2 * d);
	});

	test('turns a two-hit crit into a one-hit kill when it does over half', () => {
		// A Devil's Claw light crit: about 215 of a Poxwalker's 375.
		expect(hit('chaos_poxwalker', plain).hits).toBe(2);
		expect(hit('chaos_poxwalker').hits).toBe(1);
	});

	test('needs a crit, a melee attack and a human-sized non-captain', () => {
		expect(hit('renegade_executor', build, false).instakill).toBeUndefined();
		const [lasgun] = weaponAttackList('lasgun_p1_m1', at80('lasgun_p1_m1'));
		expect(hit('renegade_executor', build, true, lasgun).instakill).toBeUndefined();
		for (const enemy of ['chaos_ogryn_executor', 'chaos_ogryn_houndmaster', 'chaos_spawn', 'renegade_captain', 'renegade_twin_captain'] as const)
			expect(hit(enemy).instakill).toBeUndefined();
	});

	test('kills mid-chain once a crit leaves less health than it did', () => {
		const attack = sword()[0];
		const steps = (b: typeof build) =>
			chainDamage(
				Array.from({ length: 12 }, () => ({ attack, zone: 'body' as const, crit: true, build: b })),
				ENEMIES.cultist_berzerker,
				'damnation'
			);
		const withIt = steps(build);
		const without = steps(plain);
		expect(withIt.killedAt).toBe(hit('cultist_berzerker').hits);
		expect(withIt.killedAt!).toBeLessThan(without.killedAt!);
		expect(withIt.steps[withIt.killedAt! - 1].instakill).toBe(true);
	});
});
