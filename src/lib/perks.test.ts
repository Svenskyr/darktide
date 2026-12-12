import { expect, test } from 'bun:test';
import data from './data/perks.json';
import talents from './data/talents.json';

const perks: Record<string, (typeof data.perks)[keyof typeof data.perks]> = data.perks;

test('armour perks go 10/15/20/25% on melee and ranged', () => {
	// weapon_perks_melee.lua and weapon_perks_ranged.lua, buffs[...][1..4].stat_buffs.
	const carapace = perks.weapon_trait_melee_common_wield_increased_super_armor_damage;
	expect(carapace.name).toBe('Damage (Carapace Armoured Enemies)');
	expect(carapace.tiers.map((t) => (t.stats as Record<string, number>).super_armor_damage)).toEqual([
		0.1, 0.15, 0.2, 0.25
	]);
	const flak = perks.weapon_trait_ranged_common_wield_increased_armored_damage;
	expect(flak.slot).toBe('ranged');
	expect((flak.tiers[3].stats as Record<string, number>).armored_damage).toBe(0.25);
	expect(flak.tiers[3].value).toBe('+25%');
});

test('tiers override the buff template, not its defaults', () => {
	// The ranged Infested perk's template says 0.5; its tiers say 0.1-0.25.
	const infested = perks.weapon_trait_ranged_common_wield_increased_disgustingly_resilient_damage;
	expect((infested.tiers[3].stats as Record<string, number>).disgustingly_resilient_damage).toBe(0.25);
});

test('cost perks show as the reduction the game prints', () => {
	const block = perks.weapon_trait_reduced_block_cost;
	expect(block.affectsDamage).toBe(false);
	expect((block.tiers[0].stats as Record<string, number>).block_cost_multiplier).toBe(0.95);
	expect(block.tiers[0].value).toBe('+5%');
	expect(data.statTypes.block_cost_multiplier).toBe('multiplicative_multiplier');
});

test('stats shared with talents combine the same way', () => {
	const talentTypes: Record<string, string | null> = talents.statTypes;
	const perkTypes: Record<string, string | null> = data.statTypes;
	for (const [stat, type] of Object.entries(perkTypes))
		if (stat in talentTypes) expect([stat, talentTypes[stat]]).toEqual([stat, type]);
	expect(perkTypes.critical_strike_chance).toBe('value');
	expect(perkTypes.damage_vs_elites).toBe('additive_multiplier');
});
