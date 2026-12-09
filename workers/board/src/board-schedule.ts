/**
 * When the server account fetches the board on its own. Maelstroms rotate on a
 * fixed cycle: a new one appears at about the time the current one leaves the
 * board, so the board is refreshed shortly after each maelstrom's `expiry`. If
 * no new maelstrom has shown up by then, it retries on an exponential backoff.
 *
 * Kept free of `cloudflare:workers` so it can be unit tested.
 */

/** Fetch this long after the current maelstrom leaves, giving Fatshark time to post the next one. */
export const MAELSTROM_REFRESH_DELAY_MS = 15_000;
/** The first retry delay when no new maelstrom is on the board yet. Doubles each time. */
export const INITIAL_BACKOFF_MS = 15_000;
/** The longest retry delay. */
export const MAX_BACKOFF_MS = 15 * 60_000;

export interface BoardSchedule {
	/** Epoch ms of the next scheduled board fetch. */
	at: number;
	/** The delay used for the last retry, or 0 when a maelstrom was found. */
	backoffMs: number;
}

/** The fields this module needs; `RawMission` satisfies it. */
interface MissionTimes {
	expiry: string;
	flags?: Record<string, unknown>;
}

export const isMaelstrom = (m: MissionTimes) => m.flags?.flash !== undefined;

/** When the next maelstrom still on the board leaves it (epoch ms), or null if none is. */
export function nextMaelstromExpiry(missions: MissionTimes[], now: number): number | null {
	let next: number | null = null;
	for (const m of missions) {
		const expiry = Number(m.expiry);
		if (isMaelstrom(m) && expiry > now && (next === null || expiry < next)) next = expiry;
	}
	return next;
}

/** The schedule after a scheduled fetch, given the board as it now stands. */
export function nextSchedule(missions: MissionTimes[], previous: BoardSchedule | undefined, now: number): BoardSchedule {
	const expiry = nextMaelstromExpiry(missions, now);
	if (expiry !== null) return { at: expiry + MAELSTROM_REFRESH_DELAY_MS, backoffMs: 0 };
	const backoffMs = previous?.backoffMs ? Math.min(previous.backoffMs * 2, MAX_BACKOFF_MS) : INITIAL_BACKOFF_MS;
	return { at: now + backoffMs, backoffMs };
}
