// The buffs a build gives, as stat tables the damage maths reads.
//
// Talents (talents.json), blessings (blessings.json) and perks (perks.json)
// each describe their buffs in the game's terms: stats a buff always has,
// stats under a condition, on a proc, lerped by some runtime value, stacks
// and durations. A calculator can't watch a fight, so this turns each buff
// into a BuffOption: whether it applies by itself, or needs the user to say
// it's active (and with how many stacks, and how far along its lerp). Then
// resolveBuild folds the chosen ones into the attacker's stats and the
// target's (debuffs such as Brittleness) with aggregateStatBuffs.
//
// A buff counts as always on when nothing about it waits on an event: no
// duration, no proc, no stacks, not a debuff. Then its `stats` apply with no
// control, and only its conditional, proc and lerped stats need a toggle.
// Anything timed, stacking or put on an enemy is wholly under the toggle.

import talentData from './data/talents.json';
import blessingData from './data/blessings.json';
import perkData from './data/perks.json';
import debuffData from './data/debuffs.json';
import { aggregateStatBuffs, type StatBuffSource } from './damage/stats.js';

type Stats = Record<string, number>;
type LerpedStats = Record<string, { min?: number; max?: number }>;

/** A buff's values: a talent buff's own fields, or one rank of a blessing buff. */
interface BuffValues {
	stats?: Stats;
	conditionalStats?: Stats;
	procStats?: Stats;
	offCooldownStats?: Stats;
	lerpedStats?: LerpedStats;
	conditionalLerpedStats?: LerpedStats;
	/** Stat tables a buff switches between; the calculator takes the first. */
	switchStats?: Stats[];
	maxStacks?: number;
	duration?: number;
	activeDuration?: number;
	childDuration?: number;
}

export interface TalentBuff extends BuffValues {
	name: string;
	/** How the talent reaches the buff: passive, talent (an ability), coherency (an aura), related_talents, or a parent buff's name. */
	via: string;
	procEvents?: string[];
	/** A function decides when conditionalStats apply. */
	conditional?: boolean;
	/** Stats a function scales at runtime (by stamina, stacks and so on). */
	scaledStats?: string[];
	keywords?: string[];
	tiers?: { stats: Stats }[];
}

export interface Talent {
	archetype: string;
	node: string;
	maxPoints: number;
	name: string;
	description: string;
	icon?: string;
	/** For a modifier: the talent it modifies, which may have no entry of its own (no damage buffs). */
	parent?: { id: string; name: string };
	/** For a base stat node: how many times it sits on each archetype's tree. */
	treeCounts?: Record<string, number>;
	buffs: TalentBuff[];
}

export type BlessingRole = 'self' | 'child' | 'internal' | 'target';

export interface BlessingBuff {
	name: string;
	role: BlessingRole;
	class?: string;
	procEvents?: string[];
	/** Helper functions deciding when stats apply, such as all(on_item_match,on_weakspot_hit). */
	conditions?: Record<string, string | true>;
	scaledStats?: string[];
	keywords?: string[];
	targetBuffs?: string[];
	ranks: BuffValues[];
}

export interface Blessing {
	family: string;
	name?: string;
	nameGuessed?: boolean;
	formatValues?: Record<string, (string | null)[]>;
	buffs: BlessingBuff[];
}

export interface Perk {
	slot: 'melee' | 'ranged';
	affectsDamage: boolean;
	name: string;
	stats: string[];
	tiers: { stats: Stats; value: string }[];
}

export const TALENTS = talentData.talents as unknown as Record<string, Talent>;
export const BLESSINGS = blessingData.blessings as unknown as Record<string, Blessing>;
export const BLESSING_FAMILIES = blessingData.families as unknown as Record<string, { name?: string; marks: string[] }>;
export const PERKS = perkData.perks as unknown as Record<string, Perk>;
/** Buffs the game puts on enemies; a talent buff named here lands on the target. */
const DEBUFFS = debuffData.debuffs as Record<string, unknown>;

