// Regenerates src/lib/data/perks.json from the game's scripts in
// REFERENCES/Darktide-Source-Code. Needs LuaJIT on the PATH.
//
//   bun scripts/perks.ts
//
// perks.lua evaluates the common melee and ranged weapon perks
// (weapon_traits/weapon_perks_*.lua) and their buff templates, and gives each
// perk's stat buffs and display value at tiers 1-4. This keeps every perk;
// `affectsDamage` marks the ones a damage calculator needs (damage, crits,
// weakspots, power, finesse, rending, cleave or attack speed). Stat names
// match talents.json, so perks and talents can be summed by stat.
//
// Every perk's buff applies only while its weapon is wielded
// (ConditionalFunctions.is_item_slot_wielded), so a melee perk never helps
// ranged attacks and the other way round. The game's scripts don't say which
// weapons can roll which perk (that's the backend's item data); every perk
// here is common to its slot.
//
// Names come from src/lib/data/item-names.json, by the perk's item id. The
// item ids aren't in the scripts either (the backend's item data maps them to
// traits), so ITEM_IDS below maps them by hand.
//
// It also checks that no curio perk (gadget_traits_common.lua) uses a stat
// that changes outgoing damage, and fails if one does.

import { $ } from 'bun';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const source = `${root}REFERENCES/Darktide-Source-Code`;
const out = `${root}src/lib/data/perks.json`;
const itemNames: Record<string, string> = await Bun.file(`${root}src/lib/data/item-names.json`).json();

type Stats = Record<string, number>;

interface RawTier {
	stat_buffs?: Stats;
	conditional_stat_buffs?: Stats;
	text: Record<string, string>;
}

interface RawPerk {
	slot: 'melee' | 'ranged';
	buffs: {
		name: string;
		class_name?: string;
		default_stat_buffs?: Stats;
		default_conditional_stat_buffs?: Stats;
		condition?: string | true;
		keywords?: string[];
		tiers: RawTier[];
	}[];
}

interface Raw {
	perks: Record<string, RawPerk>;
	gadget_stats: Record<string, Record<string, true>>;
	stat_buff_types: Record<string, 'additive_multiplier' | 'multiplicative_multiplier' | 'value' | 'max_value'>;
}

type Category = 'attackSpeed' | 'damage';

// As talents.ts: stats that change outgoing damage (damage, rending, crits,
// power level, finesse, weakspots, damage against a target type) or attack
// speed. Cleave stats count here too.
const ATTACK_SPEED = /attack_speed$/;
const DAMAGE = /damage|rending|critical_strike_(chance|damage)|power_level|power_modifier|finesse|toxin_power|cleave|hit_mass/;
const NOT_DAMAGE = /taken|absorbed|permanent_damage|toughness_damage|overheat_explosion|max_health_damage|_by_|immunity/;

function category(stat: string): Category | undefined {
	if (ATTACK_SPEED.test(stat)) return 'attackSpeed';
	if (DAMAGE.test(stat) && !NOT_DAMAGE.test(stat)) return 'damage';
}

// Perk item id (content/items/perks/<slot>_common/<this>) by trait name,
// after the trait's weapon_trait_[melee_common_|ranged_common_|ranged_]
// prefix.
const ITEM_IDS: Record<string, string> = {
	increase_crit_chance: 'wield_increase_crit_chance',
	increase_crit_damage: 'wield_increase_critical_strike_damage',
	increase_damage: 'wield_increase_damage',
	increase_damage_elites: 'wield_increase_elite_enemy_damage',
	increase_damage_hordes: 'wield_increase_horde_enemy_damage',
	increase_damage_specials: 'wield_increase_special_enemy_damage',
	increase_finesse: 'wield_increase_finesse_modifier',
	increase_impact: 'wield_increase_impact',
	increase_power: 'wield_increase_power_modifier',
	increase_stamina: 'wield_increase_stamina',
	increase_weakspot_damage: 'wield_increase_weakspot_damage',
	increased_reload_speed: 'wield_increase_reload_speed',
	reduce_sprint_cost: 'wield_reduce_sprint_cost',
	reduced_block_cost: 'wield_reduce_block_cost'
};

