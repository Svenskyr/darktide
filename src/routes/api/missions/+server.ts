import { json } from '@sveltejs/kit';
import { missionBoard } from '#lib/server/board.js';
import type { RequestHandler } from './$types';

// Anyone can read the shared board. A short edge-cache TTL means most page loads
// never reach the Durable Object.
export const GET: RequestHandler = async ({ setHeaders }) => {
	const board = await missionBoard().get();
	setHeaders({ 'cache-control': 'public, max-age=15' });
	return json(board);
};
