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

/**
 * A `javascript:` bookmark for the user to run on accounts.atoma.cloud.
 *
 * Fatshark's login service only accepts its own portal as a login callback, so
 * users sign in there and the bookmarklet hands the portal's saved session
 * (`localStorage.user`) to our `path` (by default the `/import` page). It
 * travels in the URL fragment, which browsers never send to a server.
 */
export function bookmarkletHref(origin: string, path = '/import'): string {
	const code = `(()=>{
if(location.origin!==${JSON.stringify(PORTAL_ORIGIN)}){if(confirm('Open the Fatshark account portal? Sign in there, then use this bookmark again.'))location.href=${JSON.stringify(PORTAL_ORIGIN)};return}
const u=localStorage.getItem('user');
if(!u){alert('Sign in to the Fatshark account portal first, then use this bookmark again.');return}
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

let refreshing: Promise<Session> | null = null;

/**
 * A session with a usable access token, refreshing it first if it's due.
 * Returns null, and signs out, if there's no session or the refresh token was
 * rejected. Refresh tokens rotate, so concurrent callers share one refresh.
 */
export async function validSession({ force = false } = {}): Promise<Session | null> {
	const session = loadSession();
	if (!session) return null;
	if (!force && Date.now() < session.refreshAt) return session;

	refreshing ??= loginGet<TokenResponse>('queue/refresh', `Bearer ${session.refreshToken}`)
		.then((t) =>
			saveSession({
				...toSession(t),
				sub: t.Sub ?? session.sub,
				accountName: t.AccountName ?? session.accountName
			})
		)
		.finally(() => {
			refreshing = null;
		});
	try {
		return await refreshing;
	} catch (e) {
		if (e instanceof LoginError && (e.status === 401 || e.status === 403)) {
			signOut();
			return null;
		}
		throw e;
	}
}