/** How every stat the data names combines (aggregateStatBuffs' `types`). */
export const STAT_TYPES: Readonly<Record<string, string>> = Object.fromEntries(
	[talentData, blessingData, perkData, debuffData].flatMap((d) =>
		Object.entries(d.statTypes as Record<string, string | null>).filter((e): e is [string, string] => e[1] !== null)
	)
);

/** What each stat changes: damage, cleave, attackSpeed or enemyDamageTaken (talents.json and blessings.json). */
const STAT_CATEGORIES: Readonly<Record<string, string | null>> = {
	...talentData.statCategories,
	...blessingData.statCategories,
	...perkData.statCategories
};

/** Whether a stat on the attacker (or, with `target`, on the enemy) can change a hit's damage or cleave. */
function changesDamage(stat: string, target: boolean): boolean {
	if (target) return true;
	const c = STAT_CATEGORIES[stat];
	return c === 'damage' || c === 'cleave';
}

/** Archetypes that have talents, in data order. */
export const TALENT_ARCHETYPES = [...new Set(Object.values(TALENTS).map((t) => t.archetype))];

/**
 * An archetype's talents. A base stat node is filed under one archetype but
 * can sit on several trees; treeCounts says which.
 */
export function archetypeTalents(archetype: string): [id: string, talent: Talent][] {
	return Object.entries(TALENTS).filter(([, t]) =>
		t.treeCounts ? (t.treeCounts[archetype] ?? 0) > 0 : t.archetype === archetype
	);
}

/** The most points a talent takes on an archetype's tree: once per node it sits on. */
export const talentMaxPoints = (id: string, archetype: string): number => {
	const t = TALENTS[id];
	if (!t) return 0;
	const nodes = t.treeCounts ? (t.treeCounts[archetype] ?? 0) : t.archetype === archetype ? 1 : 0;
	return nodes * t.maxPoints;
};

/** A talent and the modifiers hanging from it. */
export interface TalentGroup {
	id: string;
	name: string;
	/** Undefined when the talent has no damage buffs: then it only heads its modifiers. */
	talent?: Talent;
	modifiers: [id: string, talent: Talent][];
}

/** The node type each modifier type hangs from. */
const MODIFIED_NODE: Record<string, string> = {
	ability_modifier: 'ability',
	ability_choice_modifier: 'ability_choice',
	keystone_modifier: 'keystone',
	tactical_modifier: 'tactical'
};

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/**
 * An archetype's talents of some node types, with each modifier under the
 * talent it modifies, wherever that talent is. Sorted by name within each
 * level, so modifiers stay with their parent.
 */
export function talentGroups(archetype: string, nodes: readonly string[]): TalentGroup[] {
	const all = archetypeTalents(archetype);
	const groups = new Map<string, TalentGroup>();
	for (const [id, talent] of all)
		if (nodes.includes(talent.node) && !talent.parent) groups.set(id, { id, name: talent.name, talent, modifiers: [] });
	for (const [id, talent] of all) {
		if (!talent.parent) continue;
		if (!nodes.includes(MODIFIED_NODE[talent.node] ?? '')) continue;
		const { id: parentId, name } = talent.parent;
		// A parent with no damage buffs of its own only heads its modifiers.
		const group = groups.get(parentId) ?? { id: parentId, name, modifiers: [] };
		group.modifiers.push([id, talent]);
		groups.set(parentId, group);
	}
	const out = [...groups.values()].sort(byName);
	for (const g of out) g.modifiers.sort(([, a], [, b]) => byName(a, b));
	return out;
}

/** The blessings a weapon mark can roll, by id. */
export function markBlessings(mark: string): [id: string, blessing: Blessing][] {
	const families = new Set(
		Object.entries(BLESSING_FAMILIES)
			.filter(([, f]) => f.marks.includes(mark))
			.map(([id]) => id)
	);
	return Object.entries(BLESSINGS).filter(([, b]) => families.has(b.family));
}

/** The perks a weapon slot can roll that change damage. */
export const slotPerks = (slot: 'melee' | 'ranged'): [id: string, perk: Perk][] =>
	Object.entries(PERKS).filter(([, p]) => p.slot === slot && p.affectsDamage);

