// Checks buffs.ts: which buffs apply by themselves, which wait on the user,
// and the stat tables a build folds into, against talents, blessings and
// perks whose values are well known.

import { describe, expect, test } from 'bun:test';
import {
	BLESSINGS,
	archetypeTalents,
	buildOptions,
	markBlessings,
	resolveBuild,
	slotPerks,
	talentGroups,
	talentMaxPoints
} from './buffs.js';

const option = (options: ReturnType<typeof buildOptions>['options'], buff: string) => options.find((o) => o.buff === buff)!;

describe('talents', () => {
	test('a base stat node applies by itself, once per time it is taken', () => {
		const talents = { base_melee_damage_node_buff_medium_1: 2 };
		const o = option(buildOptions({ talents }).options, 'player_melee_damage_node_buff_medium_1');
		expect(o.always).toBe(true);
		expect(o.toggle).toBe(false);
		expect(resolveBuild({ talents }).stats.melee_damage).toBeCloseTo(1.2);
	});

	test("The Emperor's Fist waits on the user: +15% melee damage once active", () => {
		const talents = { adamant_first_melee_hit_increased_damage: 1 };
		const key = 'talent:adamant_first_melee_hit_increased_damage';
		expect(resolveBuild({ talents }).stats.melee_damage).toBeUndefined();
		expect(resolveBuild({ talents, buffs: { [key]: { active: true } } }).stats.melee_damage).toBeCloseTo(1.15);
	});

	test('Focus Target! puts a stacking damage taken debuff on the target', () => {
		const talents = { veteran_improved_tag: 1 };
		const o = option(buildOptions({ talents }).options, 'veteran_improved_tag_debuff');
		expect(o.target).toBe(true);
		const { stats, targetStats } = resolveBuild({ talents, buffs: { [o.key]: { stacks: 2 } } });
		expect(targetStats.damage_taken_multiplier).toBeCloseTo(1.05 ** 2);
		expect(stats.damage_taken_multiplier).toBeUndefined();
	});

	test('two talents reaching the same buff give one option', () => {
		const talents = { veteran_improved_tag: 1, veteran_improved_tag_more_damage: 1 };
		const keys = buildOptions({ talents }).options.map((o) => o.key);
		expect(keys.filter((k) => k === 'talent:veteran_improved_tag_debuff')).toHaveLength(1);
	});

	test('a modifier talent adds its part of a shared buff', () => {
		// Fanatic Rage's improved talent unlocks the conditional +10% crit chance.
		const base = option(buildOptions({ talents: { zealot_fanatic_rage: 1 } }).options, 'zealot_fanatic_rage_buff');
		const improved = option(
			buildOptions({ talents: { zealot_fanatic_rage: 1, zealot_fanatic_rage_improved: 1 } }).options,
			'zealot_fanatic_rage_buff'
		);
		expect(base.values.conditionalStats).toEqual({ critical_strike_chance: 0.1 });
		expect(improved.values.stats).toEqual({ critical_strike_chance: 0.15 });
	});

	test('lerped stats follow the lerp slider', () => {
		// Scrier's Gaze: +10% damage, and up to +30% more as Peril builds.
		const talents = { psyker_combat_ability_stance: 1 };
		const key = 'talent:psyker_overcharge_stance';
		const at = (lerp: number) => resolveBuild({ talents, buffs: { [key]: { active: true, lerp } } }).stats.damage;
		expect(at(0)).toBeCloseTo(1.1);
		expect(at(0.5)).toBeCloseTo(1.25);
		expect(at(1)).toBeCloseTo(1.4);
	});

	test('a talent that only allows flanking gives the keyword', () => {
		const { keywords, stats } = resolveBuild({ talents: { veteran_increased_damage_when_flanking: 1 } });
		expect(keywords.has('allow_flanking')).toBe(true);
		expect(stats.flanking_damage).toBeCloseTo(1.3);
	});

	test('attack speed and self damage taken are left out', () => {
		const keys = buildOptions({ talents: { broker_ability_punk_rage: 1 } }).options.map((o) => o.buff);
		expect(keys).toContain('broker_punk_rage_stance');
		expect(keys).not.toContain('broker_punk_rage_exhaustion');
		expect(keys).not.toContain('broker_punk_rage_improved_shout_debuff');
	});

	test('a base stat node is offered only on the trees it sits on', () => {
		const ids = (archetype: string) => archetypeTalents(archetype).map(([id]) => id);
		expect(ids('adamant')).toContain('base_ranged_damage_node_buff_medium_1');
		expect(ids('veteran')).not.toContain('base_ranged_damage_node_buff_medium_1');
		expect(talentMaxPoints('base_ranged_damage_node_buff_medium_1', 'adamant')).toBe(1);
		expect(talentMaxPoints('base_ranged_damage_node_buff_medium_1', 'veteran')).toBe(0);
	});

	test('modifiers sit under the talent they modify, sorted within each level', () => {
		const groups = talentGroups('broker', ['ability', 'ability_choice']);
		const rampage = groups.find((g) => g.id === 'broker_ability_punk_rage')!;
		expect(rampage.modifiers.map(([, t]) => t.name)).toEqual(['Channelled Aggression', 'Pulverising Strikes']);
		// Channelled Aggression is not a group of its own.
		expect(groups.some((g) => g.id === 'broker_ability_punk_rage_sub_1')).toBe(false);
		expect(groups.map((g) => g.name)).toEqual([...groups.map((g) => g.name)].sort((a, b) => a.localeCompare(b)));
	});

	test('a parent with no damage buffs still heads its modifiers', () => {
		const whip = talentGroups('dauntless', ['ability', 'ability_choice']).find((g) => g.id === 'dauntless_ability_whip')!;
		expect(whip.talent).toBeUndefined();
		expect(whip.name).toBe('Neural Whip');
		expect(whip.modifiers.map(([id]) => id)).toContain('dauntless_ability_whip_allies');
	});
});

