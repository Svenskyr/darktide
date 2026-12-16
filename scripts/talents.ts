// Regenerates src/lib/data/talents.json from the game's scripts in
// REFERENCES/Darktide-Source-Code. Needs LuaJIT on the PATH.
//
//   bun scripts/talents.ts
//
// talents.lua evaluates every archetype's talents, talent tree and buff
// templates, and gives each talent on a tree the buffs it can reach. This
// keeps the talents whose buffs change outgoing damage or attack speed, with
// only those buffs and stats.
//
// Names and descriptions come from REFERENCES/talent_dump_en.json, a dump of
// the game's English talent text with the values filled in.

import { $ } from 'bun';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const source = `${root}REFERENCES/Darktide-Source-Code`;
const out = `${root}src/lib/data/talents.json`;
const textDump = `${root}REFERENCES/talent_dump_en.json`;

type Stats = Record<string, number | null | { min?: number; max?: number }>;

interface RawBuff {
	stat_buffs?: Stats;
	conditional_stat_buffs?: Stats;
	proc_stat_buffs?: Stats;
	lerped_stat_buffs?: Stats;
	conditional_lerped_stat_buffs?: Stats;
	stepped_stat_buffs?: Stats;
	conditional_stepped_stat_buffs?: Stats;
	stat_buff_multipliers?: string[];
	talent_overrides?: Partial<Record<StatField, Stats>>[];
	keywords?: string[];
	conditional_keywords?: string[];
	proc_keywords?: string[];
	max_stacks?: number;
	duration?: number;
	active_duration?: number;
	cooldown_duration?: number;
	class_name?: string;
	proc_events?: Record<string, number | boolean>;
	conditional_stat_buffs_func?: true;
	conditional_keywords_func?: true;
	check_proc_func?: true;
	lerp_t_func?: true;
	min_max_step_func?: true;
}

interface FormatValue {
	format: string;
	text?: string;
	loc?: string;
	unresolved?: string;
}

interface RawTalent {
	display_name?: string;
	description?: string;
	icon?: string;
	format_values?: Record<string, FormatValue>;
	special_rules: string[] | Record<string, never>;
	buffs: RawLink[] | Record<string, never>;
}

interface RawLink {
	name: string;
	via: string;
	/** Set when the link ties the talent to part of the buff. */
	gate?: Gate;
	/** The parts of the buff only other talents turn on. */
	without?: Gate;
	/** The talent raises the buff's max stacks to this. */
	max_stacks?: number;
}

interface RawNode {
	/** The node's widget name, which parents refer to. */
	id: string;
	talent: string;
	type: string;
	cost: number;
	max_points: number;
	x: number;
	y: number;
	parents: string[] | Record<string, never>;
}

interface Raw {
	archetypes: Record<
		string,
		{
			nodes: RawNode[];
			talents: Record<string, RawTalent>;
		}
	>;
	buffs: Record<string, RawBuff>;
	stat_buff_types: Record<string, 'additive_multiplier' | 'multiplicative_multiplier' | 'value' | 'max_value'>;
}

// Empty Lua tables encode as {}.
const list = <T>(v: T[] | Record<string, never> | undefined): T[] => (Array.isArray(v) ? v : []);

const STAT_FIELDS = {
	stat_buffs: 'stats',
	conditional_stat_buffs: 'conditionalStats',
	proc_stat_buffs: 'procStats',
	lerped_stat_buffs: 'lerpedStats',
	conditional_lerped_stat_buffs: 'conditionalLerpedStats',
	stepped_stat_buffs: 'steppedStats',
	conditional_stepped_stat_buffs: 'conditionalSteppedStats'
} as const;
type StatField = keyof typeof STAT_FIELDS;

type Category = 'attackSpeed' | 'damage' | 'enemyDamageTaken';

