// Each weapon mark's recommended stat spread: the max each stat should reach
// once the weapon is fully upgraded. Most weapons want a full split, with the
// stat that matters least (the "dump") at 60 and the rest at 80, but some want
// something else, such as the Plasma Gun Mk II at 68/72/80/80/80. Marks of one
// weapon can differ (the Antax Mk V Combat Axe dumps Cleave Targets, the other
// Combat Axes Mobility), so every mark is listed. null means no recommendation.
//
// From the Steam guide "Hammer of the Emperor" (REFERENCES/), which gives
// "60% X, 80% everything else" per weapon or per mark. Where it offers two
// ("mobility or cleave targets"), the first is used. Some of its mark names
// are newer than ours; they were matched by weapon and mark order. It
// predates patch 1.14.0, so the Sisters Novitiate weapons have none yet.
//
// Only stats that differ from the cap are listed; the rest are at 80. Stats
// are in-game names and must be the mark's own, and every spread must total
// what a fully upgraded weapon does (380); the tests check this.

import { DUMP_MAX, STAT_CAP, dumpStat, statName, weaponStatIds, type StatSpread } from './weapon-stats.js';

/**
 * Most weapons want Mobility dumped, so a full split with Mobility at 60 always
 * counts as recommended, whatever the mark's own recommendation is (or if it has none).
 */
export const ALWAYS_RECOMMENDED_DUMP = 'Mobility';

/** A full split with this stat at 60. */
const dump = (stat: string) => ({ [stat]: DUMP_MAX });

