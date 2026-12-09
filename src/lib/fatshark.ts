// Browser-side Fatshark session. Users sign in on Fatshark's own portal and a
// bookmarklet hands the session over (see `bookmarkletHref`). Tokens stay in
// this browser: Fatshark's login service allows any origin (CORS `*`), so
// refreshing them doesn't go through our Worker either.

const LOGIN_SERVICE = 'https://login.shr-prod-identity.fatshark.services';
const STORAGE_KEY = 'fatshark-session';
/** Refresh this long before the access token expires, as the portal does. */
const EXPIRY_MARGIN_MS = 300_000;

export interface Session {
	accessToken: string;
	refreshToken: string;
	/** Fatshark account id, used in armoury API paths. */
	sub: string;
	accountName: string;
	/** Epoch ms after which the access token should be refreshed. */
	refreshAt: number;
}

interface TokenResponse {
	AccessToken: string;
	RefreshToken: string;
	/** Seconds. */
	ExpiresIn?: number;
	Sub: string;
	AccountName: string;
}

const PORTAL_ORIGIN = 'https://accounts.atoma.cloud';
/** When this browser last started signing in from our site, in epoch ms. */
const SIGN_IN_STARTED_KEY = 'fatshark-sign-in-started';
/** `/import` signs in without asking if a sign-in was started this recently. */
const SIGN_IN_WINDOW_MS = 10 * 60_000;

/**
 * Note that the user is heading to the portal to sign in from our site, so
 * `/import` can skip its prompt when they come back. A link someone else
 * crafted can't set this, so it still gets the prompt.
 */
export function markSignInStarted(): void {
	try {
		localStorage.setItem(SIGN_IN_STARTED_KEY, String(Date.now()));
	} catch {
		// Storage blocked: `/import` asks instead.
	}
}

/** Whether a sign-in was started recently. Clears the mark, so it's used once. */
export function takeSignInStarted(): boolean {
	try {
		const started = Number(localStorage.getItem(SIGN_IN_STARTED_KEY));
		localStorage.removeItem(SIGN_IN_STARTED_KEY);
		const age = Date.now() - started;
		return started > 0 && age >= 0 && age < SIGN_IN_WINDOW_MS;
	} catch {
		return false;
	}
}

/**
 * A `javascript:` bookmark for the user to run on accounts.atoma.cloud.
 *
 * Fatshark's login service only accepts its own portal as a login callback, so
 * users sign in there and the bookmarklet hands the portal's saved session
 * (`localStorage.user`) to our `path` (by default the `/import` page). It
 * travels in the URL fragment, which browsers never send to a server.
 *
 * Run on our site, it marks the sign-in as started (`markSignInStarted`) before
 * going to the portal, so `/import` won't ask again. Only the `/import` flow
 * uses the mark.
 *
 * By default it explains itself in a dialog when run off the portal or before
 * signing in. With `quiet`, it skips those dialogs: off the portal it goes
 * straight there, and on the portal before signing in it does nothing.
 */
