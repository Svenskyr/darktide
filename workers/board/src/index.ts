import { DurableObject } from 'cloudflare:workers';
import { MMT_WINDOW_MS } from './mmt-window.js';
import { nextSchedule, type BoardSchedule } from './board-schedule.js';

const MISSION_BOARD_URL = 'https://bsp-td-prod.atoma.cloud/mission-board';
const TOKEN_REFRESH_URL = 'https://login.shr-prod-identity.fatshark.services/queue/refresh';

/** A visit fetches the board with the server account if it's older than this. */
const STALE_AFTER_MS = 120_000;
/** Wait this long before retrying a token renewal after a temporary failure (network, 5xx). */
const RETRY_DELAY_MS = 60_000;
/** Renew the server account's access token this long before it expires. */
const TOKEN_EXPIRY_MARGIN_MS = 300_000;
/** Post to Discord once token renewals have kept failing for this long past their due time. */
const STALLED_ALERT_AFTER_MS = 30 * 60_000;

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
const ACCOUNT_KEY = 'serverAccount';
const SCHEDULE_KEY = 'boardSchedule';

/**
 * The Fatshark account the board uses to fetch missions on its own, so the
 * board stays current without signed-in visitors. Seed it with a dedicated
 * account: refresh tokens rotate, so any other user of the same session would
 * invalidate ours (or we theirs).
 */
interface ServerAccount {
	refreshToken: string;
	accessToken: string;
	/** Epoch ms after which `accessToken` should be renewed. */
	renewAt: number;
	/** Epoch ms before which a failed renewal isn't retried. */
	retryAt?: number;
	accountName: string;
	/** `dead` once Fatshark rejected the refresh token: it needs seeding again. */
	state: 'ok' | 'dead';
	/** The last failure, if the last attempt failed. */
	lastError: string | null;
	/** Epoch ms of the last successful token renewal. */
	renewedAt: number;
	/** Whether Discord was told renewals are failing, so it's told once and then again on recovery. */
	alerted?: boolean;
}

/** What the admin endpoint shows about the server account. Never includes tokens. */
export interface ServerAccountStatus {
	accountName: string;
	state: 'ok' | 'dead';
	lastError: string | null;
	renewedAt: number;
	/** Epoch ms of the next scheduled token renewal, or null if renewals have stopped. */
	nextRenewalAt: number | null;
}

export type SeedResult =
	| { status: 'seeded'; account: ServerAccountStatus }
	| { status: 'rejected'; httpStatus: number };

interface TokenResponse {
	AccessToken: string;
	RefreshToken: string;
	/** Seconds. */
	ExpiresIn?: number;
	AccountName?: string;
}

type RenewResult =
	| { ok: true; tokens: TokenResponse }
	| { ok: false; httpStatus: number; message: string };

/**
 * The one shared mission board. Use a single instance (`idFromName('global')`).
 *
 * Visitors read the board with `get()`. Once a server account is seeded
 * (`seed()`), a visit that finds the board older than `STALE_AFTER_MS` fetches
 * it from Fatshark with that account first. An alarm renews the account's
 * tokens shortly before the access token expires, so the refresh-token chain
 * stays alive even when nobody visits. The same alarm also fetches the board
 * shortly after each maelstrom leaves it, when the next one should be up (see
 * `board-schedule.ts`). Logged-in visitors can also call `refresh(token)`;
 * when the board is stale, their token is used for one fetch from Fatshark and
 * then forgotten. Only the server account's tokens are
 * stored, and no token is ever logged. The board is only ever written from data
 * this object fetched itself, never from data a client sent.
 */
export class MissionBoard extends DurableObject<Env> {
	/** Refresh in progress, so concurrent callers share one fetch. */
	#inflight: Promise<RefreshResult> | null = null;

	/** The board, fetching it with the server account first if it's stale. */
	async get(): Promise<BoardSnapshot> {
		const board = await this.#read();
		try {
			return (await this.#fetchWithServerAccount(board)) ?? board;
		} catch (e) {
			console.error('Board fetch failed:', e instanceof Error ? e.message : String(e));
			return board;
		}
	}

	async #read(): Promise<BoardSnapshot> {
		const board = (await this.ctx.storage.get<BoardSnapshot>(STATE_KEY)) ?? {
			missions: [],
			fetchedAt: 0,
			refreshAt: 0
		};
		return { ...board, missions: pruneExpired(board.missions, Date.now()) };
	}