const SOURCE: Record<string, Partial<Record<string, number>> | null> = {
	// "Devil's Claw" Sword
	combatsword_p1_m1: dump('Mobility'), // Catachan Mk I "Devil's Claw" Sword
	combatsword_p1_m2: dump('Mobility'), // Catachan Mk IV "Devil's Claw" Sword
	combatsword_p1_m3: dump('Mobility'), // Catachan Mk VII "Devil's Claw" Sword

	// Arbites Shock Maul
	powermaul_p2_m1: dump('Mobility'), // Mk III Branx Pattern Arbites Shock Maul

	// Arc Maul
	powermaul_p3_m1: dump('Mobility'),

	// Arc Rifle
	arc_rifle_p1_m1: dump('Mobility'),

	// Assault Chainaxe
	chainaxe_p1_m1: dump('Mobility'), // Orestes Mk IV Assault Chainaxe
	chainaxe_p1_m2: dump('Mobility'), // Orestes Mk XII Assault Chainaxe

	// Assault Chainsword
	chainsword_p1_m1: dump('Mobility'), // Cadia Mk IV Assault Chainsword
	chainsword_p1_m2: dump('Mobility'), // Cadia Mk XIIIg Assault Chainsword

	// Assault Shotgun
	shotgun_p2_m1: dump('Mobility'), // Ironhelm "Hacker" Mk IV Assault Shotgun (the guide's Double-Barrelled Shotgun)
	shotgun_p2_m3: dump('Mobility'),

	// Battle Maul & Slab Shield
	ogryn_powermaul_slabshield_p1_m1: dump('Defences'), // Orox Mk II Battle Maul & Mk III Slab Shield
	ogryn_powermaul_slabshield_p1_m2: dump('Defences'),

	// Blaze Force Greatsword
	forcesword_2h_p1_m1: null, // Covenant Mk VI Blaze Force Greatsword
	forcesword_2h_p1_m2: null, // Covenant Mk VIII Blaze Force Greatsword

	// Blaze Force Sword
	forcesword_p1_m1: null, // Obscurus Mk II Blaze Force Sword
	forcesword_p1_m2: null, // Deimos Mk IV Blaze Force Sword
	forcesword_p1_m3: null, // Illisi Mk V Blaze Force Sword

	// Bolt Pistol
	boltpistol_p1_m1: dump('Collateral'), // Godwyn-Branx Pattern Bolt Pistol
	boltpistol_p1_m2: dump('Collateral'), // Godwyn-Branx MkVI Bolt Pistol

	// Bone Saw
	saw_p1_m1: null, // Chirurgeon's Mk IV Bone Saw

	// Braced Autogun
	autogun_p2_m1: dump('Collateral'), // Columnus Mk II Braced Autogun
	autogun_p2_m2: dump('Collateral'), // Graia Mk IV Braced Autogun
	autogun_p2_m3: dump('Mobility'), // Agripinaa Mk VIII Braced Autogun

	// Bully Club
	ogryn_club_p2_m1: null, // "Brunt Special" Mk I Bully Club
	ogryn_club_p2_m2: null, // "Brunt's Pride" Mk II Bully Club
	ogryn_club_p2_m3: null, // "Brunt's Basher" Mk IIIb Bully Club

	// Cleaver
	ogryn_combatblade_p1_m1: null, // Krourk Mk VI Cleaver
	ogryn_combatblade_p1_m2: null, // Bull Butcher Mk III Cleaver
	ogryn_combatblade_p1_m3: null, // Krourk Mk IV Cleaver

	// Combat Axe
	combataxe_p1_m1: dump('Mobility'), // Rashad Mk II Combat Axe
	combataxe_p1_m2: dump('Cleave Targets'), // Antax Mk V Combat Axe
	combataxe_p1_m3: dump('Mobility'), // Achlys Mk VIII Combat Axe

	// Combat Blade
	combatknife_p1_m1: dump('Mobility'), // Catachan Mk III Combat Blade
	combatknife_p1_m2: dump('Mobility'), // Catachan Mk VI Combat Blade

	// Combat Shotgun
	shotgun_p1_m1: dump('Mobility'), // Lawbringer Mk VI Combat Shotgun
	shotgun_p1_m2: dump('Mobility'), // Agripinaa Mk VII Combat Shotgun
	shotgun_p1_m3: dump('Mobility'), // Kantrael Mk IX Combat Shotgun

	// Condemnor Stakethrower
	crossbow_p1_m1: null,

	// Crowbar
	crowbar_p1_m1: null, // Enginseer's Mk VI Crowbar

	// Crusher
	powermaul_2h_p1_m1: dump('Defences'), // Indignatus Mk IVe Crusher
	powermaul_2h_p1_m2: dump('Defences'),

	// Cryptic Transonic Claw
	cryptic_transonic_claw: null,

	// Dual Autopistols
	dual_autopistols_p1_m1: null, // Branx MkIII Dual Autopistols

	// Dual Stub Pistols
	dual_stubpistols_p1_m1: null, // Branx MkVIII Dual Stub Pistols

	// Duelling Sword
	combatsword_p3_m1: null, // Maccabian Mk II Duelling Sword
	combatsword_p3_m2: null, // Maccabian Mk IV Duelling Sword
	combatsword_p3_m3: null, // Maccabian Mk V Duelling Sword

	// Exterminator Shotgun
	shotgun_p4_m1: dump('Stability'), // Mk III Exaction Pattern Exterminator Shotgun
	shotgun_p4_m2: dump('Mobility'), // Mk VIII Exaction Pattern Exterminator Shotgun

	// Galvanic Rifle
	galvanic_rifle_p1_m1: dump('Mobility'),

	// Grenadier Gauntlet
	ogryn_gauntlet_p1_m1: dump('Melee Damage'), // Blastoom Mk III Grenadier Gauntlet

	// Hand Flamer
	flamer_pistol_p1_m1: null,

	// Headhunter Autogun
	autogun_p3_m1: null, // Vraks Mk III Headhunter Autogun
	autogun_p3_m2: null, // Vraks Mk VII Headhunter Autogun
	autogun_p3_m3: null, // Agripinaa Mk IX Headhunter Autogun

	// Heavy Eviscerator
	chainsword_2h_p1_m1: dump('Mobility'), // Tigrus Mk II Heavy Eviscerator
	chainsword_2h_p1_m2: dump('Cleave Targets'), // Tigrus Mk XV Heavy Eviscerator

	// Heavy Laspistol
	laspistol_p1_m1: dump('Stability'), // Accatran MG Mk II Heavy Laspistol
	laspistol_p1_m3: dump('Stability'), // Kantrael Mk X Heavy Laspistol

	// Heavy Stubber
	ogryn_heavystubber_p2_m1: dump('Collateral'), // Branx Pattern Heavy Stubber
	ogryn_heavystubber_p2_m2: dump('Collateral'), // Wide-Bore Branx Pattern Heavy Stubber
	ogryn_heavystubber_p2_m3: dump('Collateral'), // Cataclysm Branx Pattern Heavy Stubber

	// Heavy Sword
	combatsword_p2_m1: null, // Turtolsky Mk VI Heavy Sword
	combatsword_p2_m2: null, // Turtolsky Mk VII Heavy Sword
	combatsword_p2_m3: null, // Turtolsky Mk IX Heavy Sword

	// Helbore Lasgun
	lasgun_p2_m1: dump('Stability'), // Lucius Mk I Helbore Lasgun
	lasgun_p2_m2: dump('Stability'), // Lucius Mk II Helbore Lasgun
	lasgun_p2_m3: dump('Stability'), // Lucius Mk III Helbore Lasgun

	// Infantry Autogun
	autogun_p1_m1: dump('Mobility'), // Agripinaa Mk I Infantry Autogun
	autogun_p1_m2: dump('Ammo'), // Columnus Mk V Infantry Autogun
	autogun_p1_m3: dump('Ammo'), // Graia Mk VIII Infantry Autogun

	// Infantry Lasgun
	lasgun_p1_m1: dump('Mobility'), // Kantrael MG Ia Infantry Lasgun
	lasgun_p1_m2: dump('Mobility'), // Kantrael MG IV Infantry Lasgun
	lasgun_p1_m3: dump('Mobility'), // Kantrael MG XII Infantry Lasgun

	// Kickback
	ogryn_thumper_p1_m1: dump('Mobility'), // Lorenz Mk V Kickback
	ogryn_thumper_p1_m3: dump('Mobility'),

	// Latrine Shovel
	ogryn_club_p1_m1: null, // Brute-Brainer Mk III Latrine Shovel
	ogryn_club_p1_m2: null, // Brute-Brainer Mk XIX Latrine Shovel
	ogryn_club_p1_m3: null, // Brute-Brainer Mk V Latrine Shovel

	// Mace of the Righteous
	maul_2h_p1_m1: null,

	// Mechanicus Power Sword
	powersword_p3_m1: dump('Power Output'),

	// Meltagun
	meltagun_p1_m1: null,

	// Missile Launcher
	missile_launcher: null,

	// Needle Pistol
	needlepistol_p1_m1: null, // Branx MKVI Needle Pistol
	needlepistol_p1_m2: null, // Branx MKIV Needle Pistol
	needlepistol_p1_m3: null,

	// Novitiate Blade
	combatsword_p4_m1: null,
	combatsword_p4_m2: null,

	// Novitiate Blade and Shield
	combatsword_shield_p1_m1: null,
	combatsword_shield_p1_m2: null,

	// Ogryn Hammer 2h
	ogryn_hammer_2h_p1_m1: null,

	// Paired Transonic Blades
	transonic_sword_transonic_knife_p1_m1: dump('Cleave Efficiency'),

	// Penitent Eviscerator
	chainsword_2h_p2_m1: null,

	// Phosphor Blast Pistol
	phosphor_pistol_p1_m1: dump('Mobility'),

	// Pickaxe
	ogryn_pickaxe_2h_p1_m1: dump('Defences'), // Branx Pickaxe
	ogryn_pickaxe_2h_p1_m2: dump('Defences'), // Borovian Pickaxe
	ogryn_pickaxe_2h_p1_m3: dump('Defences'), // Karsolas Pickaxe

	// Plasma Gun
	plasmagun_p1_m1: { 'Thermal Resistance': 68, 'Charge Rate': 72 }, // M35 Magnacore Mk II Plasma Gun, from a comment on the guide
	plasmagun_p1_m2: dump('Thermal Resistance'), // Mk III, assumed

	// Power Falchion
	powersword_p2_m1: dump('Mobility'), // Aridin Mk I Power Falchion
	powersword_p2_m2: dump('Mobility'), // Lawbringer Mk IIb Power Falchion

	// Power Greatsword
	powersword_2h_p1_m1: null, // Scarus Mk II Power Greatsword
	powersword_2h_p1_m2: null, // Furious Onslaught Power Greatsword

	// Power Maul
	ogryn_powermaul_p1_m1: dump('Defences'), // Achlys Mk I Power Maul
	ogryn_powermaul_p1_m2: dump('Defences'),
	ogryn_powermaul_p1_m3: dump('Defences'),

	// Power Sword
	powersword_p1_m1: dump('Cleave Targets'), // Munitorum Mk III Power Sword
	powersword_p1_m2: dump('Cleave Targets'), // Munitorum Mk VI Power Sword

	// Purgation Flamer
	flamer_p1_m1: dump('Damage'), // Artemia Mk III Purgation Flamer

	// Purgatus Force Staff
	forcestaff_p2_m1: null, // Rifthaven Mk II Purgatus Force Staff

	// Quickdraw Stub Revolver
	stubrevolver_p1_m1: dump('Reload Speed'), // Zarona Mk IIa Quickdraw Stub Revolver
	stubrevolver_p1_m2: dump('Reload Speed'), // Agripinaa Mk XIV Quickdraw Stub Revolver

	// Recon Lasgun
	lasgun_p3_m1: dump('Collateral'), // Accatran Mk II Recon Lasgun
	lasgun_p3_m2: dump('Collateral'), // Accatran Mk VId Recon Lasgun
	lasgun_p3_m3: dump('Collateral'), // Accatran Mk VIIa Recon Lasgun

	// Ripper Gun
	ogryn_rippergun_p1_m1: null, // Foe-Rend Mk II Ripper Gun
	ogryn_rippergun_p1_m2: null, // Foe-Rend Mk V Ripper Gun
	ogryn_rippergun_p1_m3: null, // Foe-Rend Mk VI Ripper Gun

	// Rumbler
	ogryn_thumper_p1_m2: null, // Lorenz Mk VI Rumbler

	// Sapper Shovel
	combataxe_p3_m1: dump('Mobility'), // Standard-issue Munitorum Sapper Shovel
	combataxe_p3_m2: dump('Mobility'), // Munitorum Mk III Sapper Shovel
	combataxe_p3_m3: dump('Mobility'), // Munitorum Mk VII Sapper Shovel

	// Shivs
	dual_shivs_p1_m1: null, // Improvised Mk I Shivs
	dual_shivs_p1_m2: null, // Improvised Mk III Shivs

	// Shock Maul
	powermaul_p1_m1: dump('Mobility'), // Agni Mk Ia Shock Maul
	powermaul_p1_m2: dump('Mobility'), // Indignatus Mk III Shock Maul

	// Shock Maul and Suppression Shield
	powermaul_shield_p1_m1: dump('Power Output'), // Shock Maul and Suppression Shield
	powermaul_shield_p1_m2: dump('Power Output'), // Shock Maul and Suppression Shield

	// Shotgun
	shotgun_p3_m1: null,

	// Shredder Autopistol
	autopistol_p1_m1: dump('Collateral'), // Ius Mk III Shredder Autopistol

	// Spearhead Boltgun
	bolter_p1_m1: dump('Mobility'), // Locke Mk IIb Spearhead Boltgun
	bolter_p1_m2: dump('Collateral'), // Locke Mk III Spearhead Boltgun

	// Subductor Shotpistol and Riot Shield
	shotpistol_shield_p1_m1: dump('Mobility'), // Mk IV Judgement Pattern Subductor Shotpistol and Riot Shield

	// Surge Force Staff
	forcestaff_p3_m1: null, // Nomanus Mk VI Surge Force Staff

	// Tactical Axe
	combataxe_p2_m1: dump('Mobility'), // Atrox Mk II Tactical Axe
	combataxe_p2_m2: dump('Mobility'), // Atrox Mk IV Tactical Axe
	combataxe_p2_m3: dump('Mobility'), // Atrox Mk VII Tactical Axe

	// Thunder Hammer
	thunderhammer_2h_p1_m1: dump('Defences'), // Crucis Mk II Thunder Hammer
	thunderhammer_2h_p1_m2: dump('Defences'), // Ironhelm Mk IV Thunder Hammer

	// Transonic Knife
	transonic_knife_p1_m1: null,

	// Transonic Sword
	transonic_sword_p1_m1: null,

	// Trauma Force Staff
	forcestaff_p1_m1: null, // Equinox Mk III Trauma Force Staff

	// Twin-Linked Heavy Stubber
	ogryn_heavystubber_p1_m1: dump('Collateral'), // Krourk Mk V Twin-Linked Heavy Stubber
	ogryn_heavystubber_p1_m2: dump('Collateral'), // Gorgonum Mk IV Twin-Linked Heavy Stubber
	ogryn_heavystubber_p1_m3: dump('Collateral'), // Achlys Mk VII Twin-Linked Heavy Stubber

	// Voidstrike Force Staff
	forcestaff_p4_m1: null, // Equinox Mk IV Voidstrike Force Staff
};

