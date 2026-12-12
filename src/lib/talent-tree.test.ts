import { describe, expect, test } from 'bun:test';
import {
	TREE_ARCHETYPES,
	encodePicks,
	nodeStatus,
	orphans,
	removalOrphans,
	sanitizePicks,
	setChoice,
	talentTree,
	togglePick,
	treeTalents,
	type Picks
} from './talent-tree.js';

const veteran = talentTree('veteran')!;
const dauntless = talentTree('dauntless')!;
const adamant = talentTree('adamant')!;

const pickAll = (tree = veteran, ids: string[], start: Picks = new Map()) =>
	ids.reduce<Picks>((p, id) => togglePick(tree, p, id), start);

// Veteran's first rows: the start node leads to 06b90705, f0744989 and
// ba8679cd; f607f1a6 hangs from ba8679cd only; 62b7b680 from ba8679cd,
// f0744989 and d99d3163.
describe('veteran tree', () => {
	test('every class has a tree, with a start node', () => {
		expect(TREE_ARCHETYPES.sort()).toEqual(['adamant', 'broker', 'cryptic', 'dauntless', 'ogryn', 'psyker', 'veteran', 'zealot']);
		for (const a of TREE_ARCHETYPES) expect(talentTree(a)!.start.type).toBe('start');
	});

	test('nodes next to the start are available, deeper ones need a chosen parent', () => {
		const none = new Map();
		expect(nodeStatus(veteran, none, 'ba8679cd').kind).toBe('available');
		expect(nodeStatus(veteran, none, 'f607f1a6')).toEqual({ kind: 'locked', reason: 'path' });
		const p = pickAll(veteran, ['ba8679cd']);
		expect(nodeStatus(veteran, p, 'f607f1a6').kind).toBe('available');
	});

	test('choosing an unavailable node does nothing', () => {
		expect(togglePick(veteran, new Map(), 'f607f1a6').size).toBe(0);
	});

	test('unchoosing a node orphans what only it connected, and keeps it chosen', () => {
		// f607f1a6 hangs from ba8679cd alone; 62b7b680 also hangs from f0744989.
		const p = pickAll(veteran, ['ba8679cd', 'f0744989', 'f607f1a6', '62b7b680']);
		expect(removalOrphans(veteran, p, 'ba8679cd')).toEqual(['f607f1a6']);
		const q = togglePick(veteran, p, 'ba8679cd');
		expect([...q.keys()]).toEqual(['f0744989', 'f607f1a6', '62b7b680']);
		expect([...orphans(veteran, q)]).toEqual(['f607f1a6']);
		// Choosing the parent again links it back up.
		expect(orphans(veteran, togglePick(veteran, q, 'ba8679cd')).size).toBe(0);
	});

	test("an orphan doesn't open the way to its children", () => {
		// A path start → a → b → c, where b and c each have one parent.
		const only = (id: string) => (veteran.children.get(id) ?? []).filter((c) => veteran.byId.get(c)!.parents.length === 1);
		const a = veteran.children.get(veteran.start.id)!.find((a) => only(a).some((b) => only(b).length))!;
		const b = only(a).find((b) => only(b).length)!;
		const c = only(b)[0];
		const q = togglePick(veteran, pickAll(veteran, [a, b]), a);
		expect([...orphans(veteran, q)]).toEqual([b]);
		expect(nodeStatus(veteran, q, c)).toEqual({ kind: 'locked', reason: 'path' });
	});

	test('one keystone at most', () => {
		const ks = veteran.nodes.filter((n) => n.type === 'keystone');
		expect(new Set(ks.map((n) => n.exclusive)).size).toBe(1);
		// Choose every node but the other keystones, so all of them are reachable.
		const others = new Set(ks.slice(1).map((n) => n.id));
		const all = { ...veteran, points: 999 };
		const p = sanitizePicks(all, all.nodes.filter((n) => !others.has(n.id)).map((n) => n.id));
		expect(p.has(ks[0].id)).toBe(true);
		for (const id of others) expect(nodeStatus(all, p, id)).toEqual({ kind: 'locked', reason: 'exclusive', by: ks[0].id });
	});

	test('thirty points', () => {
		const p = sanitizePicks(veteran, veteran.nodes.map((n) => n.id));
		expect(p.size).toBe(30);
		const next = veteran.nodes.find((n) => nodeStatus({ ...veteran, points: 999 }, p, n.id).kind === 'available')!;
		expect(nodeStatus(veteran, p, next.id)).toEqual({ kind: 'locked', reason: 'points' });
	});

	test('a build loads in any order, orphans and all; unknown nodes are dropped', () => {
		const p = sanitizePicks(veteran, ['f607f1a6', 'nope', 'ba8679cd', '62b7b680', veteran.start.id]);
		expect([...p.keys()]).toEqual(['f607f1a6', 'ba8679cd', '62b7b680']);
		const lone = sanitizePicks(veteran, ['f607f1a6']);
		expect([...lone.keys()]).toEqual(['f607f1a6']);
		expect([...orphans(veteran, lone)]).toEqual(['f607f1a6']);
	});

	test('talents count each node, and the default ability gives way to a chosen one', () => {
		expect(treeTalents(veteran, new Map())).toEqual({ veteran_combat_ability_stance: 1 });
		const p = pickAll(veteran, ['ba8679cd']);
		expect(treeTalents(veteran, p)).toEqual({ veteran_elite_kills_replenish_toughness: 1, veteran_combat_ability_stance: 1 });
		const full = sanitizePicks({ ...veteran, points: 999 }, veteran.nodes.map((n) => n.id));
		expect([...full.keys()].some((id) => veteran.byId.get(id)!.type === 'ability')).toBe(true);
		expect(treeTalents(veteran, full).veteran_combat_ability_stance).toBeUndefined();
	});

	test('every node has text', () => {
		for (const a of TREE_ARCHETYPES) {
			const t = talentTree(a)!;
			for (const n of t.nodes) if (n.talent) expect(t.talents[n.talent]?.name, `${a} ${n.talent}`).toBeTruthy();
		}
	});
});