	/**
	 * Returns the newer board, or null if it wasn't fetched because it's younger
	 * than `staleAfter` ms (or the server account can't fetch). Never renews
	 * tokens: only the alarm does.
	 */
	async #fetchWithServerAccount(board: BoardSnapshot, staleAfter = STALE_AFTER_MS): Promise<BoardSnapshot | null> {
		if (this.#inflight) return (await this.#inflight).board;

		const now = Date.now();
		if (now - board.fetchedAt < staleAfter) return null;
		const lastAttempt = (await this.ctx.storage.get<number>(LAST_ATTEMPT_KEY)) ?? 0;
		if (now - lastAttempt < FAILURE_BACKOFF_MS) return null;

		const account = await this.ctx.storage.get<ServerAccount>(ACCOUNT_KEY);
		// Past `renewAt` the alarm is overdue or failing; the token may already have expired.
		if (!account || account.state === 'dead' || now >= account.renewAt + TOKEN_EXPIRY_MARGIN_MS) {
			return null;
		}

		const result = await this.#fetchShared(account.accessToken, board);
		if (result.status === 'rejected' && (result.httpStatus === 401 || result.httpStatus === 403)) {
			// The access token may have been revoked early: have the alarm renew it now.
			// Never move `renewAt` later, or repeated rejections would keep postponing the stalled alert.
			const changes = {
				lastError: `Mission board returned HTTP ${result.httpStatus}`,
				renewAt: Math.min(account.renewAt, now),
				retryAt: 0
			};
			if (await this.#updateAccount(account.refreshToken, changes)) await this.#scheduleAlarm();
		}
		return result.board;
	}

	async refresh(accessToken: string): Promise<RefreshResult> {
		if (this.#inflight) return this.#inflight;

		const board = await this.#read();
		const now = Date.now();

		if (now - board.fetchedAt < MIN_FETCH_INTERVAL_MS) {
			return { status: 'fresh', board };
		}
		const lastAttempt = (await this.ctx.storage.get<number>(LAST_ATTEMPT_KEY)) ?? 0;
		if (now - lastAttempt < FAILURE_BACKOFF_MS) {
			return { status: 'backoff', board };
		}

		return this.#fetchShared(accessToken, board);
	}

	/** Runs one fetch at a time; concurrent callers share it. */
	#fetchShared(accessToken: string, board: BoardSnapshot): Promise<RefreshResult> {
		this.#inflight ??= this.#fetchAndMerge(accessToken, board).finally(() => {
			this.#inflight = null;
		});
		return this.#inflight;
	}

	/**
	 * Make the account behind `refreshToken` the server account and schedule its
	 * token renewals. The token is renewed right away, which checks it and leaves
	 * any other copy of it (such as the portal's) behind.
	 */
	async seed(refreshToken: string): Promise<SeedResult> {
		const renewed = await renewTokens(refreshToken);
		if (!renewed.ok) return { status: 'rejected', httpStatus: renewed.httpStatus };

		const now = Date.now();
		const account: ServerAccount = {
			...accountTokens(renewed.tokens, now),
			accountName: renewed.tokens.AccountName ?? 'unknown',
			state: 'ok',
			lastError: null,
			renewedAt: now
		};
		await this.ctx.storage.put(ACCOUNT_KEY, account);
		// Fetch the board right away, which also starts following the maelstrom cycle.
		await this.ctx.storage.delete(SCHEDULE_KEY);
		await this.#scheduleAlarm();
		return { status: 'seeded', account: await this.#status(account) };
	}

	/** The server account's state, or null if none was seeded. */
	async accountStatus(): Promise<ServerAccountStatus | null> {
		const account = await this.ctx.storage.get<ServerAccount>(ACCOUNT_KEY);
		return account ? this.#status(account) : null;
	}

	/** Forget the server account and stop renewing its tokens. */
	async forgetAccount(): Promise<void> {
		await this.ctx.storage.deleteAlarm();
		await this.ctx.storage.delete([ACCOUNT_KEY, SCHEDULE_KEY]);
	}

	async #status(account: ServerAccount): Promise<ServerAccountStatus> {
		return {
			accountName: account.accountName,
			state: account.state,
			lastError: account.lastError,
			renewedAt: account.renewedAt,
			nextRenewalAt: account.state === 'ok' ? renewalDueAt(account) : null
		};
	}

	/**
	 * Merges `changes` into the stored account, unless the account was replaced
	 * or forgotten (by `seed()` or `forgetAccount()`) while we were waiting on
	 * Fatshark. Returns whether it was written.
	 */
	async #updateAccount(usedRefreshToken: string, changes: Partial<ServerAccount>): Promise<boolean> {
		const current = await this.ctx.storage.get<ServerAccount>(ACCOUNT_KEY);
		if (current?.refreshToken !== usedRefreshToken) return false;
		await this.ctx.storage.put(ACCOUNT_KEY, { ...current, ...changes });
		return true;
	}

	/**
	 * Renews the server account's tokens and fetches the board, whichever is
	 * due. Never throws: it schedules its own retries.
	 */
	async alarm(): Promise<void> {
		await this.#renewTokensIfDue();
		try {
			await this.#refreshBoardIfDue();
		} catch (e) {
			console.error('Scheduled board fetch failed:', e instanceof Error ? e.message : String(e));
		}
		await this.#scheduleAlarm();
	}

	/**
	 * Sets the alarm for the next token renewal or scheduled board fetch,
	 * whichever comes first. Both stop while there's no working server account.
	 */
	async #scheduleAlarm(): Promise<void> {
		const account = await this.ctx.storage.get<ServerAccount>(ACCOUNT_KEY);
		if (!account || account.state === 'dead') {
			await this.ctx.storage.deleteAlarm();
			return;
		}
		const schedule = await this.ctx.storage.get<BoardSchedule>(SCHEDULE_KEY);
		// No schedule yet (just seeded): fetch the board now. setAlarm() rejects 0, but takes past times.
		await this.ctx.storage.setAlarm(Math.min(renewalDueAt(account), schedule?.at ?? Date.now()));
	}

	/** Fetches the board with the server account if a scheduled fetch is due, then schedules the next one. */
	async #refreshBoardIfDue(): Promise<void> {
		const schedule = await this.ctx.storage.get<BoardSchedule>(SCHEDULE_KEY);
		const now = Date.now();
		if (schedule && now < schedule.at) return;

		let board = await this.#read();
		// Skip the fetch if a visit already fetched the board since it was due.
		const staleAfter = schedule ? Math.min(STALE_AFTER_MS, now - schedule.at) : STALE_AFTER_MS;
		board = (await this.#fetchWithServerAccount(board, staleAfter)) ?? board;
		// Plain fetch failures land here too: no new maelstrom is on the board, so they back off.
		await this.ctx.storage.put(SCHEDULE_KEY, nextSchedule(board.missions, schedule, Date.now()));
	}

	async #renewTokensIfDue(): Promise<void> {
		const account = await this.ctx.storage.get<ServerAccount>(ACCOUNT_KEY);
		if (!account || account.state === 'dead') return;

		const now = Date.now();
		if (now < renewalDueAt(account)) return;

		const renewed = await renewTokens(account.refreshToken).catch(
			(e: unknown): RenewResult => ({ ok: false, httpStatus: 502, message: String(e) })
		);
		if (renewed.ok) {
			// Store the rotated refresh token before anything else can fail.
			const changes = {
				...accountTokens(renewed.tokens, now),
				retryAt: 0,
				accountName: renewed.tokens.AccountName ?? account.accountName,
				lastError: null,
				renewedAt: now
			};
			if (await this.#updateAccount(account.refreshToken, { ...changes, alerted: false })) {
				if (account.alerted) {
					await this.#notify(`✅ Board account **${changes.accountName}** is renewing its tokens again.`);
				}
			}
			return;
		}

		const dead = renewed.httpStatus === 401 || renewed.httpStatus === 403;
		const stalled = now - account.renewAt >= STALLED_ALERT_AFTER_MS;
		const written = await this.#updateAccount(account.refreshToken, {
			state: dead ? 'dead' : 'ok',
			lastError: renewed.message,
			retryAt: now + RETRY_DELAY_MS,
			alerted: account.alerted || dead || stalled
		});
		if (!written) return;
		if (dead) {
			console.error('Server account refresh token was rejected; seed it again.');
			await this.#notify(
				`🛑 Fatshark rejected the refresh token of board account **${account.accountName}** ` +
					`(HTTP ${renewed.httpStatus}). The board stops updating for anonymous visitors until it's seeded again at /admin/board.`
			);
			return;
		}
		if (stalled && !account.alerted) {
			await this.#notify(
				`⚠️ Token renewals for board account **${account.accountName}** have been failing for over ` +
					`${STALLED_ALERT_AFTER_MS / 60_000} minutes (last error: ${renewed.message}). Still retrying every minute.`
			);
		}
	}

	/** Posts `content` to the Discord webhook, if one is set. Never throws, and never logs the webhook URL. */
	async #notify(content: string): Promise<void> {
		// Optional here: the app's type check reads this file with the app's `Env`, and local dev may not set it.
		const url = (this.env as { DISCORD_WEBHOOK_URL?: string }).DISCORD_WEBHOOK_URL;
		if (!url) return;
		try {
			const res = await fetch(url, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				// No pings, even if an error message happens to contain @everyone.
				body: JSON.stringify({ content: content.slice(0, 2000), allowed_mentions: { parse: [] } }),
				signal: AbortSignal.timeout(10_000)
			});
			if (!res.ok) console.error(`Discord webhook returned HTTP ${res.status}`);
		} catch (e) {
			console.error('Discord webhook failed:', e instanceof Error ? e.name : 'unknown error');
		}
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

