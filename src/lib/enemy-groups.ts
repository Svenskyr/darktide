// Enemies grouped as the calculator lists them: horde, roamers, elites,
// specials, bosses. Each enemy shows in the first group it matches.

import { ENEMIES, enemyName, type Enemy } from './enemies.js';

export interface EnemyGroup {
	id: string;
	label: string;
	test: (e: Enemy) => boolean;
}

export const ENEMY_GROUPS: EnemyGroup[] = [
	{ id: 'horde', label: 'Horde', test: (e) => e.tags.includes('horde') },
	{ id: 'roamer', label: 'Roamers', test: (e) => e.tags.includes('roamer') },
	{ id: 'elite', label: 'Elites', test: (e) => e.tags.includes('elite') },
	{ id: 'special', label: 'Specials', test: (e) => e.tags.includes('special') },
	{ id: 'boss', label: 'Bosses', test: (e) => ['monster', 'captain', 'cultist_captain'].some((t) => e.tags.includes(t)) }
];

export const DEFAULT_ENEMY_GROUPS = ['horde', 'roamer', 'elite', 'special'];

/** The English name, else a readable breed name for enemies we have no name for yet. */
export function displayName(id: string): string {
	const name = enemyName(id);
	return name !== id ? name : id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' ');
}

/** The groups shown, with their enemies by name; mutator variants only on request. */
export function enemyGroups(shown: readonly string[], variants: boolean): (EnemyGroup & { enemies: Enemy[] })[] {
	return ENEMY_GROUPS.filter((g) => shown.includes(g.id)).map((g) => ({
		...g,
		enemies: Object.values(ENEMIES)
			.filter((e) => (variants || !e.tags.includes('mutator')) && ENEMY_GROUPS.find((x) => x.test(e))?.id === g.id)
			.sort((a, b) => displayName(a.id).localeCompare(displayName(b.id)))
	}));
}
