import type { RawMission } from '../../workers/board/src/index.js';
import { MMT_WINDOW_MS } from '../../workers/board/src/mmt-window.js';
// Regenerate with `bun scripts/mission-names.ts`.
import names from './data/mission-names.json';

const MAPS: Record<string, string> = names.maps;
const MISSION_TYPES: Record<string, string> = names.missionTypes;
const CIRCUMSTANCES: Record<string, string[]> = names.circumstances;
const SIDE_MISSIONS: Record<string, string> = names.sideMissions;

/** A readable label for an internal id we have no in-game name for. */
export function humanize(id: string): string {
	const words = id.replace(/[_-]+/g, ' ').trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Board categories we don't show. */
const HIDDEN_CATEGORIES = new Set(['horde', 'expedition']);
export const isShownMission = (m: RawMission) => !HIDDEN_CATEGORIES.has(m.category ?? '');

/** The in-game map name, such as "Hab Dreyko" for `cm_habs`. */
export const mapName = (id: string) => MAPS[id] ?? humanize(id);

/** The mission type ("Assassination", "Raid", …) for a map, if we know it. */
export const missionType = (map: string): string | undefined => MISSION_TYPES[map];

/** The modifier tags of a circumstance, such as ["Hi-Intensity", "Shock Troop"]; none for `default`. */
export function circumstanceTags(id: string): string[] {
	if (id === 'default') return [];
	return CIRCUMSTANCES[id] ?? [humanize(id)];
}

/** The side mission's name, or `undefined` when there is none. */
export function sideMissionName(id: string | undefined): string | undefined {
	if (!id || id === 'no_side_mission') return undefined;
	return SIDE_MISSIONS[id] ?? humanize(id);
}

/** Difficulties from easiest to hardest. Auric is Damnation with the highest resistance. */
export const DIFFICULTIES = ['Sedition', 'Uprising', 'Malice', 'Heresy', 'Damnation', 'Auric'];

/** The difficulty's in-game name, from the mission's challenge and resistance. */
export function difficulty(m: RawMission): string {
	if (m.challenge >= 5 && m.resistance >= 5) return 'Auric';
	return DIFFICULTIES[Math.min(Math.max(m.challenge, 1), 5) - 1];
}

/** What each `extraRewards` key pays for. */
const BONUS_SOURCES: Record<string, string> = {
	circumstance: 'modifiers',
	sideMission: 'side mission'
};

export interface Bonus {
	/** Such as "modifiers" or "side mission". */
	source: string;
	amount: number;
}

/** Credits or XP paid on top of the base reward, by what pays them. */
export function bonuses(m: RawMission, kind: 'credits' | 'xp'): Bonus[] {
	return Object.entries(m.extraRewards ?? {})
		.map(([key, r]) => ({ source: BONUS_SOURCES[key] ?? humanize(key).toLowerCase(), amount: r[kind] ?? 0 }))
		.filter((b) => b.amount > 0);
}

/** Whether the mission is on the in-game board (`false` once it has expired). */
export const isActive = (m: RawMission, now: number) => Number(m.expiry) > now;

/** When players can no longer join the mission with `/mmt`, a while after it leaves the board. */
export const finalExpiry = (m: RawMission) => Number(m.expiry) + MMT_WINDOW_MS;

/** Whether players can still join the mission with `/mmt`. */
export const isJoinable = (m: RawMission, now: number) => finalExpiry(m) > now;

/** The chat command that joins the mission. */
export const mmtCommand = (m: RawMission) => `/mmt ${m.id}`;

/** The chat command that imports the mission. */
export const mmtImportCommand = (m: RawMission) => `/mmtimport ${m.id}`;

/**
 * Whole minutes until the mission expires, such as "20m", or since it expired,
 * such as "-20m". Rounds toward expiry, so a mission never shows "0m" while active.
 */
export function formatExpiry(m: RawMission, now: number): string {
	const ms = Number(m.expiry) - now;
	const minutes = ms > 0 ? Math.ceil(ms / 60_000) : Math.floor(ms / 60_000);
	return `${minutes}m`;
}

/** A short duration such as "45s", "12m" or "1h 05m". */
export function formatDuration(ms: number): string {
	const s = Math.max(0, Math.round(ms / 1000));
	if (s < 60) return `${s}s`;
	const m = Math.floor(s / 60);
	if (m < 60) return `${m}m`;
	return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/** "just now", "3 min ago", "2 h ago". */
export function formatAgo(ms: number): string {
	const m = Math.floor(ms / 60_000);
	if (m < 1) return 'just now';
	if (m < 60) return `${m} min ago`;
	return `${Math.floor(m / 60)} h ago`;
}

const numbers = new Intl.NumberFormat();
export const formatNumber = (n: number) => numbers.format(n);
