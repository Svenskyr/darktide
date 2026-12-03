import { DurableObject } from 'cloudflare:workers';

const MISSION_BOARD_URL = 'https://bsp-td-prod.atoma.cloud/mission-board';

/** Don't fetch from Fatshark more often than this when the last fetch succeeded. */
const MIN_FETCH_INTERVAL_MS = 60_000;
/**
 * Don't try again sooner than this after a failed fetch. This stops anyone who
 * sends invalid tokens from making us hit Fatshark on every request.
 */
const FAILURE_BACKOFF_MS = 15_000;

/**
 * One mission as the mission board API returns it. Fields not listed here are
 * still stored. Avoid `unknown` and recursive types: Workers RPC types those as
 * `never` or fails to resolve them.
 */
export interface RawMission {
	id: string;
	map: string;
	circumstance: string;
	challenge: number;
	resistance: number;
	credits: number;
	xp: number;
	extraRewards: Record<string, { credits?: number; xp?: number }>;
	/** Observed values are always `{}`. */
	flags?: Record<string, Record<string, never>>;
	sideMission?: string;
	category?: string;
	/** Epoch milliseconds, as a string. */
	start: string;
	/** Epoch milliseconds, as a string. */
	expiry: string;
	requiredLevel?: number;
	missionGiver?: string;
}

export interface BoardSnapshot {
	missions: RawMission[];
	/** When the last successful fetch from Fatshark happened (epoch ms), or 0 if never. */
	fetchedAt: number;
	/** The `refreshAt` value from the last response (epoch ms), or 0 if unknown. */
	refreshAt: number;
}

export type RefreshResult =
	| { status: 'refreshed'; board: BoardSnapshot }
	| { status: 'fresh'; board: BoardSnapshot }
	| { status: 'backoff'; board: BoardSnapshot }
	| { status: 'rejected'; httpStatus: number; board: BoardSnapshot };

const STATE_KEY = 'board';
const LAST_ATTEMPT_KEY = 'lastAttempt';

/**
 * The one shared mission board. Use a single instance (`idFromName('global')`).
 *
 * Visitors read the stored board with `get()`. Logged-in visitors call
 * `refresh(token)`; when the board is stale, their token is used for one fetch
 * from Fatshark. Tokens are never stored or logged. The board is only ever
 * written from data this object fetched itself, never from data a client sent.
 */
export class MissionBoard extends DurableObject<Env> {
	/** Refresh in progress, so concurrent callers share one fetch. */
	#inflight: Promise<RefreshResult> | null = null;

	async get(): Promise<BoardSnapshot> {
		const board = (await this.ctx.storage.get<BoardSnapshot>(STATE_KEY)) ?? {
			missions: [],
			fetchedAt: 0,
			refreshAt: 0
		};
		return { ...board, missions: pruneExpired(board.missions, Date.now()) };
	}

	async refresh(accessToken: string): Promise<RefreshResult> {
		if (this.#inflight) return this.#inflight;

		const board = await this.get();
		const now = Date.now();

		if (now - board.fetchedAt < MIN_FETCH_INTERVAL_MS) {
			return { status: 'fresh', board };
		}
		const lastAttempt = (await this.ctx.storage.get<number>(LAST_ATTEMPT_KEY)) ?? 0;
		if (now - lastAttempt < FAILURE_BACKOFF_MS) {
			return { status: 'backoff', board };
		}

		this.#inflight = this.#fetchAndMerge(accessToken, board).finally(() => {
			this.#inflight = null;
		});
		return this.#inflight;
	}

	async #fetchAndMerge(accessToken: string, board: BoardSnapshot): Promise<RefreshResult> {
		const now = Date.now();
		await this.ctx.storage.put(LAST_ATTEMPT_KEY, now);

		let res: Response;
		try {
			res = await fetch(MISSION_BOARD_URL, {
				headers: { authorization: `Bearer ${accessToken}` }
			});
		} catch {
			return { status: 'rejected', httpStatus: 502, board };
		}
		if (!res.ok) {
			return { status: 'rejected', httpStatus: res.status, board };
		}

		const body = (await res.json()) as { missions?: RawMission[]; refreshAt?: number | string };
		if (!Array.isArray(body.missions)) {
			return { status: 'rejected', httpStatus: 502, board };
		}

		// Each response only covers a window of missions, so keep a running set
		// keyed by id, the same way darktide-mission does.
		const byId = new Map(board.missions.map((m) => [m.id, m]));
		for (const m of body.missions) byId.set(m.id, m);

		const next: BoardSnapshot = {
			missions: pruneExpired([...byId.values()], now).sort((a, b) => Number(a.start) - Number(b.start)),
			fetchedAt: now,
			refreshAt: Number(body.refreshAt ?? 0)
		};
		await this.ctx.storage.put(STATE_KEY, next);
		return { status: 'refreshed', board: next };
	}
}

function pruneExpired(missions: RawMission[], now: number): RawMission[] {
	return missions.filter((m) => Number(m.expiry) > now);
}

// This Worker has no public routes; the app reaches the Durable Object through its binding.
export default {
	fetch: () => new Response('Not found', { status: 404 })
} satisfies ExportedHandler<Env>;
