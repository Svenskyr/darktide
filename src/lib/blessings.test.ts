// Checks src/lib/data/blessings.json (from scripts/blessings.ts) against
// blessings whose values are well known, at rank I and rank IV.

import { expect, test } from 'bun:test';
import data from './data/blessings.json';

type Rank = Record<string, unknown> & {
	stats?: Record<string, number>;
	conditionalStats?: Record<string, number>;
	procStats?: Record<string, number>;
	maxStacks?: number;
	targetStacks?: number | number[];
};
interface Buff {
	name: string;
	role: 'self' | 'child' | 'internal' | 'target';
	keywords?: string[];
	stepRange?: { min: number; max: number };
	ranks: Rank[];
}
interface Blessing {
	family: string;
	name?: string;
	formatValues?: Record<string, (string | null)[]>;
	buffs: Buff[];
}

const blessings = data.blessings as Record<string, Blessing>;
const blessing = (id: string) => blessings[`weapon_trait_bespoke_${id}`];
const buff = (b: Blessing, role: Buff['role']) => b.buffs.find((x) => x.role === role)!;

test('every kept blessing has four ranks on every buff', () => {
	for (const [id, b] of Object.entries(blessings))
		for (const x of b.buffs) expect(x.ranks.length, `${id} ${x.name}`).toBe(4);
});

test('Decimator: the rank override reaches the child buff that carries the stat', () => {
	const b = blessing('combataxe_p1_chained_hits_increases_power');
	expect(b.name).toBe('Decimator');
	const child = buff(b, 'child');
	expect(child.ranks[0].conditionalStats).toEqual({ melee_power_level_modifier: 0.02 });
	expect(child.ranks[3].conditionalStats).toEqual({ melee_power_level_modifier: 0.05 });
	expect(child.ranks[3].maxStacks).toBe(10);
	expect(b.formatValues?.power_level).toEqual(['+2%', '+3%', '+4%', '+5%']);
});

test('Brutal Momentum: weakspot damage by rank, and infinite cleave', () => {
	const self = buff(blessing('combataxe_p1_infinite_melee_cleave_on_weakspot_kill'), 'self');
	expect(self.ranks[0].conditionalStats).toEqual({ melee_weakspot_damage: 0.075 });
	expect(self.ranks[3].conditionalStats).toEqual({ melee_weakspot_damage: 0.15 });
	expect(self.keywords).toContain('melee_infinite_cleave_on_headshot');
});

test('Thunderous: more brittleness stacks per hit by rank, fixed stats per stack', () => {
	const b = blessing('combataxe_p1_targets_receive_rending_debuff');
	expect(buff(b, 'self').ranks.map((r) => r.targetStacks)).toEqual([1, 2, 3, 4]);
	const debuff = buff(b, 'target');
	expect(debuff.name).toBe('rending_debuff');
	expect(debuff.ranks[0].stats).toEqual({ rending_multiplier: 0.025 });
	expect(debuff.ranks[0].maxStacks).toBe(16);
});

test('All or Nothing: per-step power times the step range gives the quoted bonus', () => {
	const b = blessing('combataxe_p1_power_bonus_scaled_on_stamina');
	const self = buff(b, 'self');
	expect(self.stepRange).toEqual({ min: 0, max: 5 });
	const atMax = self.ranks.map((r) => Math.round(r.conditionalStats!.melee_power_level_modifier * self.stepRange!.max * 100));
	expect(atMax.map((v) => `+${v}%`)).toEqual(b.formatValues!.power_level as string[]);
});

test('blessings with no damage effect, and damage over time ones, are left out', () => {
	expect(blessing('autogun_p1_reload_speed_on_slide')).toBeUndefined();
	expect(blessing('shotgun_p1_bleed_on_crit')).toBeUndefined();
});
