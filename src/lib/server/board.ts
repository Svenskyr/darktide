import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';

/** The single shared MissionBoard Durable Object. */
export function missionBoard() {
	return env.MISSION_BOARD.get(env.MISSION_BOARD.idFromName('global'));
}

export const BOARD_UNAVAILABLE = 'The mission board service is unavailable.';

/**
 * Runs `call` against the board Durable Object. If the board Worker can't be
 * reached, throws, or takes longer than `timeoutMs`, responds 503 instead of
 * letting the error become a 500.
 */
export async function withBoard<P extends PromiseLike<unknown>>(
	call: (board: ReturnType<typeof missionBoard>) => P,
	timeoutMs?: number
): Promise<Awaited<P>> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const result = Promise.resolve(call(missionBoard())) as Promise<Awaited<P>>;
		if (timeoutMs === undefined) return await result;
		const timeout = new Promise<never>((_, reject) => {
			timer = setTimeout(() => reject(new Error(`No answer within ${timeoutMs} ms`)), timeoutMs);
		});
		return await Promise.race([result, timeout]);
	} catch (e) {
		console.error('Mission board unavailable:', e instanceof Error ? e.message : String(e));
		error(503, BOARD_UNAVAILABLE);
	} finally {
		clearTimeout(timer);
	}
}