export interface RecommendedStat {
	/** Stat id, such as `lasgun_p2_m2_dps_stat`. */
	id: string;
	name: string;
	/** What it should top out at once the weapon is fully upgraded. */
	max: number;
}

/** Each mark's recommended spread, with every one of its stats in the game's order. */
export const RECOMMENDED_SPREADS: Record<string, RecommendedStat[] | null> = Object.fromEntries(
	Object.entries(SOURCE).map(([template, maxes]) => [
		template,
		maxes &&
			(weaponStatIds(template) ?? []).map((id) => {
				const name = statName(id);
				return { id, name, max: maxes[name] ?? STAT_CAP };
			})
	])
);

/** A weapon template's recommended spread, if we have one. */
export const recommendedSpread = (template: string): RecommendedStat[] | undefined =>
	RECOMMENDED_SPREADS[template] ?? undefined;

/** A weapon template's recommended dump stat, if its recommendation is a full split. */
export function recommendedDump(template: string): string | undefined {
	const spread = recommendedSpread(template);
	const low = spread?.filter((s) => s.max !== STAT_CAP) ?? [];
	return low.length === 1 && low[0].max === DUMP_MAX ? low[0].name : undefined;
}

/**
 * Whether a weapon tops out at exactly its mark's recommended spread, or at a
 * full split with Mobility dumped.
 */
export function matchesRecommendedSpread(template: string, spread: StatSpread[]): boolean {
	if (dumpStat(spread)?.name === ALWAYS_RECOMMENDED_DUMP) return true;
	const recommended = recommendedSpread(template);
	if (!recommended || spread.length !== recommended.length) return false;
	return recommended.every((r) => spread.find((s) => s.id === r.id)?.max === r.max);
}