/** A blessing's display name: the item's, else a readable form of the id. */
export const blessingName = (id: string) =>
	BLESSINGS[id]?.name ?? humanize(id.replace(/^weapon_trait_bespoke_/, '').replace(`${BLESSINGS[id]?.family}_`, ''));

const humanize = (s: string) => {
	const t = s.replace(/_/g, ' ').trim();
	return t.charAt(0).toUpperCase() + t.slice(1);
};

/** What the user controls for one buff, and what it is. */
export interface BuffOption {
	/** Unique in a build: `talent:<buff>`, `blessing:<blessing>:<buff>` or `perk:<perk>`. */
	key: string;
	buff: string;
	source: { kind: 'talent' | 'blessing' | 'perk'; id: string; name: string };
	/** A readable name for the buff itself, for sources with several. */
	label: string;
	/** The buff is on the enemy: its stats go to the target's table. */
	target: boolean;
	/** Some stats apply with no control. */
	always: boolean;
	/** Some stats wait on the user: shown as a toggle, or stacks when maxStacks > 1. */
	toggle: boolean;
	maxStacks: number;
	/** Has lerped or runtime-scaled stats: a 0-1 slider for how far along they are. */
	lerp: boolean;
	/** What it waits on, readable: "on kill", "on weakspot hit, sprinting". */
	condition?: string;
	/** Keywords it grants while active, such as armor_penetrating. */
	keywords: string[];
	/** The values it applies: a talent buff's own (merged across talents), or the blessing's selected rank. */
	values: BuffValues & { scaledStats?: string[] };
}

/** The user's say on a toggled buff. Defaults: off; on, full stacks and a lerp of 1. */
export interface BuffState {
	active?: boolean;
	/** For buffs with maxStacks > 1; 0 is off. Defaults to maxStacks when active. */
	stacks?: number;
	/** 0 to 1, for lerped and scaled stats. Default 1. */
	lerp?: number;
}

export interface BuildSelection {
	/** The class, for its base crit chance. */
	archetype?: string;
	/** Talent id to points. Base stat nodes can be taken several times on a tree. */
	talents?: Readonly<Record<string, number>>;
	/** Perk ids with tier 1-4. */
	perks?: readonly { id: string; tier: number }[];
	/** Blessing ids with rank 1-4. */
	blessings?: readonly { id: string; rank: number }[];
	/** By BuffOption.key. */
	buffs?: Readonly<Record<string, BuffState>>;
}

export interface ResolvedBuild {
	/** The attacker's folded stats, for calculateDamage's `stats`. */
	stats: Record<string, number>;
	/** The target's folded stats, for calculateDamage's `targetStats`. */
	targetStats: Record<string, number>;
	keywords: Set<string>;
	/** Every buff the selection reaches, in selection order. */
	options: BuffOption[];
	/** The class's base crit chance (archetype.base_critical_strike_chance). */
	baseCritChance: number;
	/** Active buffs sized by the attacker's crit chance; see CRIT_SCALED_BUFFS. */
	critScaled: CritScaledBuff[];
}

/** Base crit chance by class, from each archetype's base_critical_strike_chance. */
export const BASE_CRIT_CHANCE: Readonly<Record<string, number>> = {
	adamant: 0.075,
	broker: 0.1,
	cryptic: 0.075,
	dauntless: 0.05,
	ogryn: 0.025,
	psyker: 0.1,
	veteran: 0.1,
	zealot: 0.05
};

/**
 * A buff whose size the game works out from the attacker's crit chance as it
 * updates (an update_func and stat_buff_multiplier), so its stats in the data
 * are a placeholder: `stat` gets `perStack` for each whole `critPerStack` of
 * crit chance, up to `maxStacks`.
 */
export interface CritScaledBuff {
	buff: string;
	stat: string;
	perStack: number;
	critPerStack: number;
	maxStacks: number;
}

/** From the buff templates and talent_settings. */
export const CRIT_SCALED_BUFFS: Readonly<Record<string, CritScaledBuff>> = {
	// Channelled Devastation: +0.5% melee damage per 1% crit chance, up to 30 stacks.
	broker_passive_crit_grants_damage: {
		buff: 'broker_passive_crit_grants_damage',
		stat: 'melee_damage',
		perStack: 0.005,
		critPerStack: 0.01,
		maxStacks: 30
	}
};

