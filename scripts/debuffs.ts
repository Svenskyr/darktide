// Regenerates src/lib/data/debuffs.json from the game's scripts in
// REFERENCES/Darktide-Source-Code. Needs LuaJIT on the PATH.
//
//   bun scripts/debuffs.ts
//
// debuffs.lua evaluates every buff template and reads the damage over time
// out of each one's interval_func; this keeps what players put on enemies:
//
//   - dots: buffs whose ticks attack the enemy they sit on, with the damage
//     profile, power level (and how it scales with stacks), tick interval,
//     duration and stacking;
//   - debuffs: buffs that raise the damage the enemy takes (damage taken
//     multipliers, brittleness: rending_multiplier on the target);
//   - states: the enemy states talents key off (damage_vs_burning,
//     damage_vs_electrocuted, ...), the keywords that make them, and the
//     buffs that give those keywords;
//   - profiles: the damage profiles ticks use that src/lib/data/weapon-attacks.json
//     doesn't already have, in its format (game snake_case keys).
//
// Which talents reach each buff comes from scripts/talents.lua (run, not
// changed), the same reach talents.json uses.
//
// How a tick's damage works (attack.lua, damage_calculation.lua):
//   - Attack.execute(enemy, profile, power_level, damage_type, attack_type
//     "buff", attacking_unit = the player). Ticks pass no hit zone and no
//     critical strike, so they never crit or hit a weakspot (chain lightning
//     ticks hit center_mass, which is no weakspot either).
//   - power_level for stacking dots: stacks / max_stacks, through smoothstep
//     (x*x*(3-2x)) or not ("linear"), times 500. Power is clamped to 0..10000.
//   - The player's stats apply as for any attack, but attack_type "buff" is
//     neither melee nor ranged, so melee_/ranged_ stats don't; the profile's
//     stat_buffs (burning_damage) and power_stat_buffs (toxin_power) do. The
//     enemy's damage taken stats and brittleness apply.
//   - breed.dot_damage_multiplier[damage_type] scales the result (only
//     renegade_wizard has one).
//   - interval_stack_removal: once the duration runs out, each later tick
//     removes a stack after it hits, so the dot decays one stack per tick.
//     refresh_duration_on_stack restarts the duration on every new stack.
//     burning_duration on the attacker lengthens buffs with the burning
//     keyword.

import { $ } from "bun";

const root = new URL("..", import.meta.url).pathname.replace(
  /^\/([A-Za-z]:)/,
  "$1",
);
const source = `${root}REFERENCES/Darktide-Source-Code`;
const out = `${root}src/lib/data/debuffs.json`;
const weaponAttacks = `${root}src/lib/data/weapon-attacks.json`;

type Stats = Record<string, number | { min?: number; max?: number }>;

interface RawDot {
  function_path: string;
  chain_lightning?: true;
  profile?: string;
  power_level?: number;
  power_level_code?: string;
  stack_multiplier_code?: string;
  smoothstep_code?: string;
  power_level_by_breed_type?: Record<string, number[]>;
  power_level_random?: true;
  damage_type?: string;
  attack_type?: string;
  hit_zone?: string;
  passes_critical_strike?: true;
  passes_hit_zone?: true;
  minion_power_level?: true;
  has_tick_condition?: true;
}

interface RawBuff {
  path?: string;
  class_name?: string;
  interval?: number | [number, number];
  duration?: number;
  max_stacks?: number;
  max_stacks_cap?: number;
  refresh_duration_on_stack?: boolean;
  refresh_start_time_on_stack?: boolean;
  interval_stack_removal?: boolean;
  start_interval_on_apply?: boolean;
  conditional_infinite_duration?: true;
  keywords: string[] | Record<string, never>;
  conditional_keywords: string[] | Record<string, never>;
  conditional_stat_buffs_func?: true;
  conditional_source?: string;
  damage_percentage?: number;
  max_power_level?: number;
  max_charge_at_time?: number;
  stat_buffs?: Stats;
  conditional_stat_buffs?: Stats;
  proc_stat_buffs?: Stats;
  lerped_stat_buffs?: Stats;
  conditional_lerped_stat_buffs?: Stats;
  stepped_stat_buffs?: Stats;
  conditional_stepped_stat_buffs?: Stats;
  dot?: RawDot;
}

interface Raw {
  buffs: Record<string, RawBuff>;
  profiles: Record<string, Record<string, unknown>>;
  profile_buffs: Record<string, Record<string, Record<string, number>>>;
  player_liquid_buffs: Record<string, true>;
  target_stats: Record<string, true>;
  attacker_stats: Record<string, true>;
  stat_buff_types: Record<
    string,
    "additive_multiplier" | "multiplicative_multiplier" | "value" | "max_value"
  >;
  electrocuted_keywords: Record<string, true>;
  default_power_level: number;
}