// Stats that change outgoing damage (damage, rending, crits, power level,
// finesse, weakspots, damage against a target type or status) or attack speed.
// Cleave, impact and hit mass are left out.
const ATTACK_SPEED = /attack_speed$/;
const DAMAGE = /damage|rending|critical_strike_(chance|damage)|power_level|power_modifier|finesse|toxin_power/;
const NOT_DAMAGE = /taken|absorbed|permanent_damage|toughness_damage|overheat_explosion|max_health_damage|_by_|immunity/;
// Damage taken, as a debuff a talent puts on enemies. On the player these
// stats are defences, so they only count when they raise damage taken.
const DAMAGE_TAKEN = /damage_taken/;
const NOT_DAMAGE_TAKEN = /toughness|golden|segment|max_health|absorbed|_by_/;

// Keywords that change damage without a stat.
const DAMAGE_KEYWORDS = new Set([
	'allow_backstabbing',
	'allow_flanking',
	'armor_penetrating',
	'critical_strike_second_projectile',
	'guaranteed_critical_strike',
	'guaranteed_melee_critical_strike',
	'guaranteed_ranged_critical_strike',
	'guaranteed_smite_critical_strike',
	'guaranteed_weakspot_on_hit',
	'guaranteed_wind_slash_critical_strike',
	'weakspot_hit_gains_armor_penetration'
]);

// Buffs that change damage through a proc_func rather than a stat or keyword,
// kept with a made-up keyword (not one of the game's) the calculator acts on.
// They apply on every qualifying hit, so their proc events are left out.
const EFFECT_BUFFS: Record<string, string> = {
	// Hyper-Critical: a melee crit kills a human-sized enemy left with less
	// health than the hit's damage.
	broker_passive_melee_crit_instakill: 'melee_crit_instakill'
};

// Talents tied to all of a buff by a link talents.lua can only see part of.
const WHOLE_BUFFS: Record<string, string[]> = {
	// Raises the tag debuff's max stacks; its description quotes only
	// max_stacks, which other talents quote just to say "at max stacks".
	veteran_improved_tag_more_damage: ['veteran_improved_tag_debuff']
};

function category(stat: string): Category | undefined {
	if (ATTACK_SPEED.test(stat)) return 'attackSpeed';
	if (DAMAGE.test(stat) && !NOT_DAMAGE.test(stat)) return 'damage';
	if (DAMAGE_TAKEN.test(stat) && !NOT_DAMAGE_TAKEN.test(stat)) return 'enemyDamageTaken';
}

const raw: Raw = JSON.parse(await $`luajit ${root}scripts/talents.lua ${source}`.text());
const version = (await $`git -C ${source} log -1 --format=%s`.text()).trim();

// Whether a value raises damage taken: above 1 for a multiplier, above 0 for
// an additive modifier. A lerped or stepped stat counts by its largest end.
function raisesDamageTaken(stat: string, value: Stats[string]): boolean {
	const values = typeof value === 'number' ? [value] : value ? [value.min, value.max] : [];
	const base = raw.stat_buff_types[stat] === 'multiplicative_multiplier' ? 1 : 0;
	return values.some((v) => typeof v === 'number' && v > base);
}

function relevant(stat: string, value: Stats[string]): boolean {
	const c = category(stat);
	return c === 'enemyDamageTaken' ? raisesDamageTaken(stat, value) : c !== undefined;
}

function pickStats(stats: Stats | undefined): Stats | undefined {
	if (!stats || Array.isArray(stats)) return undefined;
	const kept = Object.entries(stats).filter(([stat, value]) => relevant(stat, value));
	return kept.length ? Object.fromEntries(kept.sort(([a], [b]) => a.localeCompare(b))) : undefined;
}

const usedStats = new Set<string>();

// The part of a buff a talent is tied to, when a link ties it to only part
// (a special rule, a quote in the description): whole fields, or some stats.
type Gate = Partial<Record<StatField | 'conditional_keywords', true | Record<string, true>>>;

function gated(stats: Stats | undefined, gate: true | Record<string, true> | undefined): Stats | undefined {
	if (!gate || !stats || Array.isArray(stats)) return undefined;
	return gate === true ? stats : Object.fromEntries(Object.entries(stats).filter(([s]) => gate[s]));
}

