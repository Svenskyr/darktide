import { error, json } from '@sveltejs/kit';
import { withBoard } from '#lib/server/board.js';
import type { RequestHandler } from './$types';

// A logged-in client sends its Fatshark access token here. If the shared board
// is stale, the token is used for one fetch from Fatshark and then forgotten.
// The request body is ignored: the board is only ever filled from data the
// Durable Object fetched itself.
export const POST: RequestHandler = async ({ request }) => {
	const match = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '');
	if (!match) error(401, 'Missing bearer token');

	const result = await withBoard((b) => b.refresh(match[1]));
	if (result.status === 'rejected') {
		// Pass on 401/403 so the client knows its token needs refreshing.
		const status = result.httpStatus === 401 || result.httpStatus === 403 ? result.httpStatus : 502;
		return json({ status: result.status, board: result.board }, { status });
	}
	return json(result, { headers: { 'cache-control': 'no-store' } });
};