interface RawTalents {
  archetypes: Record<
    string,
    {
      talents: Record<
        string,
        { buffs: { name: string }[] | Record<string, never> }
      >;
    }
  >;
}

const list = <T>(v: T[] | Record<string, never> | undefined): T[] =>
  Array.isArray(v) ? v : [];
const sorted = <T>(o: Record<string, T>) =>
  Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

const raw: Raw = JSON.parse(
  await $`luajit ${root}scripts/debuffs.lua ${source}`.text(),
);
const rawTalents: RawTalents = JSON.parse(
  await $`luajit ${root}scripts/talents.lua ${source}`.text(),
);
const version = (await $`git -C ${source} log -1 --format=%s`.text()).trim();

// Buff files for game modes, enemies and the player's own state: none of
// their buffs are put on enemies by players. Liquid areas are mostly enemy
// ones; the player's own are kept by name (player_liquid_buffs).
const NOT_PLAYER =
  /hordes|mutator|havoc|expedition|live_event|training_grounds|grudge_marks|minion_buff_templates|player_buff_templates|mission_objective/;

// Stats a player's own buff can also have (on the player they raise the
// player's damage). A buff with only these counts as a debuff if its name says
// it is one.
const DEBUFF_NAME =
  /debuff|brittleness|vulnerable|increase_damage_(taken|received)/;
// Player buffs that raise the player's own damage taken.
const SELF_PENALTIES = new Set(["broker_punk_rage_exhaustion"]);

const STAT_FIELDS = {
  stat_buffs: "stats",
  conditional_stat_buffs: "conditionalStats",
  proc_stat_buffs: "procStats",
  lerped_stat_buffs: "lerpedStats",
  conditional_lerped_stat_buffs: "conditionalLerpedStats",
  stepped_stat_buffs: "steppedStats",
  conditional_stepped_stat_buffs: "conditionalSteppedStats",
} as const;
type StatField = keyof typeof STAT_FIELDS;

// Enemy states, keyed the way talents.json's stats name them, and the
// attacker stats damage_calculation.lua gates on each.
const STATES = {
  burning: {
    keywords: ["burning"],
    stats: ["damage_vs_burning", "rending_vs_burning_multiplier"],
  },
  bleeding: {
    keywords: ["bleeding"],
    stats: ["damage_vs_bleeding", "melee_weakspot_damage_vs_bleeding"],
  },
  // MinionState.is_electrocuted: any keyword of the electrocuted group (set
  // below). _rending_multiplier reads only the plain electrocuted keyword.
  electrocuted: {
    keywords: [] as string[],
    stats: ["damage_vs_electrocuted", "rending_vs_electrocuted_multiplier"],
  },
  toxin: {
    keywords: ["toxin"],
    stats: ["melee_weakspot_damage_vs_toxin_status"],
  },
  // Staggered: the enemy has a stagger running (num_triggered_staggers > 0),
  // or a buff with count_as_staggered. The target's own damage_vs_staggered,
  // damage_vs_medium_staggered and damage_vs_heavy_staggered add to the
  // attacker's.
  staggered: {
    keywords: ["count_as_staggered"],
    stats: [
      "damage_vs_staggered",
      "damage_vs_medium_staggered",
      "damage_vs_heavy_staggered",
      "rending_vs_staggered_multiplier",
      "melee_rending_vs_staggered_multiplier",
      "ranged_weakspot_damage_vs_staggered",
      "melee_weakspot_damage_vs_staggered",
    ],
  },
};
STATES.electrocuted.keywords = Object.keys(raw.electrocuted_keywords).sort();

const isPlayerSide = (name: string, b: RawBuff) =>
  !!b.path &&
  !NOT_PLAYER.test(b.path) &&
  (!b.path.endsWith("liquid_area_buff_templates") ||
    name in raw.player_liquid_buffs);

// Which talents reach each buff.
const talentsOf = new Map<string, Set<string>>();
for (const { talents } of Object.values(rawTalents.archetypes))
  for (const [talent, t] of Object.entries(talents))
    for (const { name } of list(t.buffs)) {
      if (!talentsOf.has(name)) talentsOf.set(name, new Set());
      talentsOf.get(name)!.add(talent);
    }

// Profiles that put each buff on what they hit, with stacks per event.
const profilesOf = new Map<string, Record<string, Record<string, number>>>();
for (const [profile, events] of Object.entries(raw.profile_buffs))
  for (const [event, byBuff] of Object.entries(events))
    for (const [buff, stacks] of Object.entries(byBuff)) {
      if (!profilesOf.has(buff)) profilesOf.set(buff, {});
      (profilesOf.get(buff)![profile] ??= {})[event] = stacks;
    }

