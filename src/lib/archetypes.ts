import { humanize } from './missions.js';
import adamant from './assets/archetypes/adamant.avif';
import broker from './assets/archetypes/broker.avif';
import cryptic from './assets/archetypes/cryptic.avif';
import dauntless from './assets/archetypes/dauntless.avif';
import ogryn from './assets/archetypes/ogryn.avif';
import psyker from './assets/archetypes/psyker.avif';
import veteran from './assets/archetypes/veteran.avif';
import zealot from './assets/archetypes/zealot.avif';

/**
 * Classes as the API names them (`archetype`), with their in-game names, a hue
 * for colour coding and an emblem. Pages derive light and dark shades from the
 * hue. A class can instead have a metallic finish, which pages draw as a
 * gradient with a sheen; its hue then only tints the metal. Emblems are white
 * with their texture in the alpha channel, meant to be used as a CSS mask;
 * scripts/archetype-icons.sh builds them.
 */
export type ArchetypeFinish = 'silver';

const ARCHETYPES: Record<
	string,
	{ name: string; hue: number; finish?: ArchetypeFinish; icon: string | null }
> = {
	veteran: { name: 'Veteran', hue: 135, icon: veteran },
	zealot: { name: 'Zealot', hue: 25, icon: zealot },
	psyker: { name: 'Psyker', hue: 300, icon: psyker },
	ogryn: { name: 'Ogryn', hue: 70, icon: ogryn },
	adamant: { name: 'Arbitrator', hue: 250, icon: adamant },
	broker: { name: 'Hive Scum', hue: 190, icon: broker },
	cryptic: { name: 'Skitarii', hue: 350, icon: cryptic },
	dauntless: { name: 'Sister Novitiate', hue: 250, finish: 'silver', icon: dauntless }
};

export const archetypeName = (id: string) => ARCHETYPES[id]?.name ?? humanize(id);

/** A hue for this class, or null for one we don't know yet (shown in grey). */
export const archetypeHue = (id: string) => ARCHETYPES[id]?.hue ?? null;

/** The metallic finish for this class, or null for a plain colour. */
export const archetypeFinish = (id: string) => ARCHETYPES[id]?.finish ?? null;

/** The URL of this class's emblem, or null for one we have no emblem for. */
export const archetypeIcon = (id: string) => ARCHETYPES[id]?.icon ?? null;