describe('blessings', () => {
	test('Brittleness from the Bolter: 2.5% rending a stack on the target, up to 16', () => {
		const id = 'weapon_trait_bespoke_bolter_p1_targets_receive_rending_debuff';
		const o = option(buildOptions({ blessings: [{ id, rank: 4 }] }).options, 'rending_debuff');
		expect(o.target).toBe(true);
		expect(o.maxStacks).toBe(16);
		const { targetStats } = resolveBuild({ blessings: [{ id, rank: 4 }], buffs: { [o.key]: { stacks: 8 } } });
		expect(targetStats.rending_multiplier).toBeCloseTo(1.2);
	});

	test('the rank picks the values: +1% to +4% close damage a stack', () => {
		const id = 'weapon_trait_bespoke_arc_rifle_p1_consecutive_hits_increases_close_damage';
		const at = (rank: number) => {
			const { options } = buildOptions({ blessings: [{ id, rank }] });
			const o = options.find((x) => x.values.conditionalStats?.damage_near)!;
			return resolveBuild({ blessings: [{ id, rank }], buffs: { [o.key]: { active: true } } }).stats.damage_near;
		};
		expect(at(1)).toBeCloseTo(1.05);
		expect(at(4)).toBeCloseTo(1.2);
	});

	test('a weapon mark gets its family’s blessings', () => {
		const ids = markBlessings('bolter_p1_m1').map(([id]) => id);
		expect(ids).toContain('weapon_trait_bespoke_bolter_p1_targets_receive_rending_debuff');
		expect(ids.every((id) => BLESSINGS[id].family === 'bolter_p1')).toBe(true);
	});
});

describe('perks', () => {
	test('perks apply by themselves at their tier', () => {
		const { stats } = resolveBuild({
			perks: [
				{ id: 'weapon_trait_increase_damage', tier: 4 },
				{ id: 'weapon_trait_melee_common_wield_increased_super_armor_damage', tier: 4 }
			]
		});
		expect(stats.damage).toBeGreaterThan(1);
		expect(stats.super_armor_damage).toBeGreaterThan(1);
	});

	test('only damage perks are offered', () => {
		const names = slotPerks('melee').map(([, p]) => p.name);
		expect(names).toContain('Melee Damage');
		expect(names).not.toContain('Stamina');
	});
});
