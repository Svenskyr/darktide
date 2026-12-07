import { expect, test } from 'bun:test';
import { dumpStat, isFullSplit, statName, statSpread, weaponStatIds } from './weapon-stats.js';

const ids = weaponStatIds('lasgun_p2_m2')!;
const stats = (...values: number[]) => values.map((v, i) => ({ id: ids[i], value: v / 100 }));
const maxes = (...values: number[]) => statSpread(stats(...values)).map((s) => s.max);

test('stats have in-game names', () => {
	expect(ids).toHaveLength(5);
	expect(ids.map(statName)).toContain('Damage');
});

test('a low enough stat leaves a full split', () => {
	// Total 320: 60 points left. Five rounds bring four stats to 80, the rest goes to the fifth.
	expect(maxes(75, 75, 75, 75, 20)).toEqual([80, 80, 80, 80, 60]);
	expect(isFullSplit(statSpread(stats(75, 75, 75, 75, 20)))).toBe(true);
	expect(dumpStat(statSpread(stats(75, 75, 75, 75, 20)))?.id).toBe(ids[4]);
});

test('points are spread one at a time, so close stats end close', () => {
	// Total 300: 80 points left over five stats.
	expect(maxes(70, 65, 60, 55, 50)).toEqual([80, 80, 79, 73, 68]);
	expect(dumpStat(statSpread(stats(70, 65, 60, 55, 50)))).toBeNull();
});

test('stats too close together share the leftover points', () => {
	// Three at the cap, 70 points left between the other two: 35 each.
	expect(maxes(80, 80, 80, 40, 30)).toEqual([80, 80, 80, 75, 65]);
	expect(isFullSplit(statSpread(stats(80, 80, 80, 40, 30)))).toBe(false);
	// A 72/68 split: 50 points left for two stats at 47 and 43.
	expect(maxes(80, 80, 80, 47, 43)).toEqual([80, 80, 80, 72, 68]);
});

test('an odd point goes to the stat listed first', () => {
	expect(maxes(80, 80, 80, 41, 30)).toEqual([80, 80, 80, 76, 64]);
});

test('current values round as the game shows them', () => {
	const [s] = statSpread([{ id: ids[0], value: 0.6549 }, ...stats(0, 0, 0, 0).slice(1)]);
	expect(s.current).toBe(65);
});
