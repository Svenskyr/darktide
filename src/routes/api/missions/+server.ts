import { json } from '@sveltejs/kit';
import { withBoard } from '#lib/server/board.js';
import type { RequestHandler } from './$types';

// Anyone can read the shared board. If it's more than two minutes old, the
// Durable Object fetches it from Fatshark with the server account first, so
// visits drive the fetches. `max-age` only lets each browser reuse the
// response briefly. Cloudflare doesn't cache Worker responses on its own, so
// every request that reaches this Worker also reaches the Durable Object.
// Responds 503 if the board Worker is unavailable. The timeout leaves room for
// the Durable Object's own 10 s Fatshark fetch.
export const GET: RequestHandler = async ({ setHeaders }) => {
	const board = await withBoard((b) => b.get(), 15_000);
	setHeaders({ 'cache-control': 'public, max-age=15' });
	return json(board);
};
