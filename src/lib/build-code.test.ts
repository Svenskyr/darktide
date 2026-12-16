import { describe, expect, test } from 'bun:test';
import { BLESSINGS, PERKS, TALENT_ARCHETYPES, archetypeTalents, buildOptions, markBlessings } from './buffs.js';
import { REGISTRY, WIDTHS, decodeBuild, encodeBuild, type CodeRegistry, type CodedBuild, type Loadout } from './build-code.js';
import { CALCULATOR_MARKS, defaultState } from './calculator-state.js';
import { buildCode, loadoutFromCode, loadoutOf, loadProfiles, saveProfile, saveProfiles, withLoadout } from './calculator-profiles.js';
import { TREE_ARCHETYPES, talentTree } from './talent-tree.js';
import { weaponStatIds } from './weapon-stats.js';

const dauntless = talentTree('dauntless')!;
const choiceNodes = dauntless.nodes.filter((n) => n.choices).map((n) => n.id);

const sample = (): Loadout => {
	const blessing = markBlessings('combatsword_p1_m1')[0][0];
	return {
		archetype: 'veteran',
		tree: ['ba8679cd', 'f607f1a6', 'f0744989'],
		weapon: 'combatsword_p1_m1',
		stats: {
			combatsword_p1_m1_dps_stat: 80,
			combatsword_p1_m1_cleave_damage_stat: 60,
			combatsword_p1_m1_finesse_stat: 75,
			combatsword_p1_m1_cleave_targets_stat: 0,
			combatsword_p1_m1_mobility_stat: 80
		},
		perks: [{ id: 'weapon_trait_increase_damage', tier: 3 }],
		blessings: [{ id: blessing, rank: 4 }]
	};
};

/** sample()'s code as version 1 wrote it, before codes held buffs. */
const V1_CODE = 'AWTAAAAAQAKAAAAAAQloPJYCggUjHg';

/** Tree order is the registry's after a round trip: compare as sets. */
const normal = (l: CodedBuild) => ({ ...l, tree: [...l.tree].sort() });

describe('registry', () => {
	test('holds everything the calculator offers', () => {
		expect(REGISTRY.archetypes).toEqual(expect.arrayContaining(TREE_ARCHETYPES));
		expect(REGISTRY.marks).toEqual(expect.arrayContaining(CALCULATOR_MARKS));
		expect(REGISTRY.perks).toEqual(expect.arrayContaining(Object.keys(PERKS)));
		expect(REGISTRY.blessings).toEqual(expect.arrayContaining(Object.keys(BLESSINGS)));
		for (const a of TREE_ARCHETYPES) {
			const ids = talentTree(a)!.nodes.filter((n) => n.type !== 'start').map((n) => n.id);
			expect(REGISTRY.nodes[a], `run bun scripts/build-code-registry.ts`).toEqual(expect.arrayContaining(ids));
		}
		const toggles = [
			...TALENT_ARCHETYPES.map((a) => ({ talents: Object.fromEntries(archetypeTalents(a).map(([id]) => [id, 1])) })),
			...Object.keys(BLESSINGS).map((id) => ({ blessings: [{ id, rank: 4 }] }))
		].flatMap((s) => buildOptions(s).options.filter((o) => o.toggle));
		expect(REGISTRY.buffs).toEqual(expect.arrayContaining(toggles.map((o) => o.key)));
		for (const o of toggles) expect(o.maxStacks).toBeLessThan(2 ** WIDTHS.stacks);
		for (const m of CALCULATOR_MARKS) expect(REGISTRY.stats[m]).toEqual(expect.arrayContaining(weaponStatIds(m)!));
	});

	test('every list fits its field', () => {
		const fits = (n: number, width: number) => expect(n).toBeLessThan(2 ** width);
		fits(REGISTRY.archetypes.length, WIDTHS.archetype);
		for (const ids of Object.values(REGISTRY.nodes)) fits(ids.length, WIDTHS.nodes);
		fits(REGISTRY.marks.length, WIDTHS.mark);
		for (const ids of Object.values(REGISTRY.stats)) fits(ids.length, WIDTHS.statCount);
		fits(REGISTRY.perks.length, WIDTHS.perk);
		fits(REGISTRY.blessings.length, WIDTHS.blessing);
		fits(REGISTRY.buffs.length, WIDTHS.buff);
	});
});