function appliedBy(name: string) {
  const talents = [...(talentsOf.get(name) ?? [])].sort();
  const profiles = profilesOf.get(name);
  if (!talents.length && !profiles) return undefined;
  return {
    talents: talents.length ? talents : undefined,
    profiles: profiles && sorted(profiles),
  };
}

// Whether a value raises damage taken: above 1 for a multiplier, above 0 for
// a modifier. Lerped and stepped stats count by either end.
function raisesDamage(stat: string, value: Stats[string]): boolean {
  const values = typeof value === "number" ? [value] : [value.min, value.max];
  const base =
    raw.stat_buff_types[stat] === "multiplicative_multiplier" ? 1 : 0;
  return values.some((v) => typeof v === "number" && v > base);
}

const isTargetStat = (stat: string) =>
  raw.target_stats[stat] || /^damage_taken_by_.+_multiplier$/.test(stat);
const isVictimOnly = (stat: string) =>
  isTargetStat(stat) && !raw.attacker_stats[stat];

/** The buff's stats the damage calculation reads from an enemy and that raise its damage taken. */
function targetStats(b: RawBuff) {
  const fields: Partial<Record<(typeof STAT_FIELDS)[StatField], Stats>> = {};
  for (const [field, key] of Object.entries(STAT_FIELDS) as [
    StatField,
    (typeof STAT_FIELDS)[StatField],
  ][]) {
    const stats = b[field];
    if (!stats || Array.isArray(stats)) continue;
    const kept = Object.entries(stats).filter(
      ([s, v]) => isTargetStat(s) && raisesDamage(s, v),
    );
    if (kept.length)
      fields[key] = Object.fromEntries(
        kept.sort(([x], [y]) => x.localeCompare(y)),
      );
  }
  return fields;
}

// What a conditional_stat_buffs_func checks, when it's one of the states.
function condition(b: RawBuff): string | undefined {
  if (!b.conditional_stat_buffs_func) return undefined;
  const src = b.conditional_source ?? "";
  if (/MinionState\.is_staggered/.test(src)) return "staggered";
  if (/MinionState\.is_electrocuted/.test(src)) return "electrocuted";
  return "code";
}

const usedStats = new Set<string>();
const usedProfiles = new Set<string>();

function stacking(b: RawBuff) {
  return {
    maxStacks: b.max_stacks,
    // max_stacks_cap only when it differs: past it, new stacks just refresh.
    maxStacksCap:
      b.max_stacks_cap !== b.max_stacks ? b.max_stacks_cap : undefined,
    duration: b.duration,
    refreshDurationOnStack:
      b.refresh_duration_on_stack || b.refresh_start_time_on_stack || undefined,
    // Past the duration, each tick removes a stack.
    decayPerTick: b.interval_stack_removal || undefined,
    // The duration can be held open by a keyword on the enemy (infinite_flamer_assault_debuff, ...).
    infiniteDurationKeyword: b.conditional_infinite_duration,
  };
}

// "smoothstep_multiplier * 500" with the game's smoothstep of stacks/max_stacks.
const STACK_MULTIPLIER = "template_context.stack_count / template.max_stacks";
const SMOOTHSTEP =
  "stack_multiplier * stack_multiplier * (3 - 2 * stack_multiplier)";

function powerLevel(name: string, d: RawDot, b: RawBuff) {
  const code = d.power_level_code ?? "";
  const stacked = code.match(
    /^(smoothstep_multiplier|stack_multiplier) \* (\d+(?:\.\d+)?)$/,
  );
  if (stacked) {
    if (d.stack_multiplier_code !== STACK_MULTIPLIER)
      throw new Error(
        `${name}: stack_multiplier is now ${d.stack_multiplier_code}`,
      );
    if (
      stacked[1] === "smoothstep_multiplier" &&
      d.smoothstep_code !== SMOOTHSTEP
    )
      throw new Error(
        `${name}: smoothstep_multiplier is now ${d.smoothstep_code}`,
      );
    return {
      perStack:
        stacked[1] === "smoothstep_multiplier" ? "smoothstep" : "linear",
      max: Number(stacked[2]),
    };
  }
  if (typeof d.power_level === "number") return { value: d.power_level };
  if (d.power_level_by_breed_type?.default)
    // Damnation and up use the last entry; random: x0.5 to x1.5.
    return {
      byChallenge: d.power_level_by_breed_type.default,
      random: d.power_level_random,
    };
  // holy: a share of the enemy's current health, capped.
  if (b.damage_percentage !== undefined)
    return {
      currentHealthFraction: b.damage_percentage,
      max: b.max_power_level,
      code,
    };
  return { code };
}