const STAT_FIELDS = ['stats', 'conditionalStats', 'procStats', 'offCooldownStats'] as const;
const LERP_FIELDS = ['lerpedStats', 'conditionalLerpedStats'] as const;

const hasAny = (o: object | undefined) => !!o && Object.keys(o).length > 0;

/**
 * Whether the values hold anything the maths reads: a stat that changes
 * damage or cleave, or a keyword. Attack speed alone, and damage taken on the
 * player (Punk Rage's exhaustion), are left out.
 */
const hasEffect = (v: BuffValues, keywords: string[] | undefined, target: boolean) =>
	[...STAT_FIELDS.map((f) => v[f]), ...LERP_FIELDS.map((f) => v[f]), ...(v.switchStats ?? [])].some(
		(table) => !!table && Object.keys(table).some((stat) => changesDamage(stat, target))
	) || !!keywords?.length;

/** A buff waits on something: an event, a duration, stacks, or an enemy. */
function isTimed(v: BuffValues, procEvents: string[] | undefined, target: boolean) {
	return (
		target ||
		!!procEvents?.length ||
		v.duration !== undefined ||
		v.activeDuration !== undefined ||
		v.childDuration !== undefined ||
		(v.maxStacks ?? 1) > 1
	);
}

/** Whether a buff has stats beyond its plain `stats`, which need the user. */
const hasGated = (v: BuffValues, scaled: string[] | undefined) =>
	hasAny(v.conditionalStats) ||
	hasAny(v.procStats) ||
	hasAny(v.offCooldownStats) ||
	LERP_FIELDS.some((f) => hasAny(v[f])) ||
	!!v.switchStats?.some(hasAny) ||
	!!scaled?.length;

/** Readable conditions: helper names without the "this weapon" checks. */
function conditionText(procEvents: string[] | undefined, conditions: Record<string, string | true> | undefined) {
	const parts = new Set<string>();
	for (const c of Object.values(conditions ?? {})) {
		if (c === true) continue;
		for (const name of c.replace(/^all\(|\)$/g, '').split(','))
			if (!/^(on_item_match|is_item_slot_wielded|check_item_slot|\?)$/.test(name)) parts.add(name);
	}
	if (!parts.size) for (const e of procEvents ?? []) parts.add(e);
	return parts.size ? [...parts].map((p) => p.replace(/_/g, ' ')).join(', ') : undefined;
}

function mergeValues<T extends BuffValues>(a: T, b: T): T {
	const out: T = { ...a };
	for (const f of [...STAT_FIELDS, ...LERP_FIELDS] as const)
		if (b[f]) (out as BuffValues)[f] = { ...a[f], ...b[f] } as never;
	if (b.switchStats && !a.switchStats) out.switchStats = b.switchStats;
	out.maxStacks = Math.max(a.maxStacks ?? 1, b.maxStacks ?? 1);
	for (const k of ['duration', 'activeDuration', 'childDuration'] as const) out[k] ??= b[k];
	return out;
}

