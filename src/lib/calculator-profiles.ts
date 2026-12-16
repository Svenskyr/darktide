// Saved builds: loadouts (class, talents, weapon) kept by name in
// localStorage, and their build codes. A profile is plain JSON, sanitized on
// load like a shared URL, so one saved before a game patch still loads, less
// whatever the patch took out.

import { activeBuffs } from './buffs.js';
import { decodeBuild, encodeBuild, type CodedBuild, type Loadout } from './build-code.js';
import { buildSelection, sanitizeSetup, type CalculatorState, type Setup } from './calculator-state.js';

export interface Profile extends Loadout {
	id: string;
	name: string;
	/** When it was last saved, in ms. */
	updated: number;
}

const STORAGE_KEY = 'calculator-profiles';
const STORAGE_VERSION = 1;

/** The loadout part of a setup, copied. */
export const loadoutOf = (s: Loadout): Loadout =>
	JSON.parse(
		JSON.stringify({
			archetype: s.archetype,
			tree: s.tree,
			weapon: s.weapon,
			stats: s.stats,
			perks: s.perks,
			blessings: s.blessings
		})
	);

/** A loadout from untrusted input, sanitized as a setup is. */
export const sanitizeLoadout = (raw: unknown): Loadout => loadoutOf(sanitizeSetup(raw));

/**
 * The state with a loadout put in place; target and the chain are kept, and so
 * are the buffs unless the loadout has its own (a build code's).
 */
export const withLoadout = (state: CalculatorState, loadout: CodedBuild): CalculatorState => ({
	...state,
	...sanitizeLoadout(loadout),
	buffs: loadout.buffs ? sanitizeSetup(loadout).buffs : state.buffs
});

/** Whether a setup's loadout is the same as a profile's. */
export const sameLoadout = (a: Loadout, b: Loadout) => JSON.stringify(loadoutOf(a)) === JSON.stringify(loadoutOf(b));

/** A setup's code: its loadout and the buffs it has on. */
export const buildCode = (s: Setup) => encodeBuild({ ...loadoutOf(s), buffs: activeBuffs(buildSelection(s)) });

/** A sanitized build from a code, or null for one that isn't a code. */
export function loadoutFromCode(code: string): CodedBuild | null {
	const raw = decodeBuild(code);
	if (!raw) return null;
	const loadout = sanitizeLoadout(raw);
	return raw.buffs ? { ...loadout, buffs: sanitizeSetup(raw).buffs } : loadout;
}

export function loadProfiles(storage: Pick<Storage, 'getItem'> = localStorage): Profile[] {
	try {
		const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
		if (saved?.v !== STORAGE_VERSION || !Array.isArray(saved.profiles)) return [];
		return saved.profiles
			.filter((p: unknown) => p && typeof p === 'object')
			.map((p: Record<string, unknown>) => ({
				id: typeof p.id === 'string' ? p.id : crypto.randomUUID(),
				name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Untitled',
				updated: typeof p.updated === 'number' ? p.updated : 0,
				...sanitizeLoadout(p)
			}));
	} catch {
		// Unreadable profiles are dropped rather than breaking the page.
		return [];
	}
}

export function saveProfiles(profiles: Profile[], storage: Pick<Storage, 'setItem'> = localStorage) {
	storage.setItem(STORAGE_KEY, JSON.stringify({ v: STORAGE_VERSION, profiles }));
}

/** The profiles with a loadout saved under a name: over the profile of that name if there is one. */
export function saveProfile(profiles: Profile[], name: string, loadout: Loadout, now = Date.now()): Profile[] {
	const trimmed = name.trim() || 'Untitled';
	const existing = profiles.find((p) => p.name === trimmed);
	const profile: Profile = { id: existing?.id ?? crypto.randomUUID(), name: trimmed, updated: now, ...loadoutOf(loadout) };
	return existing ? profiles.map((p) => (p === existing ? profile : p)) : [...profiles, profile];
}
