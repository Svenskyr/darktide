import { expect, test } from 'bun:test';
import {
	addToChain,
	buildSelection,
	decodeState,
	defaultState,
	encodeState,
	pruneSetups,
	sanitizeState,
	setupOf,
	withArchetype,
	withMark,
	withSetup,
	type CalculatorState,
	type WeaponLoadout
} from './calculator-state.js';
import { TREE_ARCHETYPES } from './talent-tree.js';
import { canEquip } from './weapon-classes.js';
import { weaponStatIds } from './weapon-stats.js';

const withMelee = (s: CalculatorState, melee: Partial<WeaponLoadout>): CalculatorState => ({
	...s,
	weapons: { ...s.weapons, melee: { ...s.weapons.melee, ...melee } }
});
const DAMAGE = { id: 'weapon_trait_increase_damage', tier: 4 };
const RANGED_DAMAGE = { id: 'weapon_trait_ranged_increase_damage', tier: 4 };

test('weapon stats default to 80', () => {
	const s = defaultState();
	for (const w of [s.weapons.melee, s.weapons.ranged]) {
		expect(Object.values(w.stats).length).toBe(5);
		expect(Object.values(w.stats).every((v) => v === 80)).toBe(true);
	}
});

test('a state survives the URL', () => {
	const s: CalculatorState = {
		...withMelee(defaultState(), { perks: [{ id: 'weapon_trait_increase_damage', tier: 3 }] }),
		shown: 'ranged',
		archetype: 'veteran',
		// Veteran's first row, then the node under it.
		tree: ['ba8679cd', 'f607f1a6'],
		buffs: { 'talent:x': { active: true, stacks: 3, lerp: 0.5 } },
		difficulty: 'auric' as const,
		target: { stagger: 'heavy' as const, burning: false, bleeding: false, electrocuted: false, brittleness: 4 }
	};
	expect(decodeState(encodeState(s))).toEqual(s);
});

test('unknown ids are dropped and numbers clamped', () => {
	const s = sanitizeState({
		archetype: 'veteran',
		weapons: {
			melee: {
				weapon: 'combatsword_p1_m1',
				stats: { combatsword_p1_m1_dps_stat: 500 },
				perks: [RANGED_DAMAGE, { ...DAMAGE, tier: 9 }]
			},
			// A melee weapon in the ranged slot is replaced.
			ranged: { weapon: 'combatsword_p1_m1' }
		},
		shown: 'nope',
		// Unknown nodes are dropped; the rest load in the order given, linked or not.
		tree: ['f607f1a6', 'nope', 3, 'ffffffff', 'ba8679cd'],
		target: { brittleness: 40 }
	});
	expect(s.tree).toEqual(['f607f1a6', 'ba8679cd']);
	expect(s.weapons.melee.stats.combatsword_p1_m1_dps_stat).toBe(80);
	// A ranged perk on a melee weapon is dropped.
	expect(s.weapons.melee.perks).toEqual([DAMAGE]);
	expect(s.weapons.ranged.weapon).toBe('autogun_p1_m1');
	expect(s.shown).toBe('melee');
	expect(s.target.brittleness).toBe(16);
});

test('garbage decodes to the default', () => {
	expect(decodeState('%%%')).toEqual(defaultState());
	expect(decodeState(null)).toEqual(defaultState());
});

test('a one-weapon build from an old URL keeps its weapon, in its slot and shown', () => {
	const old = { archetype: 'ogryn', weapon: 'ogryn_thumper_p1_m1', stats: { [weaponStatIds('ogryn_thumper_p1_m1')![0]]: 60 }, perks: [RANGED_DAMAGE] };
	const s = sanitizeState(old);
	expect(s.shown).toBe('ranged');
	expect(s.weapons.ranged.weapon).toBe('ogryn_thumper_p1_m1');
	expect(Object.values(s.weapons.ranged.stats)[0]).toBe(60);
	expect(s.weapons.ranged.perks).toEqual([RANGED_DAMAGE]);
	expect(s.weapons.melee.weapon).toBe('ogryn_club_p2_m1');
	expect(sanitizeState({ weapon: 'combatsword_p1_m1' }).shown).toBe('melee');
});