describe('build codes', () => {
	test('a loadout survives a code, and the code is short', () => {
		const l = sample();
		const code = encodeBuild(l);
		expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(code.length).toBeLessThan(50);
		expect(normal(decodeBuild(code)!)).toEqual(normal({ ...l, buffs: {} }));
	});

	test('a full thirty-point build stays short', () => {
		const tree = talentTree('zealot')!;
		const ids = tree.nodes.filter((n) => n.type !== 'start').slice(0, 30).map((n) => n.id);
		const code = encodeBuild({ ...loadoutOf(defaultState()), archetype: 'zealot', tree: ids });
		expect(code.length).toBeLessThan(45);
		expect(decodeBuild(code)!.tree.sort()).toEqual(ids.sort());
	});

	test('stats all at the cap take one bit', () => {
		const d = loadoutOf(defaultState());
		expect(encodeBuild(d).length).toBeLessThan(encodeBuild({ ...d, stats: { ...d.stats, combatsword_p1_m1_dps_stat: 79 } }).length);
		expect(decodeBuild(encodeBuild(d))).toEqual({ ...d, buffs: {} });
	});

	test('a code switches on the buffs that were on, at most two to four characters each', () => {
		const id = 'weapon_trait_bespoke_bolter_p1_targets_receive_rending_debuff';
		const state = withLoadout(defaultState(), {
			...loadoutOf(defaultState()),
			weapon: 'bolter_p1_m1',
			stats: {},
			blessings: [{ id, rank: 4 }]
		});
		const key = buildOptions({ blessings: state.blessings }).options.find((o) => o.buff === 'rending_debuff')!.key;
		const at = (buffs: typeof state.buffs) => buildCode({ ...state, buffs });
		const load = (code: string, onto = defaultState()) => withLoadout(onto, loadoutFromCode(code)!).buffs;

		const full = at({ [key]: { active: true, stacks: 16 } });
		expect(load(full)).toEqual({ [key]: { active: true } });
		expect(full.length - at({}).length).toBeLessThanOrEqual(2);
		const partly = at({ [key]: { active: true, stacks: 5 } });
		expect(load(partly)).toEqual({ [key]: { active: true, stacks: 5 } });
		expect(partly.length - at({}).length).toBeLessThanOrEqual(4);

		// States of buffs the build lacks or has off stay out, and loading replaces the states there.
		expect(at({ [key]: { active: false, stacks: 0 }, 'talent:veteran_improved_tag_debuff': { active: true } })).toBe(at({}));
		expect(load(at({}), { ...state, buffs: { [key]: { active: true } } })).toEqual({});
	});

	test('a version 1 code still loads, and leaves the buffs as they are', () => {
		const l = loadoutFromCode(V1_CODE)!;
		expect(normal(l)).toEqual(normal(sample()));
		const buffs = { 'talent:x': { active: true } };
		expect(withLoadout({ ...defaultState(), buffs }, l).buffs).toEqual(buffs);
	});

	test("Dauntless's slot choices survive", () => {
		const l = { ...loadoutOf(defaultState()), archetype: 'dauntless', tree: [`${choiceNodes[0]}:1`, `${choiceNodes[1]}:0`] };
		expect(normal(decodeBuild(encodeBuild(l))!)).toEqual(normal({ ...l, buffs: {} }));
	});

	test('garbage is not a code', () => {
		for (const s of ['', '%%%', 'hello world', 'AA', encodeBuild(sample()).slice(0, 4)]) expect(decodeBuild(s)).toBeNull();
	});

	test('a code made before the registry grew reads the same after', () => {
		const old: CodeRegistry = {
			...REGISTRY,
			nodes: { ...REGISTRY.nodes, veteran: REGISTRY.nodes.veteran.slice(0, 40) },
			perks: REGISTRY.perks.slice(0, 10)
		};
		const l = { ...sample(), perks: [{ id: REGISTRY.perks[2], tier: 2 }] };
		l.tree = l.tree.filter((id) => old.nodes.veteran.includes(id));
		const code = encodeBuild(l, old);
		expect(normal(decodeBuild(code, REGISTRY)!)).toEqual(normal({ ...l, buffs: {} }));
	});

	test('decoding sanitizes: orphans load, what the weapon cannot roll goes', () => {
		const l = { ...sample(), tree: ['f607f1a6'], perks: [{ id: 'weapon_trait_ranged_increase_damage', tier: 4 }] };
		const back = loadoutFromCode(encodeBuild(l))!;
		expect(back.tree).toEqual(['f607f1a6']);
		expect(back.perks).toEqual([]);
	});
});

describe('profiles', () => {
	const memory = () => {
		const data = new Map<string, string>();
		return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
	};

	test('save, overwrite by name, and load', () => {
		const store = memory();
		let profiles = saveProfile([], ' Sword ', sample(), 1);
		profiles = saveProfile(profiles, 'Lasgun', { ...loadoutOf(defaultState()), weapon: 'lasgun_p1_m1', stats: {} }, 2);
		profiles = saveProfile(profiles, 'Sword', { ...sample(), perks: [] }, 3);
		saveProfiles(profiles, store);
		const back = loadProfiles(store);
		expect(back.map((p) => p.name)).toEqual(['Sword', 'Lasgun']);
		expect(back[0].perks).toEqual([]);
		expect(back[0].updated).toBe(3);
		// Stats a profile lacks load at the cap.
		expect(Object.values(back[1].stats).every((v) => v === 80)).toBe(true);
	});

	test('unreadable storage loads nothing', () => {
		const store = memory();
		store.setItem('calculator-profiles', '{nope');
		expect(loadProfiles(store)).toEqual([]);
	});
});
