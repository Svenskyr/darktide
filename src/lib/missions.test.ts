import { describe, expect, test } from 'bun:test';
import type { RawMission } from '../../workers/board/src/index.js';
import { MMT_WINDOW_MS } from '../../workers/board/src/mmt-window.js';
import { bonuses, formatExpiry, isActive, isJoinable, mmtCommand, mmtImportCommand } from './missions.js';

const EXPIRY = 1_800_000_000_000;
const MIN = 60_000;
const mission = { id: 'abc-123', expiry: String(EXPIRY) } as RawMission;

describe('formatExpiry', () => {
	test('counts minutes left, rounding up', () => {
		expect(formatExpiry(mission, EXPIRY - 20 * MIN)).toBe('20m');
		expect(formatExpiry(mission, EXPIRY - 19.5 * MIN)).toBe('20m');
		expect(formatExpiry(mission, EXPIRY - 1000)).toBe('1m');
	});
	test('counts minutes since expiry as negative', () => {
		expect(formatExpiry(mission, EXPIRY + 1000)).toBe('-1m');
		expect(formatExpiry(mission, EXPIRY + 20 * MIN)).toBe('-20m');
	});
});

test('a mission is active until expiry and joinable for MMT_WINDOW_MS after', () => {
	expect(isActive(mission, EXPIRY - 1)).toBe(true);
	expect(isActive(mission, EXPIRY)).toBe(false);
	expect(isJoinable(mission, EXPIRY + MMT_WINDOW_MS - 1)).toBe(true);
	expect(isJoinable(mission, EXPIRY + MMT_WINDOW_MS)).toBe(false);
});

test('MMT commands', () => {
	expect(mmtCommand(mission)).toBe('/mmt abc-123');
	expect(mmtImportCommand(mission)).toBe('/mmtimport abc-123');
});

test('bonuses name what pays them', () => {
	const m = {
		...mission,
		extraRewards: { circumstance: { credits: 100, xp: 10 }, sideMission: { credits: 50 } }
	} as RawMission;
	expect(bonuses(m, 'credits')).toEqual([
		{ source: 'modifiers', amount: 100 },
		{ source: 'side mission', amount: 50 }
	]);
	expect(bonuses(m, 'xp')).toEqual([{ source: 'modifiers', amount: 10 }]);
});