function talentOptions(talents: Readonly<Record<string, number>>): { options: BuffOption[]; points: Map<string, number> } {
	const byBuff = new Map<string, BuffOption>();
	const points = new Map<string, number>();
	for (const [id, count] of Object.entries(talents)) {
		const talent = TALENTS[id];
		if (!talent || count <= 0) continue;
		for (const buff of talent.buffs) {
			const key = `talent:${buff.name}`;
			const { name: _n, via: _v, procEvents, conditional: _c, scaledStats, keywords, tiers: _t, ...values } = buff;
			const target = buff.name in DEBUFFS;
			const existing = byBuff.get(key);
			if (existing) {
				// A talent that only raises max stacks (Maxed Out Chems) doesn't name the buff if another gives its stats.
				if (!hasEffect(existing.values, existing.keywords, target)) {
					existing.source = { kind: 'talent', id, name: talent.name };
					existing.condition ??= conditionText(procEvents, undefined) ?? (buff.conditional ? 'conditional' : undefined);
				}
				existing.values = mergeValues(existing.values, { ...values, scaledStats });
				existing.keywords = [...new Set([...existing.keywords, ...(keywords ?? [])])];
				if (scaledStats) existing.values.scaledStats = [...new Set([...(existing.values.scaledStats ?? []), ...scaledStats])];
			} else {
				byBuff.set(key, {
					key,
					buff: buff.name,
					source: { kind: 'talent', id, name: talent.name },
					label: humanize(buff.name.replace(new RegExp(`^${talent.archetype}_`), '')),
					target,
					always: false,
					toggle: false,
					maxStacks: 1,
					lerp: false,
					condition: conditionText(procEvents, undefined) ?? (buff.conditional ? 'conditional' : undefined),
					keywords: keywords ?? [],
					values: { ...values, scaledStats }
				});
			}
			// Points multiply only the always-on part (base stat nodes taken twice).
			points.set(key, Math.max(points.get(key) ?? 0, count));
		}
	}
	for (const o of byBuff.values()) {
		const talent = TALENTS[o.source.id];
		const raw = talent.buffs.find((b) => b.name === o.buff)!;
		classify(o, raw.procEvents);
	}
	return { options: [...byBuff.values()].filter((o) => hasEffect(o.values, o.keywords, o.target)), points };
}

function classify(o: BuffOption, procEvents: string[] | undefined) {
	const v = o.values;
	const timed = isTimed(v, procEvents, o.target);
	o.maxStacks = Math.max(1, v.maxStacks ?? 1);
	o.lerp = LERP_FIELDS.some((f) => hasAny(v[f])) || !!v.scaledStats?.length;
	if (timed) {
		o.always = false;
		o.toggle = true;
	} else {
		o.always = hasAny(v.stats) || (!hasGated(v, v.scaledStats) && o.keywords.length > 0);
		o.toggle = hasGated(v, v.scaledStats);
	}
}

function blessingOptions(blessings: readonly { id: string; rank: number }[]): BuffOption[] {
	const out: BuffOption[] = [];
	for (const { id, rank } of blessings) {
		const blessing = BLESSINGS[id];
		if (!blessing) continue;
		const r = Math.min(Math.max(Math.round(rank), 1), 4) - 1;
		for (const buff of blessing.buffs) {
			const values = { ...buff.ranks[r], scaledStats: buff.scaledStats };
			if (!hasEffect(values, buff.keywords, buff.role === 'target')) continue;
			const target = buff.role === 'target';
			const o: BuffOption = {
				key: `blessing:${id}:${buff.name}`,
				buff: buff.name,
				source: { kind: 'blessing', id, name: blessingName(id) },
				label: target ? humanize(buff.name) : blessingName(id),
				target,
				always: false,
				toggle: false,
				maxStacks: 1,
				lerp: false,
				condition: conditionText(buff.procEvents, buff.conditions),
				keywords: buff.keywords ?? [],
				values
			};
			// Child buffs (stacks from a parent) and debuffs always wait on hits.
			classify(o, buff.role === 'child' ? ['parent'] : buff.procEvents);
			// A conditional stat with a non-trivial condition waits on the user too.
			if (!o.toggle && buff.conditions && Object.keys(buff.conditions).length) {
				o.toggle = true;
				o.always = false;
			}
			out.push(o);
		}
	}
	return out;
}