/** When the account's tokens should next be renewed, or a failed renewal retried (epoch ms). */
function renewalDueAt(account: ServerAccount): number {
	return Math.max(account.renewAt, account.retryAt ?? 0);
}

async function renewTokens(refreshToken: string): Promise<RenewResult> {
	let res: Response;
	try {
		res = await fetch(TOKEN_REFRESH_URL, { headers: { authorization: `Bearer ${refreshToken}` } });
	} catch (e) {
		return { ok: false, httpStatus: 502, message: `Token refresh failed: ${e instanceof Error ? e.message : String(e)}` };
	}
	if (!res.ok) return { ok: false, httpStatus: res.status, message: `Token refresh returned HTTP ${res.status}` };

	const tokens = (await res.json().catch(() => null)) as Partial<TokenResponse> | null;
	if (typeof tokens?.AccessToken !== 'string' || typeof tokens.RefreshToken !== 'string') {
		return { ok: false, httpStatus: 502, message: 'Token refresh returned an unexpected response' };
	}
	return { ok: true, tokens: tokens as TokenResponse };
}

function accountTokens(t: TokenResponse, now: number): Pick<ServerAccount, 'refreshToken' | 'accessToken' | 'renewAt'> {
	return {
		refreshToken: t.RefreshToken,
		accessToken: t.AccessToken,
		renewAt: now + (t.ExpiresIn ?? 1800) * 1000 - TOKEN_EXPIRY_MARGIN_MS
	};
}

/** Drops missions that can no longer be joined, even with `/mmt`. */
function pruneExpired(missions: RawMission[], now: number): RawMission[] {
	return missions.filter((m) => Number(m.expiry) + MMT_WINDOW_MS > now);
}

// This Worker has no public routes; the app reaches the Durable Object through its binding.
//
// Why MissionBoard isn't defined in the app Worker (one Worker would work, but):
// - App deploys never run this Worker's DO migrations or touch its stored board.
// - Cloudflare doesn't generate preview URLs for a Worker that defines a Durable
//   Object class. The app Worker only binds to this one (`script_name`), so it
//   can still get them. This only matters if versions are uploaded for preview
//   (`wrangler versions upload`, Workers Builds PR previews); previews share
//   this same production board.
// - The adapter-generated `_worker.js` only exports a fetch handler, so a single
//   Worker would also need a hand-written entry file that re-exports the class.
// Deploy this Worker before the app on a fresh setup, so the binding resolves.
export default {
	fetch: () => new Response('Not found', { status: 404 })
} satisfies ExportedHandler<Env>;
