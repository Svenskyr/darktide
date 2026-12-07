// Browser-side armoury (Brunt's Armoury) client. The game API allows any
// origin, so like token refresh this goes straight from the browser to
// Fatshark: the access token never reaches our Worker.
//
// Offers rotate every hour, so one sync fetches the character list and every
// character's storefront, and the result is cached in IndexedDB until the
// rotation ends.
//
// The endpoints and response shapes match what the Armoury Exchange extension
// (REFERENCES/dt-exchange) uses. Parsing is still defensive and the raw
// responses are kept in the cache. Normalising on read means a parsing
// fix also applies to data that's already cached.

import { validSession, type Session } from './fatshark.js';
import { idbDeletePrefix, idbGet, idbSet } from './idb.js';
import type { BaseStat } from './weapon-stats.js';

const GAME_API = 'https://bsp-td-prod.atoma.cloud';
const HOUR_MS = 3_600_000;
/** Bump when the cached record's layout changes, so old records are refetched. */
const CACHE_VERSION = 2;

export interface CachedArmoury {
	version: number;
	sub: string;
	fetchedAt: number;
	/** Epoch ms when the offers rotate and the cache should be refetched. */
	expiresAt: number;
	characters: CachedCharacter[];
}

export interface CachedCharacter {
	id: string;
	name: string;
	archetype: string;
	level: number | null;
	/** The storefront response as Fatshark sent it, or null if that fetch failed. */
	storefront: unknown;
	/** Why the storefront couldn't be fetched, if it couldn't. */
	error?: string;
}

export interface Offer {
	id: string;
	/** Master item id, such as `content/items/weapons/player/ranged/lasgun_p1_m1`. */
	itemId: string;
	/** The weapon template or curio name: the item id's last segment, such as `lasgun_p1_m1`. */
	template: string;
	slot: Slot;
	price: number | null;
	currency: string;
	rarity: number | null;
	/** The rating shown in game ("Rating 100"). */
	itemLevel: number | null;
	/** The item's base stats rating, which a curio's Power Level comes from. */
	baseItemLevel: number | null;
	traits: Blessing[];
	perks: Blessing[];
	/** A weapon's stats, in the order the game lists them. Empty for curios. */
	stats: BaseStat[];
	purchased: boolean;
}

export type Slot = 'melee' | 'ranged' | 'curio' | 'other';

export interface Blessing {
	id: string;
	rarity: number | null;
	/** Where a curio blessing's effect sits in its range, from 0 to 1. Weapon blessings don't have one. */
	value: number | null;
}

export class ArmouryError extends Error {
	constructor(
		message: string,
		readonly status?: number
	) {
		super(message);
	}
}

const cacheKey = (sub: string) => `armoury:${sub}`;

/** The cached armoury for this account, even if it has expired. */
export async function loadCachedArmoury(sub: string): Promise<CachedArmoury | null> {
	const cached = await idbGet<CachedArmoury>(cacheKey(sub));
	return cached?.version === CACHE_VERSION ? cached : null;
}

export function clearArmouryCache(): Promise<undefined> {
	return idbDeletePrefix('armoury:');
}

/**
 * The armoury for the signed-in account: from the cache while the current
 * rotation lasts, otherwise fetched from Fatshark and cached. Returns null if
 * the session has ended.
 */
export async function getArmoury({ force = false } = {}): Promise<CachedArmoury | null> {
	let session = await validSession();
	if (!session) return null;

	if (!force) {
		const cached = await loadCachedArmoury(session.sub);
		if (cached && Date.now() < cached.expiresAt) return cached;
	}

	let armoury: CachedArmoury;
	try {
		armoury = await fetchArmoury(session);
	} catch (e) {
		// The token may have been revoked before it expired: refresh once and retry.
		if (!(e instanceof ArmouryError && (e.status === 401 || e.status === 403))) throw e;
		session = await validSession({ force: true });
		if (!session) return null;
		armoury = await fetchArmoury(session);
	}
	await idbSet(cacheKey(session.sub), armoury);
	return armoury;
}

async function gameGet(session: Session, path: string): Promise<unknown> {
	const res = await fetch(`${GAME_API}${path}`, {
		headers: { authorization: `Bearer ${session.accessToken}` }
	});
	if (!res.ok) {
		// The body usually says why (a missing permission, an unknown route, and so on).
		const detail = (await res.text().catch(() => '')).trim().slice(0, 300);
		throw new ArmouryError(
			`${path.split('?')[0]} failed with HTTP ${res.status}${detail ? `: ${detail}` : ''}`,
			res.status
		);
	}
	return res.json();
}

