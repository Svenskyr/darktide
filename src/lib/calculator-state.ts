// The damage calculator's state: the build (class, talents, weapon, stats,
// perks, blessings, buff toggles) and the scenario (difficulty, target
// status, distance). It lives in the URL so a build can be shared, as a
// base64url JSON blob in ?b=.

import type { BuffState, BuildSelection } from './buffs.js';
import type { TargetState } from './damage.js';
import { PERKS, BLESSINGS, markBlessings, slotPerks } from './buffs.js';
import { DIFFICULTIES, type DifficultyName } from './enemies.js';
import { ATTACK_MARKS, weaponAttacks } from './weapon-attacks.js';
import { canEquip, classPatterns, weaponPattern } from './weapon-classes.js';
import { STAT_CAP, weaponStatIds } from './weapon-stats.js';
import { TREE_ARCHETYPES, encodePicks, sanitizePicks, talentTree, treeTalents } from './talent-tree.js';

export const MAX_PERKS = 2;
export const MAX_BLESSINGS = 2;

/** How hard the target is staggered: talents read medium and heavy apart (STAGGER_IMPACT). */
export const STAGGER_LEVELS = ['none', 'light', 'medium', 'heavy'] as const;
export type StaggerLevel = (typeof STAGGER_LEVELS)[number];

export interface TargetStatus {
	stagger: StaggerLevel;
	burning: boolean;
	bleeding: boolean;
	electrocuted: boolean;
	/** Brittleness stacks from outside the build (teammates), 0-16. */
	brittleness: number;
}

/**
 * Everything a hit depends on but the attack: the build and the target's
 * state. A chain hit keeps the setup it was added with.
 */
export interface Setup {
	archetype: string;
	/** Chosen talent tree nodes (see talent-tree.ts), in the order chosen. */
	tree: string[];
	/** Weapon mark, such as combatsword_p1_m1. */
	weapon: string;
	/** Stat id to the percentage the game shows, 0-80. */
	stats: Record<string, number>;
	perks: { id: string; tier: number }[];
	blessings: { id: string; rank: number }[];
	buffs: Record<string, BuffState>;
	/** Metres, for ranged dropoff. */
	distance: number;
	target: TargetStatus;
}

/** One hit of the chain: an attack of its setup's weapon, where it lands, and whether it crits. */
export interface ChainEntry {
	/** Index into CalculatorState.setups. */
	setup: number;
	/** The attack's action, and whether it's the action's special profile. */
	action: string;
	special?: boolean;
	zone: 'body' | 'head';
	crit: boolean;
}

export const MAX_CHAIN = 30;

export interface CalculatorState extends Setup {
	difficulty: DifficultyName;
	crit: boolean;
	/** Show pushes, push follow-ups and alternate chains too. */
	otherAttacks: boolean;
	/** The setups chain hits were added with, each kept once. */
	setups: Setup[];
	chain: ChainEntry[];
}

const SETUP_KEYS = ['archetype', 'tree', 'weapon', 'stats', 'perks', 'blessings', 'buffs', 'distance', 'target'] as const;

/**
 * The setup part of a state, copied. Through JSON, which also unwraps
 * Svelte's state proxies (structuredClone can't clone them).
 */
export const setupOf = (state: Setup): Setup =>
	JSON.parse(JSON.stringify(Object.fromEntries(SETUP_KEYS.map((k) => [k, state[k]]))));

/**
 * Adds a hit to the chain with the current setup, reusing an identical setup
 * already kept so the URL stays short. Returns the new state.
 */
export function addToChain(state: CalculatorState, hit: Omit<ChainEntry, 'setup'>): CalculatorState {
	if (state.chain.length >= MAX_CHAIN) return state;
	const setup = setupOf(state);
	const json = JSON.stringify(setup);
	let index = state.setups.findIndex((s) => JSON.stringify(s) === json);
	const setups = index < 0 ? [...state.setups, setup] : state.setups;
	if (index < 0) index = setups.length - 1;
	return { ...state, setups, chain: [...state.chain, { ...hit, setup: index }] };
}

/** Drops setups no chain hit uses any more, renumbering the rest. */
export function pruneSetups(state: CalculatorState): CalculatorState {
	const used = [...new Set(state.chain.map((e) => e.setup))].sort((a, b) => a - b);
	const remap = new Map(used.map((old, i) => [old, i]));
	return {
		...state,
		setups: used.map((i) => state.setups[i]),
		chain: state.chain.map((e) => ({ ...e, setup: remap.get(e.setup)! }))
	};
}

