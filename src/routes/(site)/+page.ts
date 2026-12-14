import type { BoardSnapshot } from '../../../workers/board/src/index.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	// Never fail the page over the board: it's the landing page, so a missing
	// board Worker or a network error renders a notice instead of an error page.
	try {
		const res = await fetch('/api/missions');
		if (res.ok) return { board: (await res.json()) as BoardSnapshot, boardUnavailable: false };
	} catch {
		// Fall through.
	}
	return { board: null, boardUnavailable: true };
};
