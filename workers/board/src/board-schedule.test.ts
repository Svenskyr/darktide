import { describe, expect, test } from 'bun:test';
import {
	INITIAL_BACKOFF_MS,
	MAELSTROM_REFRESH_DELAY_MS,
	MAX_BACKOFF_MS,
	nextMaelstromExpiry,
	nextSchedule
} from './board-schedule.js';

const now = 1_794_853_000_000;
const maelstrom = (expiry: number) => ({ expiry: String(expiry), flags: { altered: {}, flash: {} } });
const regular = (expiry: number) => ({ expiry: String(expiry), flags: {} });

describe('nextMaelstromExpiry', () => {
	test('picks the earliest maelstrom still on the board', () => {
		const missions = [maelstrom(now + 600_000), maelstrom(now + 60_000), regular(now + 1_000)];
		expect(nextMaelstromExpiry(missions, now)).toBe(now + 60_000);
	});

	test('ignores maelstroms that already left and other missions', () => {
		expect(nextMaelstromExpiry([maelstrom(now - 1), regular(now + 60_000), { expiry: '0' }], now)).toBeNull();
	});
});

describe('nextSchedule', () => {
	test('refreshes shortly after the current maelstrom leaves and resets the backoff', () => {
		expect(nextSchedule([maelstrom(now + 60_000)], { at: now, backoffMs: 120_000 }, now)).toEqual({
			at: now + 60_000 + MAELSTROM_REFRESH_DELAY_MS,
			backoffMs: 0
		});
	});

	test('backs off exponentially while no maelstrom is on the board, up to a cap', () => {
		let schedule = nextSchedule([], undefined, now);
		expect(schedule).toEqual({ at: now + INITIAL_BACKOFF_MS, backoffMs: INITIAL_BACKOFF_MS });
		schedule = nextSchedule([], schedule, now);
		expect(schedule.backoffMs).toBe(INITIAL_BACKOFF_MS * 2);
		for (let i = 0; i < 20; i++) schedule = nextSchedule([], schedule, now);
		expect(schedule).toEqual({ at: now + MAX_BACKOFF_MS, backoffMs: MAX_BACKOFF_MS });
	});
});
