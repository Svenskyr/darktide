// The damage calculator's state: the build (class, talents, a melee and a
// ranged weapon with their stats, perks and blessings, buff toggles), which
// weapon the results are for, and the scenario (difficulty, target status,
// distance). It lives in the URL so a build can be shared, as a base64url JSON
// blob in ?b=. URLs from when a build had one weapon still load.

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

/** The weapon slots: melee is the game's primary, ranged its secondary. */
export const WEAPON_SLOTS = ['melee', 'ranged'] as const;
export type WeaponSlot = (typeof WEAPON_SLOTS)[number];
export const SLOT_NAMES: Record<WeaponSlot, string> = { melee: 'Primary', ranged: 'Secondary' };

/** A weapon as equipped. */
export interface WeaponLoadout {
	/** Weapon mark, such as combatsword_p1_m1. */
	weapon: string;
	/** Stat id to the percentage the game shows, 0-80. */
	stats: Record<string, number>;
	perks: { id: string; tier: number }[];
	blessings: { id: string; rank: number }[];
}

/** What a hit depends on besides the weapon. */
interface SetupBase {
	archetype: string;
	/** Chosen talent tree nodes (see talent-tree.ts), in the order chosen. */
	tree: string[];
	buffs: Record<string, BuffState>;
	/** Metres, for ranged dropoff. */
	distance: number;
	target: TargetStatus;
}

/**
 * Everything a hit depends on but the attack: the build, with the one weapon
 * in hand, and the target's state. A chain hit keeps the setup it was added
 * with.
 */
export interface Setup extends SetupBase, WeaponLoadout {}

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

export interface CalculatorState extends SetupBase {
	weapons: Record<WeaponSlot, WeaponLoadout>;
	/** The weapon the results are for. */
	shown: WeaponSlot;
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
 * The setup a state's results are for, with its shown weapon, copied. Through
 * JSON, which also unwraps Svelte's state proxies (structuredClone can't clone
 * them).
 */
export function setupOf(state: CalculatorState): Setup {
	const setup: Setup = { ...state, ...state.weapons[state.shown] };
	return JSON.parse(JSON.stringify(Object.fromEntries(SETUP_KEYS.map((k) => [k, setup[k]]))));
}

/**
 * The state with a setup put back in place: its weapon goes in its slot and is
 * shown. The other slot's weapon stays, unless the setup's class can't equip it.
 */
export function withSetup(state: CalculatorState, setup: Setup): CalculatorState {
	const { weapon, stats, perks, blessings, ...base }: Setup = JSON.parse(JSON.stringify(setup));
	const shown = weaponSlot(weapon);
	const next = base.archetype === state.archetype ? state : withArchetype(state, base.archetype);
	return { ...next, ...base, weapons: { ...next.weapons, [shown]: { weapon, stats, perks, blessings } }, shown };
}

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

/** A weapon with its stats at the cap and no perks or blessings. */
const freshWeapon = (mark: string): WeaponLoadout => ({ weapon: mark, stats: defaultStats(mark), perks: [], blessings: [] });

/** The first mark a class unlocks in a slot. */
const firstMark = (archetype: string, slot: WeaponSlot): string =>
	classPatterns(archetype)
		.flatMap((p) => CALCULATOR_MARKS.filter((m) => weaponPattern(m) === p))
		.find((m) => weaponSlot(m) === slot) ?? CALCULATOR_MARKS.find((m) => weaponSlot(m) === slot)!;