/** The stats less those `without` names. */
function ungated(stats: Stats | undefined, without: true | Record<string, true> | undefined): Stats | undefined {
	if (!without || !stats || Array.isArray(stats)) return stats;
	return without === true ? undefined : Object.fromEntries(Object.entries(stats).filter(([s]) => !without[s]));
}

function pickBuff({ name, via, gate, without, max_stacks }: RawLink) {
	const b = raw.buffs[name];
	const fields: Record<string, Stats> = {};
	for (const [field, key] of Object.entries(STAT_FIELDS) as [StatField, string][]) {
		const stats = pickStats(gate ? gated(b[field], gate[field]) : ungated(b[field], without?.[field]));
		if (stats) fields[key] = stats;
	}
	const tiers = list(gate ? [] : (b.talent_overrides as never[]))
		.map((tier: Partial<Record<StatField, Stats>>) => {
			const out: Record<string, Stats> = {};
			for (const [field, key] of Object.entries(STAT_FIELDS) as [StatField, string][]) {
				const stats = pickStats(tier[field]);
				if (stats) out[key] = stats;
			}
			return out;
		})
		.filter((t) => Object.keys(t).length);
	const multiplied = list(gate ? [] : b.stat_buff_multipliers).filter(
		// Only stats kept above: a multiplier of a stat that isn't scales nothing.
		(s) => Object.values(fields).some((stats) => s in stats) && category(s) !== 'enemyDamageTaken'
	);
	const keywords = (
		gate
			? gate.conditional_keywords
				? list(b.conditional_keywords)
				: []
			: [...list(b.keywords), ...(without?.conditional_keywords ? [] : list(b.conditional_keywords)), ...list(b.proc_keywords)]
	).filter((k) => DAMAGE_KEYWORDS.has(k));

	const effect = EFFECT_BUFFS[name];
	if (effect) return { name, via, keywords: [effect] };

	// A talent that only raises the max stacks still changes the buff.
	if (!Object.keys(fields).length && !tiers.length && !multiplied.length && !keywords.length)
		return max_stacks === undefined ? undefined : { name, via, maxStacks: max_stacks };

	for (const stats of [...Object.values(fields), ...tiers.flatMap((t) => Object.values(t))])
		for (const stat of Object.keys(stats)) usedStats.add(stat);
	for (const stat of multiplied) usedStats.add(stat);

	const procEvents = b.proc_events && !Array.isArray(b.proc_events) ? Object.keys(b.proc_events).sort() : [];
	return {
		name,
		via,
		...fields,
		tiers: tiers.length ? tiers : undefined,
		// Stats a function scales at runtime (by stamina, stacks and so on).
		scaledStats: multiplied.length ? multiplied.sort() : undefined,
		keywords: keywords.length ? keywords.sort() : undefined,
		maxStacks: max_stacks ?? b.max_stacks,
		duration: b.duration ?? b.active_duration,
		cooldown: b.cooldown_duration,
		procEvents: procEvents.length ? procEvents : undefined,
		// Set when a function decides when the stats apply.
		conditional: b.conditional_stat_buffs_func || b.check_proc_func || b.lerp_t_func || b.min_max_step_func || undefined
	};
}

interface DumpTalent {
	id: string;
	title?: string;
	description: string;
	tiers: { description_values: { values: Record<string, string> }[] }[];
}
const dump: { archetypes: { name: string; talents: DumpTalent[] }[] } = await Bun.file(textDump).json();
// Base stat nodes appear under every archetype, so look up by both.
const text = new Map(dump.archetypes.flatMap((a) => a.talents.map((t) => [`${a.name}/${t.id}`, t] as const)));

// The talent's in-game name and description at its first point (every talent
// we keep takes one point). The dump fills input keys with the dumping
// player's bindings; drop them.
function talentText(archetype: string, name: string) {
	const t = text.get(`${archetype}/${name}`);
	if (!t) return undefined;
	let description = t.description;
	for (const { values } of t.tiers[0]?.description_values ?? [])
		for (const [key, value] of Object.entries(values))
			if (key.startsWith('input_key') && value) description = description.replaceAll(` ${value}`, '');
	return { name: t.title, description: description.replace(/ {2,}/g, ' ').trim() };
}

