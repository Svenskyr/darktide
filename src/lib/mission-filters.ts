// Filters for the mission board, modelled on darktide-mission's sidebar. Each
// option can be ignored, included or excluded:
//
// - An excluded option hides every mission that has it.
// - Within a group, a mission passes if it has any included option. Modifiers
//   can be set to need all included options instead, since a mission has
//   several of them ("Hi-Intensity" and "Shock Troop").
// - A mission is shown when it passes every group.

import type { RawMission } from '../../workers/board/src/index.js';
import {
	DIFFICULTIES,
	circumstanceTags,
	difficulty,
	humanize,
	isActive,
	mapName,
	missionType,
	sideMissionName
} from './missions.js';

export type OptionState = 'include' | 'exclude';

export const GROUPS = ['status', 'difficulty', 'category', 'sideMission', 'modifier', 'type', 'map'] as const;
export type GroupId = (typeof GROUPS)[number];

export interface MissionFilters {
	/** Options that aren't ignored, by group and option value. */
	options: Record<GroupId, Record<string, OptionState>>;
	/** Whether a mission needs any or all of the included modifiers. */
	modifierMode: 'any' | 'all';
}

export const emptyFilters = (): MissionFilters => ({
	options: Object.fromEntries(GROUPS.map((g) => [g, {}])) as MissionFilters['options'],
	modifierMode: 'all'
});

export const GROUP_TITLES: Record<GroupId, string> = {
	status: 'Status',
	difficulty: 'Difficulty',
	category: 'Category',
	sideMission: 'Side mission',
	modifier: 'Modifiers',
	type: 'Mission type',
	map: 'Map'
};

const NO_SIDE_MISSION = 'none';
const NO_MODIFIERS = 'None';

/** A mission's values in a group. Every group has one value, except modifiers. */
export function missionValues(m: RawMission, group: GroupId, now: number): string[] {
	switch (group) {
		case 'status':
			return [isActive(m, now) ? 'active' : 'expired'];
		case 'difficulty':
			return [difficulty(m)];
		case 'category':
			return [m.category ?? 'other'];
		case 'sideMission':
			return [sideMissionName(m.sideMission) ? m.sideMission! : NO_SIDE_MISSION];
		case 'modifier': {
			const tags = circumstanceTags(m.circumstance);
			return tags.length ? tags : [NO_MODIFIERS];
		}
		case 'type':
			return [missionType(m.map) ?? 'Unknown'];
		case 'map':
			return [m.map];
	}
}

export function optionLabel(group: GroupId, value: string): string {
	switch (group) {
		case 'status':
		case 'category':
			return humanize(value);
		case 'sideMission':
			return value === NO_SIDE_MISSION ? 'None' : (sideMissionName(value) ?? value);
		case 'map':
			return mapName(value);
		default:
			return value;
	}
}

/** How options sort in their group: in game order where there is one, otherwise by label. */
function optionRank(group: GroupId, value: string): number {
	if (group === 'status') return value === 'active' ? 0 : 1;
	if (group === 'difficulty') return DIFFICULTIES.indexOf(value);
	if (group === 'sideMission' || group === 'modifier') return value === NO_SIDE_MISSION || value === NO_MODIFIERS ? 0 : 1;
	return 0;
}

export function matches(m: RawMission, filters: MissionFilters, now: number): boolean {
	return GROUPS.every((group) => {
		const options = filters.options[group];
		const values = missionValues(m, group, now);
		if (values.some((v) => options[v] === 'exclude')) return false;
		const included = Object.keys(options).filter((v) => options[v] === 'include');
		if (included.length === 0) return true;
		return group === 'modifier' && filters.modifierMode === 'all'
			? included.every((v) => values.includes(v))
			: included.some((v) => values.includes(v));
	});
}

export interface FilterOption {
	value: string;
	label: string;
	/** Missions on the board with this option. */
	count: number;
	state: OptionState | undefined;
}

/**
 * Each group's options: those on the board, plus any set in the filters, so a
 * saved filter stays visible after its missions leave the board.
 */
export function filterOptions(missions: RawMission[], filters: MissionFilters, now: number) {
	return GROUPS.map((group) => {
		const counts = new Map<string, number>();
		for (const v of Object.keys(filters.options[group])) counts.set(v, 0);
		for (const m of missions) {
			for (const v of missionValues(m, group, now)) counts.set(v, (counts.get(v) ?? 0) + 1);
		}
		const options: FilterOption[] = [...counts].map(([value, count]) => ({
			value,
			label: optionLabel(group, value),
			count,
			state: filters.options[group][value]
		}));
		options.sort(
			(a, b) => optionRank(group, a.value) - optionRank(group, b.value) || a.label.localeCompare(b.label)
		);
		return { group, title: GROUP_TITLES[group], options };
	});
}

/** Ignored → included → excluded → ignored. */
export function cycleOption(filters: MissionFilters, group: GroupId, value: string) {
	const options = filters.options[group];
	const state = options[value];
	if (state === undefined) options[value] = 'include';
	else if (state === 'include') options[value] = 'exclude';
	else delete options[value];
}

export const isEmpty = (filters: MissionFilters) =>
	GROUPS.every((g) => Object.keys(filters.options[g]).length === 0);

// --- Saving. Filters live in localStorage. ---

const STORAGE_KEY = 'mission-filters';

export function loadFilters(): MissionFilters {
	const filters = emptyFilters();
	try {
		const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
		if (saved?.modifierMode === 'any') filters.modifierMode = 'any';
		for (const g of GROUPS) {
			for (const [v, s] of Object.entries(saved?.options?.[g] ?? {})) {
				if (s === 'include' || s === 'exclude') filters.options[g][v] = s;
			}
		}
	} catch {
		// Unreadable filters are dropped rather than breaking the page.
	}
	return filters;
}

export function saveFilters(filters: MissionFilters) {
	localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
}
