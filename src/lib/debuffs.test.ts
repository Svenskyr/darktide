import { expect, test } from "bun:test";
import debuffs from "./data/debuffs.json";
import weaponAttacks from "./data/weapon-attacks.json";

type Dot = {
  profile: string;
  interval: number | number[];
  duration?: number;
  maxStacks?: number;
  powerLevel: { perStack?: string; max?: number; value?: number };
  canCrit: boolean;
  canWeakspot: boolean;
};
const dots = debuffs.dots as Record<string, Dot>;
const profiles = debuffs.profiles as unknown as Record<
  string,
  { power_distribution: { attack: number | number[] }; stat_buffs?: string[] }
>;

// weapon_buff_templates.lua: the game's smoothstep of stacks / max_stacks, times 500.
const tickPower = (dot: Dot, stacks: number) => {
  const x = stacks / dot.maxStacks!;
  const scale =
    dot.powerLevel.perStack === "smoothstep" ? x * x * (3 - 2 * x) : x;
  return scale * dot.powerLevel.max!;
};

test("bleed: 16 stacks, a tick every 0.5s for 1.5s, smoothstep power", () => {
  const bleed = dots.bleed;
  expect(bleed.maxStacks).toBe(16);
  expect(bleed.interval).toBe(0.5);
  expect(bleed.duration).toBe(1.5);
  expect(bleed.profile).toBe("bleeding");
  expect(profiles.bleeding.power_distribution.attack).toBe(175);
  expect(tickPower(bleed, 16)).toBe(500);
  expect(tickPower(bleed, 8)).toBe(250);
});

test("burn and soulblaze stack to 31", () => {
  expect(dots.flamer_assault.maxStacks).toBe(31);
  expect(dots.flamer_assault.interval).toBe(0.5);
  expect(profiles.burning.stat_buffs).toEqual(["burning_damage"]);
  expect(dots.warp_fire.maxStacks).toBe(31);
  expect(dots.warp_fire.interval).toBe(0.75);
  expect(dots.warp_fire.duration).toBe(8);
});

test("toxin power scales linearly with stacks", () => {
  expect(dots.neurotoxin_interval_buff3.powerLevel).toEqual({
    perStack: "linear",
    max: 500,
  });
  expect(tickPower(dots.neurotoxin_interval_buff3, 15)).toBe(250);
});

test("ticks never crit or hit weakspots", () => {
  for (const dot of Object.values(dots)) {
    expect(dot.canCrit).toBe(false);
    expect(dot.canWeakspot).toBe(false);
  }
});

test("every tick profile is here or in weapon-attacks.json", () => {
  const known = new Set([
    ...Object.keys(profiles),
    ...Object.keys(weaponAttacks.profiles),
  ]);
  for (const dot of Object.values(dots))
    expect(known.has(dot.profile)).toBe(true);
});

test("brittleness: rending_debuff is 2.5% a stack, up to 16", () => {
  const rending = debuffs.debuffs.rending_debuff;
  expect(rending.stats).toEqual({ rending_multiplier: 0.025 });
  expect(rending.maxStacks).toBe(16);
  expect(rending.duration).toBe(5);
});

test("damage taken debuffs", () => {
  expect(debuffs.debuffs.veteran_improved_tag_debuff.stats).toEqual({
    damage_taken_multiplier: 1.05,
  });
  expect(debuffs.debuffs.psyker_smite_vulnerable_debuff.stats).toEqual({
    non_warp_damage_taken_multiplier: 1.25,
  });
  // The player's own penalty, not an enemy's.
  expect("broker_punk_rage_exhaustion" in debuffs.debuffs).toBe(false);
});

test("states name the talent stats and the buffs that make them", () => {
  expect(debuffs.states.burning.stats).toContain("damage_vs_burning");
  expect(debuffs.states.burning.buffs).toContain("flamer_assault");
  expect(debuffs.states.burning.buffs).toContain("warp_fire");
  expect(debuffs.states.electrocuted.keywords).toContain(
    "electrocuted_chain_lightning",
  );
  expect(debuffs.states.electrocuted.buffs).toContain("shock_grenade_interval");
  expect(debuffs.states.bleeding.buffs).toContain("bleed");
});