// The node types a modifier hangs from: the nearest ancestor of that type is
// the talent it modifies (Rampage! for Channelled Aggression).
const MODIFIES: Record<string, string[]> = {
	ability_modifier: ['ability'],
	// The Sister Novitiate's choice modifiers hang from an ability_choice node.
	ability_choice_modifier: ['ability_choice', 'ability'],
	keystone_modifier: ['keystone'],
	tactical_modifier: ['tactical']
};

/** The talent a modifier node modifies, by walking up its parents breadth first. */
function modifiedTalent(nodes: RawNode[], node: RawNode): string | undefined {
	const want = MODIFIES[node.type];
	if (!want) return undefined;
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const seen = new Set<string>();
	let frontier = list(node.parents);
	while (frontier.length) {
		const next: string[] = [];
		for (const id of frontier) {
			if (seen.has(id)) continue;
			seen.add(id);
			const n = byId.get(id);
			if (!n) continue;
			if (want.includes(n.type)) return n.talent;
			next.push(...list(n.parents));
		}
		frontier = next;
	}
	return undefined;
}

const missingText: string[] = [];
const talents: Record<string, unknown> = {};
// How many times each base stat node sits on each archetype's tree.
const statNodeCounts: Record<string, Record<string, number>> = {};
const counts: Record<string, number> = {};
for (const [archetype, { nodes, talents: defs }] of Object.entries(raw.archetypes)) {
	for (const [name, t] of Object.entries(defs)) {
		const buffs = list(t.buffs)
			.map((b) => pickBuff(WHOLE_BUFFS[name]?.includes(b.name) ? { ...b, gate: undefined } : b))
			.filter((b) => b !== undefined);
		if (!buffs.length) continue;
		const node = nodes.find((n) => n.talent === name)!;
		const formatValues =
			t.format_values && !Array.isArray(t.format_values)
				? Object.fromEntries(
						Object.entries(t.format_values)
							.sort(([a], [b]) => a.localeCompare(b))
							.map(([k, v]) => [k, v.loc !== undefined ? { loc: v.loc } : v.text !== undefined ? v.text : null])
					)
				: undefined;
		const specialRules = list(t.special_rules);
		const loc = talentText(archetype, name);
		if (!loc) missingText.push(`${archetype}/${name}`);
		if (node.type === 'stat') {
			(statNodeCounts[name] ??= {})[archetype] = nodes.filter((n) => n.talent === name).length;
		}
		const parentId = modifiedTalent(nodes, node);
		talents[name] = {
			archetype,
			node: node.type,
			maxPoints: node.max_points,
			// The talent this modifies, which may have no damage buffs of its own
			// (and so no entry here): its name comes along.
			parent: parentId ? { id: parentId, name: talentText(archetype, parentId)?.name ?? parentId } : undefined,
			treeCounts: node.type === 'stat' ? statNodeCounts[name] : undefined,
			name: loc?.name,
			description: loc?.description,
			locKey: t.display_name,
			descKey: t.description,
			icon: t.icon,
			formatValues,
			specialRules: specialRules.length ? specialRules : undefined,
			buffs
		};
		counts[archetype] = (counts[archetype] ?? 0) + 1;
	}
}

const data = {
	source: version,
	// How each stat combines: additive_multiplier stats are summed, then added
	// to 1; multiplicative_multiplier stats multiply; value stats are summed.
	statTypes: Object.fromEntries([...usedStats].sort().map((s) => [s, raw.stat_buff_types[s] ?? null])),
	statCategories: Object.fromEntries([...usedStats].sort().map((s) => [s, category(s)])),
	talents
};

if (missingText.length) console.warn(`No text in ${textDump} for: ${missingText.join(', ')}`);

await Bun.write(out, JSON.stringify(data, null, '\t') + '\n');
console.log(
	`Wrote ${Object.keys(talents).length} talents (${Object.entries(counts)
		.map(([a, n]) => `${a} ${n}`)
		.join(', ')}) from "${version}" to ${out}`
);