/** Weapon marks the calculator offers: the ones with attack data, bots' left out. */
export const CALCULATOR_MARKS = ATTACK_MARKS.filter((m) => !m.startsWith('high_bot') && !!weaponStatIds(m));

/** Every stat of a mark at the cap, as the user asked for by default. */
export const defaultStats = (mark: string): Record<string, number> =>
	Object.fromEntries((weaponStatIds(mark) ?? []).map((id) => [id, STAT_CAP]));

export function defaultState(): CalculatorState {
	const weapon = CALCULATOR_MARKS.includes('combatsword_p1_m1') ? 'combatsword_p1_m1' : CALCULATOR_MARKS[0];
	return {
		archetype: 'veteran',
		tree: [],
		weapon,
		stats: defaultStats(weapon),
		perks: [],
		blessings: [],
		buffs: {},
		difficulty: 'damnation',
		crit: false,
		distance: 0,
		target: { stagger: 'none', burning: false, bleeding: false, electrocuted: false, brittleness: 0 },
		otherAttacks: false,
		setups: [],
		chain: []
	};
}

/** The weapon's slot, for which perks it can roll. */
export const weaponSlot = (mark: string): 'melee' | 'ranged' => (weaponAttacks(mark)?.ranged ? 'ranged' : 'melee');

/**
 * Switches weapon: stats reset to the cap, and perks and blessings the new
 * weapon can't roll are dropped.
 */
export function withWeapon(state: CalculatorState, mark: string): CalculatorState {
	const perks = new Set(slotPerks(weaponSlot(mark)).map(([id]) => id));
	const blessings = new Set(markBlessings(mark).map(([id]) => id));
	return {
		...state,
		weapon: mark,
		stats: defaultStats(mark),
		perks: state.perks.filter((p) => perks.has(p.id)),
		blessings: state.blessings.filter((b) => blessings.has(b.id))
	};
}

/**
 * Switches class: the talents start unchosen, as another class has another
 * tree. A weapon the new class can't equip is swapped for the first one it
 * unlocks in the same slot.
 */
export function withArchetype(state: CalculatorState, archetype: string): CalculatorState {
	const next = { ...state, archetype, tree: [] };
	if (canEquip(archetype, state.weapon)) return next;
	const slot = weaponSlot(state.weapon);
	const marks = classPatterns(archetype).flatMap((p) => CALCULATOR_MARKS.filter((m) => weaponPattern(m) === p));
	const weapon = marks.find((m) => weaponSlot(m) === slot);
	return weapon ? withWeapon(next, weapon) : next;
}

/** The talents a setup's tree gives, with how many nodes give each. */
export function setupTalents(state: Setup): Record<string, number> {
	const tree = talentTree(state.archetype);
	return tree ? treeTalents(tree, sanitizePicks(tree, state.tree)) : {};
}

/** The buff selection buffs.ts reads. */
export const buildSelection = (state: Setup): BuildSelection => ({
	archetype: state.archetype,
	talents: setupTalents(state),
	perks: state.perks,
	blessings: state.blessings,
	buffs: state.buffs
});

const clampInt = (v: unknown, lo: number, hi: number, fallback: number) =>
	typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(Math.round(v), lo), hi) : fallback;

const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