async function fetchArmoury(session: Session): Promise<CachedArmoury> {
	const sub = encodeURIComponent(session.sub);
	// The portal's account summary lists the characters. `/data/{sub}/characters`
	// is what the game uses, but it answers 403 to portal tokens.
	const characters = parseCharacters(await gameGet(session, `/web/${sub}/summary`));

	// Each character has its own hourly offers. One failed storefront shouldn't
	// hide the others, but an auth failure should reach the caller so it can retry.
	const withOffers = await Promise.all(
		characters.map(async (c): Promise<CachedCharacter> => {
			const query = new URLSearchParams({ accountId: session.sub, characterId: c.id, personal: 'true' });
			try {
				const storefront = await gameGet(
					session,
					`/store/storefront/credits_store_${encodeURIComponent(c.archetype)}?${query}`
				);
				return { ...c, storefront };
			} catch (e) {
				if (e instanceof ArmouryError && (e.status === 401 || e.status === 403)) throw e;
				return { ...c, storefront: null, error: e instanceof Error ? e.message : String(e) };
			}
		})
	);

	const now = Date.now();
	const rotationEnds = withOffers.map((c) => rotationEnd(c.storefront)).filter((t) => t > now);
	return {
		version: CACHE_VERSION,
		sub: session.sub,
		fetchedAt: now,
		// Refetch when the first character's offers rotate, or on the hour if the API didn't say.
		expiresAt: rotationEnds.length ? Math.min(...rotationEnds) : Math.floor(now / HOUR_MS + 1) * HOUR_MS,
		characters: withOffers
	};
}

// --- Parsing. Everything below takes `unknown` and never throws. ---

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined);
const num = (v: unknown) => {
	const n = typeof v === 'string' ? Number(v) : v;
	return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const get = (v: unknown, ...path: string[]): unknown =>
	path.reduce<unknown>((o, k) => (isObj(o) ? o[k] : undefined), v);

function parseCharacters(body: unknown): Omit<CachedCharacter, 'storefront'>[] {
	const list = get(body, 'characters') ?? body;
	if (!Array.isArray(list)) throw new ArmouryError('The character list had an unexpected shape');
	return list.flatMap((c) => {
		const id = str(get(c, 'id'));
		const archetype = str(get(c, 'archetype')) ?? str(get(c, 'profile', 'archetype'));
		if (!id || !archetype) return [];
		const name = str(get(c, 'name')) ?? str(get(c, 'profile', 'name')) ?? id;
		return [{ id, archetype, name, level: num(get(c, 'level')) }];
	});
}

/** When this storefront's offers rotate (epoch ms), or 0 if the response doesn't say. */
function rotationEnd(storefront: unknown): number {
	for (const path of [
		['currentRotationEnd'],
		['data', 'currentRotationEnd'],
		['personal', 'currentRotationEnd'],
		['catalog', 'validTo']
	]) {
		const t = num(get(storefront, ...path));
		if (t) return t;
	}
	return 0;
}

/** The character's hourly offers from a storefront response. */
export function parseOffers(storefront: unknown): Offer[] {
	const list = [get(storefront, 'personal'), get(storefront, 'data', 'personal'), get(storefront, 'offers')].find(
		Array.isArray
	);
	return (list ?? []).flatMap((o, i) => {
		const description = get(o, 'description');
		const itemId = str(get(description, 'id')) ?? '';
		if (!itemId) return [];
		const overrides = get(description, 'overrides');
		return [
			{
				id: str(get(o, 'offerId')) ?? `${i}`,
				itemId,
				template: itemId.slice(itemId.lastIndexOf('/') + 1),
				slot: slotOf(itemId, str(get(description, 'type'))),
				price: num(get(o, 'price', 'amount', 'amount')),
				currency: str(get(o, 'price', 'amount', 'type')) ?? 'credits',
				rarity: num(get(overrides, 'rarity')),
				itemLevel: num(get(overrides, 'itemLevel')) ?? num(get(overrides, 'baseItemLevel')),
				baseItemLevel: num(get(overrides, 'baseItemLevel')),
				traits: blessings(get(overrides, 'traits')),
				perks: blessings(get(overrides, 'perks')),
				stats: baseStats(get(overrides, 'base_stats')),
				purchased: str(get(o, 'state')) === 'completed'
			}
		];
	});
}

function blessings(v: unknown): Blessing[] {
	if (!Array.isArray(v)) return [];
	return v.flatMap((b) => {
		const id = str(get(b, 'id'));
		return id ? [{ id, rarity: num(get(b, 'rarity')), value: num(get(b, 'value')) }] : [];
	});
}

function baseStats(v: unknown): BaseStat[] {
	if (!Array.isArray(v)) return [];
	return v.flatMap((s) => {
		const id = str(get(s, 'name'));
		const value = num(get(s, 'value'));
		return id && value !== null ? [{ id, value }] : [];
	});
}

function slotOf(itemId: string, type: string | undefined): Slot {
	if (itemId.includes('/weapons/player/melee/')) return 'melee';
	if (itemId.includes('/weapons/player/ranged/')) return 'ranged';
	if (type === 'gadget' || /\/(gadgets|curios)\//.test(itemId)) return 'curio';
	return 'other';
}

const RARITIES = ['', 'Profane', 'Redeemed', 'Anointed', 'Exalted', 'Transcendant'];
export const rarityName = (r: number | null) => (r !== null && RARITIES[r]) || '';

/** Blessing and perk tiers are shown as Roman numerals in game. */
const TIERS = ['', 'I', 'II', 'III', 'IV', 'V'];
export const tierName = (r: number | null) => (r !== null && TIERS[r]) || '';