export function bookmarkletHref(origin: string, { path = '/import', quiet = false } = {}): string {
	const portal = JSON.stringify(PORTAL_ORIGIN);
	const mark =
		path === '/import'
			? `if(location.origin===${JSON.stringify(origin)})try{localStorage.setItem(${JSON.stringify(SIGN_IN_STARTED_KEY)},Date.now())}catch(e){}`
			: '';
	const goToPortal = `{${mark};location.href=${portal}}`;
	const offPortal = quiet
		? goToPortal
		: `if(confirm('Open the Fatshark account portal? Sign in there, then use this bookmark again.'))${goToPortal}`;
	const signedOut = quiet ? '' : `alert('Sign in to the Fatshark account portal first, then use this bookmark again.');`;
	const code = `(()=>{
if(location.origin!==${portal}){${offPortal};return}
const u=localStorage.getItem('user');
if(!u){${signedOut}return}
location.href=${JSON.stringify(`${origin}${path}#`)}+encodeURIComponent(u)
})()`;
	return `javascript:${encodeURIComponent(code.replace(/\n/g, ''))}`;
}

/** The portal's saved session, as `localStorage.user` holds it. */
interface PortalSession {
	AccessToken?: unknown;
	RefreshToken?: unknown;
	Sub?: unknown;
	AccountName?: unknown;
	/** Epoch ms when the portal plans to refresh the access token. */
	RefreshAt?: unknown;
}

/**
 * Parse the session the bookmarklet passed in the URL fragment. Returns null if
 * it isn't a portal session. Doesn't save it: call `saveSession` once the user
 * confirms, so a link someone else crafted can't sign them in to another account.
 */
export function parsePortalSession(fragment: string): Session | null {
	let p: PortalSession;
	try {
		p = JSON.parse(decodeURIComponent(fragment.replace(/^#/, ''))) as PortalSession;
	} catch {
		return null;
	}
	const { AccessToken, RefreshToken, Sub, AccountName, RefreshAt } = p ?? {};
	if (typeof AccessToken !== 'string' || typeof RefreshToken !== 'string' || typeof Sub !== 'string') {
		return null;
	}
	return {
		accessToken: AccessToken,
		refreshToken: RefreshToken,
		sub: Sub,
		accountName: typeof AccountName === 'string' ? AccountName : Sub,
		// Unknown expiry: refresh before first use.
		refreshAt: typeof RefreshAt === 'number' ? RefreshAt : 0
	};
}

export class LoginError extends Error {
	constructor(
		message: string,
		readonly status?: number
	) {
		super(message);
	}
}

async function loginGet<T>(path: string, authorization: string): Promise<T> {
	const res = await fetch(`${LOGIN_SERVICE}/${path}`, { headers: { authorization } });
	if (!res.ok) throw new LoginError(`${path} failed with HTTP ${res.status}`, res.status);
	return res.json() as Promise<T>;
}

function toSession(t: TokenResponse): Session {
	return {
		accessToken: t.AccessToken,
		refreshToken: t.RefreshToken,
		sub: t.Sub,
		accountName: t.AccountName,
		refreshAt: Date.now() + (t.ExpiresIn ?? 1800) * 1000 - EXPIRY_MARGIN_MS
	};
}

export function loadSession(): Session | null {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		return raw ? (JSON.parse(raw) as Session) : null;
	} catch {
		return null;
	}
}

export function saveSession(session: Session): Session {
	localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
	return session;
}

export function signOut(): void {
	localStorage.removeItem(STORAGE_KEY);
}

const REFRESH_LOCK = 'fatshark-session-refresh';

/**
 * Run `fn` while holding a lock shared by every tab of this origin. Refresh
 * tokens rotate, so two tabs refreshing with the same token would get one of
 * them rejected and sign the user out.
 */
function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
	const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
	return locks ? locks.request(REFRESH_LOCK, fn) : fn();
}

let refreshing: Promise<Session | null> | null = null;

/**
 * A session with a usable access token, refreshing it first if it's due.
 * Returns null, and signs out, if there's no session or the refresh token was
 * rejected. Callers in this tab share one refresh, and tabs take turns, so a
 * rotated refresh token is never used twice.
 */
export async function validSession({ force = false } = {}): Promise<Session | null> {
	const before = loadSession();
	if (!before) return null;
	if (!force && Date.now() < before.refreshAt) return before;

	refreshing ??= withRefreshLock(async () => {
		// Another tab may have refreshed, or signed out, while we waited for the lock.
		const session = loadSession();
		if (!session) return null;
		if (session.refreshToken !== before.refreshToken) return session;
		if (!force && Date.now() < session.refreshAt) return session;

		try {
			const t = await loginGet<TokenResponse>('queue/refresh', `Bearer ${session.refreshToken}`);
			return saveSession({
				...toSession(t),
				sub: t.Sub ?? session.sub,
				accountName: t.AccountName ?? session.accountName
			});
		} catch (e) {
			if (e instanceof LoginError && (e.status === 401 || e.status === 403)) {
				// Don't sign out a session saved meanwhile, such as a new sign-in from another tab.
				if (loadSession()?.refreshToken === session.refreshToken) signOut();
				return null;
			}
			throw e;
		}
	}).finally(() => {
		refreshing = null;
	});
	return refreshing;
}

/**
 * Keep the stored session's access token fresh while this page is open, so it
 * doesn't lapse between uses. Refreshes when it's due, and again when the tab
 * becomes visible or the network comes back, since background tabs may have
 * their timers throttled or suspended. Returns a function that stops it.
 */
export function keepSessionFresh(): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let stopped = false;

	function schedule() {
		clearTimeout(timer);
		if (stopped) return;
		const session = loadSession();
		if (!session) return;
		// Spread tabs out a little so they don't all queue on the lock at once.
		const delay = Math.max(0, session.refreshAt - Date.now()) + Math.random() * 5_000;
		timer = setTimeout(check, delay);
	}

	async function check() {
		try {
			await validSession();
		} catch {
			// Temporary failure (network, 5xx): try again in a minute.
			clearTimeout(timer);
			if (!stopped) timer = setTimeout(check, 60_000);
			return;
		}
		schedule();
	}

	function onVisible() {
		if (document.visibilityState === 'visible') check();
	}
	// Another tab saved a new session or signed out.
	function onStorage(e: StorageEvent) {
		if (e.key === STORAGE_KEY || e.key === null) schedule();
	}

	document.addEventListener('visibilitychange', onVisible);
	window.addEventListener('online', check);
	window.addEventListener('storage', onStorage);
	check();

	return () => {
		stopped = true;
		clearTimeout(timer);
		document.removeEventListener('visibilitychange', onVisible);
		window.removeEventListener('online', check);
		window.removeEventListener('storage', onStorage);
	};
}