const dots: Record<string, unknown> = {};
const debuffs: Record<string, unknown> = {};

for (const [name, b] of Object.entries(raw.buffs).sort(([x], [y]) =>
  x.localeCompare(y),
)) {
  if (!isPlayerSide(name, b)) continue;
  const keywords = [
    ...list(b.keywords),
    ...list(b.conditional_keywords),
  ].sort();
  const stats = targetStats(b);
  const file = b.path!.replace("scripts/settings/buff/", "");

  const d = b.dot;
  if (d && !d.minion_power_level) {
    if (!d.profile)
      throw new Error(`${name}: no damage profile found in its interval_func`);
    usedProfiles.add(d.profile);
    const profileDamageType = raw.profiles[d.profile]?.damage_type as
      string | undefined;
    Object.values(stats).forEach((s) =>
      Object.keys(s).forEach((k) => usedStats.add(k)),
    );
    dots[name] = {
      file,
      profile: d.profile,
      damageType: d.damage_type ?? profileDamageType,
      attackType: d.attack_type,
      powerLevel: powerLevel(name, d, b),
      interval: b.interval,
      ...stacking(b),
      // Chain lightning ticks charge up over this many seconds (the profile's charge_level).
      chargeTime: d.chain_lightning ? b.max_charge_at_time : undefined,
      canCrit: !!d.passes_critical_strike,
      canWeakspot: !!d.passes_hit_zone,
      // Set when the tick also checks something at runtime (every 4th tick, ...).
      conditional: d.has_tick_condition,
      keywords: keywords.length ? keywords : undefined,
      ...stats,
      appliedBy: appliedBy(name),
    };
  }

  const statNames = Object.values(stats).flatMap((s) => Object.keys(s));
  const keyed = keywords.includes("count_as_staggered");
  const isDebuff =
    !SELF_PENALTIES.has(name) &&
    ((statNames.length &&
      (statNames.some(isVictimOnly) || DEBUFF_NAME.test(name))) ||
      (keyed && DEBUFF_NAME.test(name)));
  if (isDebuff) {
    statNames.forEach((s) => usedStats.add(s));
    debuffs[name] = {
      file,
      ...stats,
      condition: condition(b),
      ...stacking(b),
      keywords: keywords.length ? keywords : undefined,
      dot: name in dots || undefined,
      appliedBy: appliedBy(name),
    };
  }
}

// Buffs (dots and debuffs) that give each state's keywords.
const kept = { ...dots, ...debuffs } as Record<string, { keywords?: string[] }>;
const states = Object.fromEntries(
  Object.entries(STATES).map(([state, s]) => [
    state,
    {
      ...s,
      buffs: Object.keys(kept)
        .filter((n) => kept[n].keywords?.some((k) => s.keywords.includes(k)))
        .sort(),
    },
  ]),
);
for (const s of Object.values(STATES))
  s.stats.forEach((stat) => usedStats.add(stat));

// Profiles weapon-attacks.json already has are referenced, not copied.
const existing = new Set(
  Object.keys((await Bun.file(weaponAttacks).json()).profiles),
);
const reused = [...usedProfiles].filter((p) => existing.has(p)).sort();
const missing = [...usedProfiles].filter((p) => !existing.has(p)).sort();
const unknown = missing.filter((p) => !raw.profiles[p]);
if (unknown.length)
  throw new Error(`Profiles used but not dumped: ${unknown.join(", ")}`);

// As weapons.ts: no gore settings, targets keyed by 1-based index.
const cleanProfile = (profile: Record<string, unknown>) => {
  const { wounds_template: _w, name: _n, ...rest } = profile;
  if (Array.isArray(rest.targets))
    rest.targets = Object.fromEntries(
      rest.targets.map((t, i) => [String(i + 1), t]),
    );
  return rest;
};

const data = {
  source: version,
  defaultPowerLevel: raw.default_power_level,
  // How each stat combines (see talents.json).
  statTypes: Object.fromEntries(
    [...usedStats].sort().map((s) => [s, raw.stat_buff_types[s] ?? null]),
  ),
  states,
  dots,
  debuffs,
  // Tick profiles that aren't in weapon-attacks.json; the rest are there.
  profiles: Object.fromEntries(
    missing.map((p) => [p, cleanProfile(raw.profiles[p])]),
  ),
};

await Bun.write(out, JSON.stringify(data, null, "\t") + "\n");
console.log(
  `Wrote ${Object.keys(dots).length} dots, ${Object.keys(debuffs).length} debuffs and ${missing.length} profiles from "${version}" to ${out}`,
);
if (reused.length)
  console.log(`Profiles taken from weapon-attacks.json: ${reused.join(", ")}`);
