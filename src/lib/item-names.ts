// In-game names for item, blessing and perk ids. Kept apart from armoury.ts so
// the table only loads on pages that show items.
// Regenerate with `bun scripts/item-names.ts`.

import names from './data/item-names.json';
import { humanize } from './missions.js';

const table: Record<string, string> = names;

/** The in-game name for an id, or a readable form of the id if we don't have one. */
export function itemName(id: string): string {
	return table[id] ?? humanize(id.slice(id.lastIndexOf('/') + 1));
}

/** The in-game name of a weapon template, such as `lasgun_p1_m1`. */
export function weaponName(template: string): string {
	const id = ['melee', 'ranged']
		.map((slot) => `content/items/weapons/player/${slot}/${template}`)
		.find((id) => id in table);
	return itemName(id ?? template);
}