export function defaultState(): CalculatorState {
	const fresh = (mark: string, slot: WeaponSlot) =>
		freshWeapon(CALCULATOR_MARKS.includes(mark) ? mark : firstMark('veteran', slot));
	return {
		archetype: 'veteran',
		tree: [],
		weapons: { melee: fresh('combatsword_p1_m1', 'melee'), ranged: fresh('lasgun_p1_m1', 'ranged') },
		shown: 'melee',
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

/** The slot a weapon goes in, which also says which perks it can roll. */
export const weaponSlot = (mark: string): WeaponSlot => (weaponAttacks(mark)?.ranged ? 'ranged' : 'melee');

/**
 * Another mark in a weapon's place: stats reset to the cap, and perks and
 * blessings the new weapon can't roll are dropped.
 */
export function withMark(weapon: WeaponLoadout, mark: string): WeaponLoadout {
	const perks = new Set(slotPerks(weaponSlot(mark)).map(([id]) => id));
	const blessings = new Set(markBlessings(mark).map(([id]) => id));
	return {
		weapon: mark,
		stats: defaultStats(mark),
		perks: weapon.perks.filter((p) => perks.has(p.id)),
		blessings: weapon.blessings.filter((b) => blessings.has(b.id))
	};
}

/**
 * Switches class: the talents start unchosen, as another class has another
 * tree. Weapons the new class can't equip are swapped for the first one it
 * unlocks in the same slot.
 */
export function withArchetype(state: CalculatorState, archetype: string): CalculatorState {
	const fit = (slot: WeaponSlot) => {
		const w = state.weapons[slot];
		return canEquip(archetype, w.weapon) ? w : withMark(w, firstMark(archetype, slot));
	};
	return { ...state, archetype, tree: [], weapons: { melee: fit('melee'), ranged: fit('ranged') } };
}

/** The talents a setup's tree gives, with how many nodes give each. */
export function setupTalents(state: Pick<Setup, 'archetype' | 'tree'>): Record<string, number> {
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

/** A weapon from untrusted input, for a mark already checked. */
function sanitizeWeapon(r: Record<string, unknown>, weapon: string): WeaponLoadout {
	const rawStats = obj(r.stats);
	const perkIds = new Set(slotPerks(weaponSlot(weapon)).map(([id]) => id));
	const blessingIds = new Set(markBlessings(weapon).map(([id]) => id));
	return {
		weapon,
		stats: Object.fromEntries((weaponStatIds(weapon) ?? []).map((id) => [id, clampInt(rawStats[id], 0, STAT_CAP, STAT_CAP)])),
		perks: arr(r.perks)
			.filter((p) => typeof p?.id === 'string' && perkIds.has(p.id) && p.id in PERKS)
			.slice(0, MAX_PERKS)
			.map((p) => ({ id: p.id as string, tier: clampInt(p.tier, 1, 4, 4) })),
		blessings: arr(r.blessings)
			.filter((b) => typeof b?.id === 'string' && blessingIds.has(b.id) && b.id in BLESSINGS)
			.slice(0, MAX_BLESSINGS)
			.map((b) => ({ id: b.id as string, rank: clampInt(b.rank, 1, 4, 4) }))
	};
}

const knownMark = (v: unknown): v is string => typeof v === 'string' && CALCULATOR_MARKS.includes(v);

/** The slot of the one weapon a build from before builds had two holds, if it is such a build. */
const legacySlot = (r: Record<string, unknown>): WeaponSlot | undefined =>
	!r.weapons && knownMark(r.weapon) ? weaponSlot(r.weapon) : undefined;

/**
 * Both weapons from untrusted input. A slot with no weapon that fits it, such
 * as the other slot of a one-weapon build, gets the class's first.
 */
export function sanitizeWeapons(raw: unknown, archetype: string): Record<WeaponSlot, WeaponLoadout> {
	const r = obj(raw);
	const legacy = legacySlot(r);
	const weapon = (slot: WeaponSlot) => {
		const w = legacy === slot ? r : obj(obj(r.weapons)[slot]);
		return knownMark(w.weapon) && weaponSlot(w.weapon) === slot
			? sanitizeWeapon(w, w.weapon)
			: freshWeapon(firstMark(archetype, slot));
	};
	return { melee: weapon('melee'), ranged: weapon('ranged') };
}

/** The part of a setup besides the weapon, from untrusted input. */
export function sanitizeBase(raw: unknown): SetupBase {
	const r = obj(raw);
	const target = obj(r.target);
	const archetype =
		typeof r.archetype === 'string' && TREE_ARCHETYPES.includes(r.archetype) ? r.archetype : defaultState().archetype;
	const tree = talentTree(archetype)!;
	return {
		archetype,
		// Nodes the tree's rules allow.
		tree: encodePicks(sanitizePicks(tree, Array.isArray(r.tree) ? r.tree.filter((e) => typeof e === 'string') : []), tree),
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

/** A chain hit's setup from untrusted input: unknown ids dropped, numbers clamped, the rest defaulted. */
export function sanitizeSetup(raw: unknown): Setup {
	const r = obj(raw);
	const { archetype, tree, ...rest } = sanitizeBase(r);
	const weapon = sanitizeWeapon(r, knownMark(r.weapon) ? r.weapon : defaultState().weapons.melee.weapon);
	// In SETUP_KEYS order, as addToChain compares setups as JSON.
	return { archetype, tree, ...weapon, ...rest };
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
	const base = sanitizeBase(r);
	return pruneSetups({
		...base,
		weapons: sanitizeWeapons(r, base.archetype),
		shown: WEAPON_SLOTS.find((s) => s === r.shown) ?? legacySlot(r) ?? d.shown,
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
