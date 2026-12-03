import { env } from 'cloudflare:workers';

/** The single shared MissionBoard Durable Object. */
export function missionBoard() {
	return env.MISSION_BOARD.get(env.MISSION_BOARD.idFromName('global'));
}
