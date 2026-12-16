import { expect, test } from 'bun:test';
import {
	addToChain,
	buildSelection,
	decodeState,
	defaultState,
	encodeState,
	pruneSetups,
	sanitizeState,
	withArchetype,
	withWeapon
} from './calculator-state.js';
import { weaponStatIds } from './weapon-stats.js';

test('weapon stats default to 80', () => {
	const s = defaultState();
	expect(Object.values(s.stats).length).toBe(5);
	expect(Object.values(s.stats).every((v) => v === 80)).toBe(true);
});

test('a state survives the URL', () => {
	const s = {
		...defaultState(),
		archetype: 'veteran',
		// Veteran's first row, then the node under it.
		tree: ['ba8679cd', 'f607f1a6'],
		perks: [{ id: 'weapon_trait_increase_damage', tier: 3 }],
		buffs: { 'talent:x': { active: true, stacks: 3, lerp: 0.5 } },
		difficulty: 'auric' as const,
		target: { stagger: 'heavy' as const, burning: false, bleeding: false, electrocuted: false, brittleness: 4 }
	};
	expect(decodeState(encodeState(s))).toEqual(s);
});

test('unknown ids are dropped and numbers clamped', () => {
	const s = sanitizeState({
		archetype: 'veteran',
		weapon: 'combatsword_p1_m1',
		// Unknown nodes are dropped; the rest load in the order given, linked or not.
		tree: ['f607f1a6', 'nope', 3, 'ffffffff', 'ba8679cd'],
		stats: { combatsword_p1_m1_dps_stat: 500 },
		perks: [{ id: 'weapon_trait_ranged_increase_damage', tier: 4 }, { id: 'weapon_trait_increase_damage', tier: 9 }],
		target: { brittleness: 40 }
	});
	expect(s.tree).toEqual(['f607f1a6', 'ba8679cd']);
	expect(s.stats.combatsword_p1_m1_dps_stat).toBe(80);
	// A ranged perk on a melee weapon is dropped.
	expect(s.perks).toEqual([{ id: 'weapon_trait_increase_damage', tier: 4 }]);
	expect(s.target.brittleness).toBe(16);
});

test('garbage decodes to the default', () => {
	expect(decodeState('%%%')).toEqual(defaultState());
	expect(decodeState(null)).toEqual(defaultState());
});

test('switching weapon drops perks it cannot roll', () => {
	const s = { ...defaultState(), perks: [{ id: 'weapon_trait_increase_damage', tier: 4 }] };
	expect(withWeapon(s, 'lasgun_p1_m1').perks).toEqual([]);
	expect(Object.keys(withWeapon(s, 'lasgun_p1_m1').stats).every((id) => id.startsWith('lasgun_p1_m1'))).toBe(true);
});

test('switching class keeps a weapon both can equip', () => {
	const s = { ...defaultState(), tree: ['ba8679cd'], stats: { ...defaultState().stats, combatsword_p1_m1_dps_stat: 60 } };
	expect(withArchetype(s, 'zealot')).toEqual({ ...s, archetype: 'zealot', tree: [] });
});

test("switching class swaps a weapon it can't equip for one in the same slot", () => {
	const melee = withArchetype(defaultState(), 'ogryn');
	expect(melee.weapon).toStartWith('ogryn_club_p2_');
	expect(Object.keys(melee.stats)).toEqual(weaponStatIds(melee.weapon)!);
	expect(withArchetype(withWeapon(defaultState(), 'lasgun_p1_m1'), 'ogryn').weapon).toStartWith('ogryn_thumper_p1_');
});

test('chain hits keep the setup they were added with, each setup stored once', () => {
	let s = defaultState();
	s = addToChain(s, { action: 'action_left_light', zone: 'head', crit: false });
	s = addToChain(s, { action: 'action_left_heavy', zone: 'body', crit: true });
	expect(s.setups).toHaveLength(1);
	// Change the build: the next hit gets a setup of its own; earlier hits keep theirs.
	s.perks = [{ id: 'weapon_trait_increase_damage', tier: 4 }];
	s = addToChain(s, { action: 'action_left_light', zone: 'head', crit: false });
	expect(s.setups).toHaveLength(2);
	expect(s.setups[0].perks).toEqual([]);
	expect(s.chain.map((e) => e.setup)).toEqual([0, 0, 1]);
	expect(decodeState(encodeState(s))).toEqual(s);
});

test('removing hits drops setups nothing uses', () => {
	let s = defaultState();
	s = addToChain(s, { action: 'action_left_light', zone: 'head', crit: false });
	s.perks = [{ id: 'weapon_trait_increase_damage', tier: 4 }];
	s = addToChain(s, { action: 'action_left_light', zone: 'head', crit: false });
	s = pruneSetups({ ...s, chain: s.chain.slice(1) });
	expect(s.setups).toHaveLength(1);
	expect(s.chain[0].setup).toBe(0);
	expect(s.setups[0].perks).toHaveLength(1);
});

test('chain hits with unknown attacks or setups are dropped', () => {
	const s = sanitizeState({
		setups: [{ weapon: 'combatsword_p1_m1' }],
		chain: [
			{ setup: 0, action: 'action_left_light', zone: 'head' },
			{ setup: 0, action: 'action_nope' },
			{ setup: 5, action: 'action_left_light' }
		]
	});
	expect(s.chain).toEqual([{ setup: 0, action: 'action_left_light', zone: 'head', crit: false }]);
});

test('the tree gives the build its talents', () => {
	const s = sanitizeState({ archetype: 'veteran', tree: ['ba8679cd'] });
	expect(buildSelection(s).talents).toEqual({ veteran_elite_kills_replenish_toughness: 1, veteran_combat_ability_stance: 1 });
});