test('switching weapon drops perks it cannot roll', () => {
	const w = { ...defaultState().weapons.melee, perks: [DAMAGE] };
	expect(withMark(w, 'combataxe_p1_m1').perks).toEqual([DAMAGE]);
	expect(withMark(w, 'lasgun_p1_m1').perks).toEqual([]);
	expect(Object.keys(withMark(w, 'lasgun_p1_m1').stats).every((id) => id.startsWith('lasgun_p1_m1'))).toBe(true);
});

test('switching class keeps weapons both can equip', () => {
	const d = defaultState();
	const s = { ...withMelee(d, { stats: { ...d.weapons.melee.stats, combatsword_p1_m1_dps_stat: 60 } }), tree: ['ba8679cd'] };
	expect(withArchetype(s, 'zealot')).toEqual({ ...s, archetype: 'zealot', tree: [] });
});

test("switching class swaps weapons it can't equip for ones in the same slot", () => {
	const { melee, ranged } = withArchetype(defaultState(), 'ogryn').weapons;
	expect(melee.weapon).toStartWith('ogryn_club_p2_');
	expect(Object.keys(melee.stats)).toEqual(weaponStatIds(melee.weapon)!);
	expect(ranged.weapon).toStartWith('ogryn_thumper_p1_');
	for (const a of TREE_ARCHETYPES)
		for (const w of Object.values(withArchetype(defaultState(), a).weapons)) expect(canEquip(a, w.weapon)).toBe(true);
});

test('only the shown weapon is in the setup', () => {
	const s = withMelee(defaultState(), { perks: [DAMAGE] });
	expect(buildSelection(setupOf(s)).perks).toEqual([DAMAGE]);
	const ranged = setupOf({ ...s, shown: 'ranged' });
	expect(ranged.weapon).toBe('lasgun_p1_m1');
	expect(ranged.perks).toEqual([]);
});

test("loading a hit's setup fills its weapon's slot and shows it", () => {
	const s = withMelee(defaultState(), { perks: [DAMAGE] });
	const setup = setupOf({ ...s, shown: 'ranged' });
	const later = { ...s, weapons: { ...s.weapons, ranged: withMark(s.weapons.ranged, 'autogun_p1_m1') } };
	expect(withSetup(later, setup)).toEqual({ ...s, shown: 'ranged' });
	// Another class's setup takes the other slot's weapon with it only if that class can equip it.
	const other = withSetup(withArchetype(s, 'ogryn'), setup);
	expect(other.archetype).toBe('veteran');
	expect(canEquip('veteran', other.weapons.melee.weapon)).toBe(true);
});

test('chain hits keep the setup they were added with, each setup stored once', () => {
	let s = defaultState();
	s = addToChain(s, { action: 'action_left_light', zone: 'head', crit: false });
	s = addToChain(s, { action: 'action_left_heavy', zone: 'body', crit: true });
	expect(s.setups).toHaveLength(1);
	// Change the build: the next hit gets a setup of its own; earlier hits keep theirs.
	s = withMelee(s, { perks: [DAMAGE] });
	s = addToChain(s, { action: 'action_left_light', zone: 'head', crit: false });
	expect(s.setups).toHaveLength(2);
	expect(s.setups[0].perks).toEqual([]);
	expect(s.chain.map((e) => e.setup)).toEqual([0, 0, 1]);
	// So does the other weapon.
	s = addToChain({ ...s, shown: 'ranged' }, { action: 'action_shoot_hip', zone: 'head', crit: false });
	expect(s.setups.map((x) => x.weapon)).toEqual(['combatsword_p1_m1', 'combatsword_p1_m1', 'lasgun_p1_m1']);
	expect(decodeState(encodeState(s))).toEqual(s);
});

test('removing hits drops setups nothing uses', () => {
	let s = defaultState();
	s = addToChain(s, { action: 'action_left_light', zone: 'head', crit: false });
	s = withMelee(s, { perks: [DAMAGE] });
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
	expect(buildSelection(setupOf(s)).talents).toEqual({ veteran_elite_kills_replenish_toughness: 1, veteran_combat_ability_stance: 1 });
});
