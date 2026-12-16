// Which weapons each class can equip. Regenerate the data with
// `bun scripts/weapon-classes.ts`, which says where it comes from.

import data from './data/weapon-classes.json';

const classes: Record<string, string[]> = data.classes;

/** A mark's pattern, which all its marks share: combataxe_p1 for combataxe_p1_m2. */
export const weaponPattern = (mark: string) => mark.replace(/_m\d+$/, '');

/** The weapon patterns a class can equip, in the order it unlocks them. */
export const classPatterns = (archetype: string): string[] => classes[archetype] ?? [];

/**
 * Whether a class can equip a mark. No class can equip ability weapons, such
 * as the missile launcher.
 */
export const canEquip = (archetype: string, mark: string) => classPatterns(archetype).includes(weaponPattern(mark));
