import type { BoardSnapshot } from '../../../workers/board/src/index.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/missions');
	const board: BoardSnapshot | null = res.ok ? await res.json() : null;
	return { board };
};