/** A setup from untrusted input: unknown ids dropped, numbers clamped, the rest defaulted. */
export function sanitizeSetup(raw: unknown): Setup {
	const d = defaultState();
	const r = obj(raw) as Partial<Record<keyof Setup, unknown>>;
	const weapon = typeof r.weapon === 'string' && CALCULATOR_MARKS.includes(r.weapon) ? r.weapon : d.weapon;
	const statIds = weaponStatIds(weapon) ?? [];
	const rawStats = obj(r.stats);
	const perkIds = new Set(slotPerks(weaponSlot(weapon)).map(([id]) => id));
	const blessingIds = new Set(markBlessings(weapon).map(([id]) => id));
	const target = obj(r.target);
	const archetype = typeof r.archetype === 'string' && TREE_ARCHETYPES.includes(r.archetype) ? r.archetype : d.archetype;
	const tree = talentTree(archetype)!;
	return {
		archetype,
		// Nodes the tree's rules allow.
		tree: encodePicks(sanitizePicks(tree, Array.isArray(r.tree) ? r.tree.filter((e) => typeof e === 'string') : []), tree),
		weapon,
		stats: Object.fromEntries(statIds.map((id) => [id, clampInt(rawStats[id], 0, STAT_CAP, STAT_CAP)])),
		perks: arr(r.perks)
			.filter((p) => typeof p?.id === 'string' && perkIds.has(p.id) && p.id in PERKS)
			.slice(0, MAX_PERKS)
			.map((p) => ({ id: p.id as string, tier: clampInt(p.tier, 1, 4, 4) })),
		blessings: arr(r.blessings)
			.filter((b) => typeof b?.id === 'string' && blessingIds.has(b.id) && b.id in BLESSINGS)
			.slice(0, MAX_BLESSINGS)
			.map((b) => ({ id: b.id as string, rank: clampInt(b.rank, 1, 4, 4) })),
		buffs: Object.fromEntries(
			Object.entries(obj(r.buffs)).map(([key, s]) => {
				const b = obj(s);
				const state: BuffState = {};
				if (typeof b.active === 'boolean') state.active = b.active;
				if (typeof b.stacks === 'number') state.stacks = clampInt(b.stacks, 0, 99, 0);
				if (typeof b.lerp === 'number') state.lerp = Math.min(Math.max(b.lerp, 0), 1);
				return [key, state];
			})
		),
		distance: clampInt(r.distance, 0, 100, 0),
		target: {
			stagger: STAGGER_LEVELS.includes(target.stagger as StaggerLevel) ? (target.stagger as StaggerLevel) : 'none',
			burning: target.burning === true,
			bleeding: target.bleeding === true,
			electrocuted: target.electrocuted === true,
			brittleness: clampInt(target.brittleness, 0, 16, 0)
		}
	};
}

/** A state from untrusted input (a shared URL): unknown ids dropped, numbers clamped, the rest defaulted. */
export function sanitizeState(raw: unknown): CalculatorState {
	const d = defaultState();
	if (!raw || typeof raw !== 'object') return d;
	const r = raw as Partial<Record<keyof CalculatorState, unknown>>;
	const setups = arr(r.setups).slice(0, MAX_CHAIN).map(sanitizeSetup);
	const chain = arr(r.chain)
		.slice(0, MAX_CHAIN)
		.filter((e) => Number.isInteger(e?.setup) && (e.setup as number) >= 0 && (e.setup as number) < setups.length)
		.filter((e) => typeof e.action === 'string' && !!weaponAttacks(setups[e.setup as number].weapon)?.actions[e.action])
		.map((e) => {
			const entry: ChainEntry = {
				setup: e.setup as number,
				action: e.action as string,
				zone: e.zone === 'head' ? 'head' : 'body',
				crit: e.crit === true
			};
			if (e.special === true) entry.special = true;
			return entry;
		});
	return pruneSetups({
		...sanitizeSetup(r),
		difficulty: DIFFICULTIES.some((x) => x.name === r.difficulty) ? (r.difficulty as DifficultyName) : d.difficulty,
		crit: r.crit === true,
		otherAttacks: r.otherAttacks === true,
		setups,
		chain
	});
}

const toBase64Url = (s: string) =>
	btoa(String.fromCharCode(...new TextEncoder().encode(s)))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');

const fromBase64Url = (s: string) =>
	new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

/** The state as a URL parameter value. */
export const encodeState = (state: CalculatorState) => toBase64Url(JSON.stringify(state));

/** A state from a URL parameter value; the default for anything unreadable. */
export function decodeState(param: string | null): CalculatorState {
	if (!param) return defaultState();
	try {
		return sanitizeState(JSON.parse(fromBase64Url(param)));
	} catch {
		return defaultState();
	}
}

/**
 * A setup's target and range as hit options. Distance only counts for ranged
 * attacks: melee is always at close range.
 */
export function hitScenario(setup: Setup, attackType: 'melee' | 'ranged'): {
	target: TargetState;
	distance: number;
	brittleness: number;
} {
	const t = setup.target;
	return {
		target: {
			staggered: t.stagger !== 'none',
			staggerImpact: t.stagger === 'none' ? undefined : t.stagger,
			burning: t.burning,
			bleeding: t.bleeding,
			electrocuted: t.electrocuted
		},
		distance: attackType === 'ranged' ? setup.distance : 0,
		brittleness: t.brittleness
	};
}
