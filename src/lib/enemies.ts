// Enemy health, armour and hit zones, for damage and breakpoint maths.
//
// The data comes from the game's scripts: the breed files in
// scripts/settings/breed/breeds/ and the health table in
// scripts/settings/difficulty/minion_difficulty_settings.lua. The lookups
// below follow the game's own:
//
//   DifficultyManager.get_minion_max_health   health by challenge
//   Armor.armor_type (utilities/attack/armor.lua)          armour per hit zone
//   _hit_zone_damage_multiplier (damage_calculation.lua)  damage per hit zone
//
// Health and hit mass go by a difficulty's challenge, not the difficulty
// itself: Damnation and Auric are both challenge 5, so enemies have the same
// health on both. Havoc's extra health per rank isn't included.
//
// Regenerate the data with `bun scripts/enemies.ts`.

import data from './data/enemies.json';

export type ArmorType = 'unarmored' | 'armored' | 'resistant' | 'berserker' | 'super_armor' | 'disgustingly_resilient';
/** The armour a captain's void shield gives while it's up. */
export type ShieldArmorType = 'void_shield';
export type WeakspotType = 'headshot' | 'weakspot' | 'shield' | 'explosive_backpack';
/** The attack types an enemy's hit zone damage can depend on; any other uses `default`. */
export type AttackType = 'melee' | 'ranged' | 'explosion' | (string & {});

export interface Enemy {
	/** Breed name, such as `renegade_executor`. */
	id: string;
	/** Localization key for the in-game name. */
	locKey: string;
	/** `renegade` (Scab), `cultist` (Dreg) or `chaos`. */
	faction: string;
	/** Breed tags, such as `elite`, `special`, `monster` or `horde`. */
	tags: string[];
	boss?: boolean;
	/** Armour everywhere not in zoneArmor. */
	armor: ArmorType;
	/** Hit zones with armour of their own, such as a Mauler's Carapace head. */
	zoneArmor?: Partial<Record<string, ArmorType>>;
	/** Armour while the enemy's void shield is up; it replaces all other armour. */
	shieldArmor?: ShieldArmorType;
	weakspots?: Partial<Record<string, WeakspotType>>;
	/** Damage multipliers per hit zone, by attack type, with `default` as the fallback. */
	zoneDamage?: Partial<Record<string, Record<string, number>>>;
	/** Max health by challenge, from 1. Challenges past the end use the last entry. */
	health: number[];
	/** How much of a weapon's cleave the enemy takes up: one number, or one by challenge. */
	hitMass: number | number[];
	staggerResistance?: number;
	/** The most one hit can take, as a fraction of max health (0.2 = 20%). */
	maxHitPercent?: number;
	hitZones: string[];
}

export interface Difficulty {
	name: 'uprising' | 'malice' | 'heresy' | 'damnation' | 'auric';
	challenge: number;
	resistance: number;
	auric: boolean;
}

export type DifficultyName = Difficulty['name'];

/** The difficulties on the mission board, easiest first. */
export const DIFFICULTIES = data.difficulties as Difficulty[];

/** Every enemy, by breed name. */
export const ENEMIES: Record<string, Enemy> = Object.fromEntries(
	Object.entries(data.enemies).map(([id, e]) => [id, { id, ...e } as Enemy])
);

/** The game scripts version the data came from. */
export const ENEMY_DATA_SOURCE = data.source;

const challengeOf = (difficulty: DifficultyName | number) =>
	typeof difficulty === 'number' ? difficulty : DIFFICULTIES.find((d) => d.name === difficulty)!.challenge;

/** An entry of a table by challenge, as DifficultyManager.get_table_entry_by_challenge does. */
const byChallenge = <T>(table: T[], challenge: number) => table[Math.min(table.length, Math.max(1, challenge)) - 1];

/** An enemy's max health on a difficulty, or at a challenge level. */
export const enemyHealth = (enemy: Enemy, difficulty: DifficultyName | number) =>
	byChallenge(enemy.health, challengeOf(difficulty));

/** An enemy's hit mass on a difficulty, or at a challenge level. */
export const enemyHitMass = (enemy: Enemy, difficulty: DifficultyName | number) =>
	typeof enemy.hitMass === 'number' ? enemy.hitMass : byChallenge(enemy.hitMass, challengeOf(difficulty));

/**
 * The armour a hit on a zone meets. A void shield, while up, covers the whole
 * enemy. Impact (stagger) ignores hit zone armour.
 */
export function zoneArmor(
	enemy: Enemy,
	zone: string,
	{ attackType, shieldUp = false }: { attackType?: AttackType | 'impact'; shieldUp?: boolean } = {}
): ArmorType | ShieldArmorType {
	if (shieldUp && enemy.shieldArmor) return enemy.shieldArmor;
	if (attackType === 'impact') return enemy.armor;
	return enemy.zoneArmor?.[zone] ?? enemy.armor;
}

/** How much a hit zone multiplies damage from an attack type, such as 0.5 for ranged hits to a Mauler's lower arm. */
export function zoneDamageMultiplier(enemy: Enemy, zone: string, attackType: AttackType): number {
	const table = enemy.zoneDamage;
	if (!table) return 1;
	const byType = table[attackType] ?? table.default;
	return byType?.[zone] ?? table.default?.[zone] ?? 1;
}

/** Whether a zone is a weakspot, and of which kind (`headshot` for most heads). */
export const weakspot = (enemy: Enemy, zone: string): WeakspotType | undefined => enemy.weakspots?.[zone];

/** The most damage one hit can do at a given max health: monsters like the twin captains cap it. */
export const maxHitDamage = (enemy: Enemy, maxHealth: number) =>
	enemy.maxHitPercent === undefined ? Infinity : maxHealth * enemy.maxHitPercent;

// The game's localized names aren't in its scripts. These are the English
// names; enemies missing here fall back to their breed name.
const NAMES: Record<string, string> = {
	chaos_beast_of_nurgle: 'Beast of Nurgle',
	chaos_daemonhost: 'Daemonhost',
	chaos_hound: 'Pox Hound',
	chaos_newly_infected: 'Groaner',
	chaos_ogryn_bulwark: 'Bulwark',
	chaos_ogryn_executor: 'Crusher',
	chaos_ogryn_gunner: 'Reaper',
	chaos_plague_ogryn: 'Plague Ogryn',
	chaos_poxwalker: 'Poxwalker',
	chaos_poxwalker_bomber: 'Poxburster',
	chaos_spawn: 'Chaos Spawn',
	cultist_assault: 'Dreg Stalker',
	cultist_berzerker: 'Dreg Rager',
	cultist_flamer: 'Dreg Tox Flamer',
	cultist_grenadier: 'Dreg Tox Bomber',
	cultist_gunner: 'Dreg Gunner',
	cultist_melee: 'Dreg Bruiser',
	cultist_mutant: 'Mutant',
	cultist_shocktrooper: 'Dreg Shotgunner',
	renegade_assault: 'Scab Stalker',
	renegade_berzerker: 'Scab Rager',
	renegade_captain: 'Scab Captain',
	renegade_executor: 'Scab Mauler',
	renegade_flamer: 'Scab Flamer',
	renegade_grenadier: 'Scab Bomber',
	renegade_gunner: 'Scab Gunner',
	renegade_melee: 'Scab Bruiser',
	renegade_netgunner: 'Scab Trapper',
	renegade_rifleman: 'Scab Shooter',
	renegade_shocktrooper: 'Scab Shotgunner',
	renegade_sniper: 'Scab Sniper'
};

/** An enemy's English name, or its breed name if we don't have one. */
export const enemyName = (id: string) => NAMES[id] ?? id;
