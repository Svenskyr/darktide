import { clearArmouryCache } from '#lib/armoury.js';
import { loadSession, signOut, type Session } from '#lib/fatshark.js';

/**
 * The signed-in Fatshark session, shared by the site header and the pages.
 * `undefined` until the browser has read localStorage, so server renders
 * and hydration agree.
 */
let current = $state<Session | null | undefined>(undefined);

export const auth = {
	get session() {
		return current;
	},
	set session(s: Session | null | undefined) {
		current = s;
	}
};

/** Read the stored session if this page hasn't yet. Browser only. */
export function loadAuth(): Session | null {
	if (current === undefined) current = loadSession();
	return current;
}

const signOutListeners = new Set<() => void>();

/** Run `fn` when the user signs out. Returns a function that stops it. */
export function onSignOut(fn: () => void): () => void {
	signOutListeners.add(fn);
	return () => signOutListeners.delete(fn);
}

export function signOutUser(): void {
	signOut();
	// Another account may sign in on this browser next; their offers aren't ours to keep.
	clearArmouryCache().catch(() => {});
	current = null;
	for (const fn of signOutListeners) fn();
}