describe('dauntless ability choices', () => {
	const choices = dauntless.nodes.filter((n) => n.choices).map((n) => n.id);
	const all = { ...dauntless, points: 999 };

	test('two at most, one per slot, and the slot can be switched while the other is free', () => {
		let p = togglePick(all, new Map(), choices[0]);
		expect(p.get(choices[0])).toBe(0);
		p = setChoice(all, p, choices[0], 1);
		expect(p.get(choices[0])).toBe(1);
		p = togglePick(all, p, choices[1]);
		expect(p.get(choices[1])).toBe(0);
		// Both slots are filled.
		expect(nodeStatus(all, p, choices[2])).toEqual({ kind: 'locked', reason: 'slot' });
		expect(setChoice(all, p, choices[0], 0).get(choices[0])).toBe(1);
	});

	test('the choice survives the URL', () => {
		const p = togglePick(all, togglePick(all, new Map(), choices[0], 1), choices[1]);
		const entries = encodePicks(p, all);
		expect(entries).toEqual([`${choices[0]}:1`, `${choices[1]}:0`]);
		expect(sanitizePicks(all, entries)).toEqual(p);
	});
});

describe('incompatible talents', () => {
	test("Lone Wolf's keystone locks the companion's talents, and the other way round", () => {
		const all = { ...adamant, points: 999 };
		const lone = adamant.nodes.find((n) => n.talent === 'adamant_disable_companion')!;
		const companion = adamant.nodes.filter((n) => n.incompatible === 'adamant_disable_companion');
		const p = sanitizePicks(all, adamant.nodes.filter((n) => !companion.includes(n)).map((n) => n.id));
		expect(p.has(lone.id)).toBe(true);
		// Companion nodes in an exclusive group may be locked by its other node first, as in game.
		for (const n of companion.filter((n) => !n.exclusive))
			expect(nodeStatus(all, p, n.id)).toEqual({ kind: 'locked', reason: 'incompatible', by: lone.id });
		const q = togglePick(all, togglePick(all, p, lone.id), companion.find((n) => !n.exclusive)!.id);
		expect(nodeStatus(all, q, lone.id)).toMatchObject({ kind: 'locked', reason: 'incompatible' });
	});
});
