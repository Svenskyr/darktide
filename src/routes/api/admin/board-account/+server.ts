import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { withBoard } from '#lib/server/board.js';
import type { RequestHandler } from './$types';

// Manages the Fatshark account the shared board uses to fetch missions on its
// own. Every method needs `Authorization: Bearer <BOARD_ADMIN_SECRET>`.
//
// GET    → the account's status (never its tokens)
// PUT    → { refreshToken } seeds a new account and starts polling
// DELETE → forgets the account and stops polling

async function requireAdmin(request: Request): Promise<void> {
	const expected = env.BOARD_ADMIN_SECRET;
	if (!expected) error(503, 'BOARD_ADMIN_SECRET is not set');
	const match = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '');
	if (!match || !(await sameSecret(match[1], expected))) error(401, 'Not authorized');
}

/** Compares digests, so the time taken doesn't depend on where the strings differ. */
async function sameSecret(a: string, b: string): Promise<boolean> {
	const digest = async (s: string) =>
		new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
	const [da, db] = await Promise.all([digest(a), digest(b)]);
	let diff = 0;
	for (let i = 0; i < da.length; i++) diff |= da[i] ^ db[i];
	return diff === 0;
}

const NO_STORE = { 'cache-control': 'no-store' };

export const GET: RequestHandler = async ({ request }) => {
	await requireAdmin(request);
	return json({ account: await withBoard((b) => b.accountStatus()) }, { headers: NO_STORE });
};

export const PUT: RequestHandler = async ({ request }) => {
	await requireAdmin(request);
	const body = (await request.json().catch(() => null)) as { refreshToken?: unknown } | null;
	if (typeof body?.refreshToken !== 'string' || !body.refreshToken) error(400, 'Expected { refreshToken }');

	const refreshToken = body.refreshToken;
	const result = await withBoard((b) => b.seed(refreshToken));
	if (result.status === 'rejected') {
		return json(result, { status: result.httpStatus === 401 || result.httpStatus === 403 ? 400 : 502 });
	}
	return json(result, { headers: NO_STORE });
};

export const DELETE: RequestHandler = async ({ request }) => {
	await requireAdmin(request);
	await withBoard((b) => b.forgetAccount());
	return new Response(null, { status: 204 });
};