function perkOptions(perks: readonly { id: string; tier: number }[]): BuffOption[] {
	return perks.flatMap(({ id, tier }) => {
		const perk = PERKS[id];
		if (!perk) return [];
		const t = perk.tiers[Math.min(Math.max(Math.round(tier), 1), perk.tiers.length) - 1];
		return [
			{
				key: `perk:${id}`,
				buff: id,
				source: { kind: 'perk', id, name: perk.name },
				label: `${perk.name} ${t.value}`,
				target: false,
				always: true,
				toggle: false,
				maxStacks: 1,
				lerp: false,
				keywords: [],
				values: { stats: t.stats }
			} satisfies BuffOption
		];
	});
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** How many times an option's gated part applies with the user's state: 0 when off. */
export function activeStacks(o: BuffOption, state: BuffState = {}): number {
	if (!o.toggle) return 0;
	if (o.maxStacks <= 1) return state.active ? 1 : 0;
	return Math.min(Math.max(state.stacks ?? (state.active ? o.maxStacks : 0), 0), o.maxStacks);
}

/** Whether an option applies anything with the user's state. */
export const isOn = (o: BuffOption, state: BuffState = {}) => o.always || activeStacks(o, state) > 0;

/**
 * The stat sources one option gives with the user's state: the always-on part
 * (times `points`), and the gated part when active, times its stacks. Each
 * table is its own source, so aggregateStatBuffs combines them by stat type.
 */
export function optionSources(o: BuffOption, state: BuffState = {}, points = 1): StatBuffSource[] {
	const v = o.values;
	const t = Math.min(Math.max(state.lerp ?? 1, 0), 1);
	const scaled = new Set(v.scaledStats ?? []);
	const scale = (stats: Stats): Stats =>
		scaled.size ? Object.fromEntries(Object.entries(stats).map(([s, x]) => [s, scaled.has(s) ? x * t : x])) : stats;

	const out: StatBuffSource[] = [];
	if (o.always && hasAny(v.stats)) out.push({ stats: scale(v.stats!), stacks: points });

	const stacks = activeStacks(o, state);
	if (stacks <= 0) return out;
	// A timed buff is wholly under the toggle; otherwise only its gated part is.
	const tables = [o.always ? undefined : v.stats, v.conditionalStats, v.procStats, v.offCooldownStats, v.switchStats?.[0]];
	for (const f of LERP_FIELDS) {
		const lerped = v[f];
		if (lerped) tables.push(Object.fromEntries(Object.entries(lerped).map(([s, r]) => [s, lerp(r.min ?? 0, r.max ?? 0, t)])));
	}
	for (const stats of tables) if (hasAny(stats)) out.push({ stats: scale(stats!), stacks });
	return out;
}

/** Every buff a selection reaches, with talents first, then blessings, then perks. */
export function buildOptions(selection: BuildSelection): { options: BuffOption[]; points: Map<string, number> } {
	const t = talentOptions(selection.talents ?? {});
	return {
		options: [...t.options, ...blessingOptions(selection.blessings ?? []), ...perkOptions(selection.perks ?? [])],
		points: t.points
	};
}

/**
 * The buff states a selection has on, for the buffs it reaches: states left
 * over from other builds are dropped. Full stacks and strength are left to the
 * defaults, so a buff fully on is { active: true }.
 */
export function activeBuffs(selection: BuildSelection): Record<string, BuffState> {
	const out: Record<string, BuffState> = {};
	for (const o of buildOptions(selection).options) {
		const state = selection.buffs?.[o.key];
		const stacks = activeStacks(o, state);
		if (stacks <= 0) continue;
		out[o.key] = { active: true };
		if (stacks < o.maxStacks) out[o.key].stacks = stacks;
		if (o.lerp && (state?.lerp ?? 1) < 1) out[o.key].lerp = state!.lerp;
	}
	return out;
}

/** Folds a selection's buffs into the attacker's and the target's stat tables. */
export function resolveBuild(selection: BuildSelection): ResolvedBuild {
	const { options, points } = buildOptions(selection);
	const self: StatBuffSource[] = [];
	const target: StatBuffSource[] = [];
	const keywords = new Set<string>();
	const critScaled: CritScaledBuff[] = [];
	for (const o of options) {
		const state = selection.buffs?.[o.key] ?? {};
		const scaled = CRIT_SCALED_BUFFS[o.buff];
		if (scaled) {
			if (isOn(o, state)) critScaled.push(scaled);
		} else {
			(o.target ? target : self).push(...optionSources(o, state, points.get(o.key) ?? 1));
		}
		if (isOn(o, state)) for (const k of o.keywords) keywords.add(k);
	}
	return {
		stats: aggregateStatBuffs(self, STAT_TYPES),
		targetStats: aggregateStatBuffs(target, STAT_TYPES),
		keywords,
		options,
		baseCritChance: BASE_CRIT_CHANCE[selection.archetype ?? ''] ?? 0,
		critScaled
	};
}