function itemId(name: string, slot: string): string | undefined {
	const rest = name.replace(/^weapon_trait_(melee_common_|ranged_common_|ranged_)?/, '');
	const armour = rest.match(/^wield_increased_(\w+)_damage$/);
	const id = armour ? `wield_increase_${armour[1]}_damage` : ITEM_IDS[rest];
	return id && `content/items/perks/${slot}_common/${id}`;
}

const raw: Raw = JSON.parse(await $`luajit ${root}scripts/perks.lua ${source}`.text());
const version = (await $`git -C ${source} log -1 --format=%s`.text()).trim();

const problems: string[] = [];
const usedStats = new Set<string>();
const perks: Record<string, unknown> = {};
const counts = { melee: 0, ranged: 0, damage: 0 };

for (const [name, perk] of Object.entries(raw.perks).sort(([a], [b]) => a.localeCompare(b))) {
	// Every perk gives one buff, and its tiers override only stat_buffs.
	if (perk.buffs.length !== 1) problems.push(`${name} gives ${perk.buffs.length} buffs`);
	const buff = perk.buffs[0]!;
	if (buff.tiers.length !== 4) problems.push(`${name} has ${buff.tiers.length} tiers`);
	if (buff.condition !== 'is_item_slot_wielded') problems.push(`${name}: condition ${buff.condition}`);
	if (buff.keywords?.length) problems.push(`${name} has keywords`);

	const tiers = buff.tiers.map((t, i) => {
		if (!t.stat_buffs || t.conditional_stat_buffs) problems.push(`${name} tier ${i + 1} has no stat_buffs`);
		const texts = Object.values(t.text);
		if (texts.length !== 1) problems.push(`${name} tier ${i + 1} has ${texts.length} format values`);
		return { stats: t.stat_buffs ?? {}, value: texts[0] };
	});
	const stats = [...new Set(tiers.flatMap((t) => Object.keys(t.stats)))].sort();
	for (const stat of stats) usedStats.add(stat);
	const affectsDamage = stats.some((s) => category(s) !== undefined);

	const id = itemId(name, perk.slot);
	const displayName = id && itemNames[id];
	if (!displayName) problems.push(`${name}: no name for item ${id}`);

	perks[name] = {
		slot: perk.slot,
		affectsDamage,
		name: displayName,
		itemId: id,
		buff: buff.name,
		stats,
		// Stat buffs (and the value the item's description shows) by tier, 1-4.
		tiers
	};
	counts[perk.slot]++;
	if (affectsDamage) counts.damage++;
}

// Perk items with a name but no trait in the scripts: removed perks the
// backend may still send on old items.
const mapped = new Set(Object.values(perks).map((p) => (p as { itemId?: string }).itemId));
const orphans = Object.keys(itemNames).filter(
	(id) => /^content\/items\/perks\/(melee|ranged)_common\//.test(id) && !mapped.has(id)
);

const curioDamage = Object.entries(raw.gadget_stats).flatMap(([name, stats]) =>
	Object.keys(stats)
		.filter((s) => category(s))
		.map((s) => `${name}.${s}`)
);
if (curioDamage.length) problems.push(`curio perks with damage stats: ${curioDamage.join(', ')}`);

if (problems.length) throw new Error(`perks.ts:\n  ${problems.join('\n  ')}`);

const data = {
	source: version,
	// How each stat combines, as in talents.json: additive_multiplier stats
	// are summed, then added to 1; multiplicative_multiplier stats multiply;
	// value stats are summed.
	statTypes: Object.fromEntries([...usedStats].sort().map((s) => [s, raw.stat_buff_types[s] ?? null])),
	statCategories: Object.fromEntries([...usedStats].sort().map((s) => [s, category(s) ?? null])),
	perks
};

await Bun.write(out, JSON.stringify(data, null, '\t') + '\n');
console.log(
	`Wrote ${Object.keys(perks).length} perks (melee ${counts.melee}, ranged ${counts.ranged}; ${counts.damage} affect damage) from "${version}" to ${out}`
);
if (orphans.length) console.log(`Perk items with no trait in the scripts: ${orphans.join(', ')}`);
