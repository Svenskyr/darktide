// Every player weapon mark, keyed by template (such as `lasgun_p1_m1`): its
// family, manufacturer, mark, stats and recommended spreads. Edited by hand.
//
// The family is the name the game shows, such as "Infantry Lasgun". A mark's
// full name is its manufacturer, mark and family, such as "Kantrael Mk VII
// Infantry Lasgun"; marks with neither are known by their family alone.
//
// Stats map each stat id, as the armoury sends it, to its in-game name, in the
// order the game lists them. Ids are not always the mark's own: marks often
// share one (`autogun_p1_m2` uses `autogun_p1_m1_mobility_stat`).
//
// Recommended spreads give the max each stat should reach once the weapon is
// fully upgraded, keyed by in-game name, preferred first. Only stats below the
// cap are listed; the rest are at 80. So a full split is one stat at 60, and
// every spread must total 380 once the rest are filled in. Empty means no
// recommendation yet. Most come from the Steam guide "Hammer of the Emperor"
// (REFERENCES/); see recommended-spreads.ts for how it was read.

export interface Weapon {
	/** The name the game shows, such as "Infantry Lasgun". */
	family: string;
	manufacturer?: string;
	mark?: string;
	/** Stat id to in-game name, in the game's order. */
	stats: Record<string, string>;
	/** Stat name to the max it should reach once fully upgraded, for stats below 80; preferred spread first. */
	recommended: Record<string, number>[];
}

export const WEAPONS: Record<string, Weapon> = {
	combatsword_p1_m1: {
		family: "\"Devil's Claw\" Sword",
		manufacturer: 'Catachan',
		mark: 'Mk I',
		stats: {
			combatsword_p1_m1_dps_stat: 'Damage',
			combatsword_p1_m1_cleave_damage_stat: 'Cleave Damage',
			combatsword_p1_m1_finesse_stat: 'Finesse',
			combatsword_p1_m1_cleave_targets_stat: 'Cleave Targets',
			combatsword_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	combatsword_p1_m2: {
		family: "\"Devil's Claw\" Sword",
		manufacturer: 'Catachan',
		mark: 'Mk IV',
		stats: {
			combatsword_p1_m1_dps_stat: 'Damage',
			combatsword_p1_m1_finesse_stat: 'Finesse',
			combatsword_p1_m1_cleave_damage_stat: 'Cleave Damage',
			combatsword_p1_m1_cleave_targets_stat: 'Cleave Targets',
			combatsword_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	combatsword_p1_m3: {
		family: "\"Devil's Claw\" Sword",
		manufacturer: 'Catachan',
		mark: 'Mk VII',
		stats: {
			combatsword_p1_m1_dps_stat: 'Damage',
			combatsword_p1_m1_cleave_damage_stat: 'Cleave Damage',
			combatsword_p1_m1_finesse_stat: 'Finesse',
			combatsword_p1_m1_cleave_targets_stat: 'Cleave Targets',
			combatsword_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	powermaul_p2_m1: {
		family: 'Arbites Shock Maul',
		manufacturer: 'Branx Pattern',
		mark: 'Mk III',
		stats: {
			powermaul_p2_m1_dps_stat: 'Damage',
			powermaul_p2_m1_armor_pierce_stat: 'Penetration',
			powermaul_p2_m1_control_stat: 'Crowd Control',
			powermaul_p2_m1_finesse_stat: 'Finesse',
			powermaul_p2_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	powermaul_p3_m1: {
		family: 'Arc Maul',
		manufacturer: 'Branx',
		mark: 'Mk III',
		stats: {
			powermaul_p3_m1_dps_stat: 'Damage',
			powermaul_p3_m1_armor_pierce_stat: 'Penetration',
			powermaul_p3_m1_control_stat: 'Crowd Control',
			powermaul_p3_m1_arc_stat: 'Arc',
			powermaul_p3_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	arc_rifle_p1_m1: {
		family: 'Arc Rifle',
		manufacturer: 'Branx',
		mark: 'Mk IV',
		stats: {
			arc_rifle_p1_m1_dps_stat: 'Damage',
			arc_rifle_p1_m1_reload_speed_stat: 'Reload Speed',
			arc_rifle_p1_m1_arc_stat: 'Arc',
			arc_rifle_p1_m1_mobility_stat: 'Mobility',
			arc_rifle_p1_m1_ammo_stat: 'Ammo',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	chainaxe_p1_m1: {
		family: 'Assault Chainaxe',
		manufacturer: 'Orestes',
		mark: 'Mk IV',
		stats: {
			chainaxe_dps_stat: 'Damage',
			chainaxe_armor_pierce_stat: 'Penetration',
			chainaxe_defence_stat: 'Defences',
			chainaxe_sawing_stat: 'Shredder',
			chainaxe_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	chainaxe_p1_m2: {
		family: 'Assault Chainaxe',
		manufacturer: 'Orestes',
		mark: 'Mk XII',
		stats: {
			chainaxe_dps_stat: 'Damage',
			chainaxe_armor_pierce_stat: 'Penetration',
			chainaxe_defence_stat: 'Defences',
			chainaxe_sawing_stat: 'Shredder',
			chainaxe_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	chainsword_p1_m1: {
		family: 'Assault Chainsword',
		manufacturer: 'Cadia',
		mark: 'Mk IV',
		stats: {
			chainsword_p1_m1_dps_stat: 'Damage',
			chainsword_p1_m1_armor_pierce_stat: 'Penetration',
			chainsword_p1_m1_finesse_stat: 'Finesse',
			chainsword_p1_m1_mobility_stat: 'Mobility',
			chainsword_p1_m1_sawing_stat: 'Shredder',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	chainsword_p1_m2: {
		family: 'Assault Chainsword',
		manufacturer: 'Cadia',
		mark: 'Mk XIIIg',
		stats: {
			chainsword_p1_m2_dps_stat: 'Damage',
			chainsword_p1_m2_armor_pierce_stat: 'Penetration',
			chainsword_p1_m2_finesse_stat: 'Finesse',
			chainsword_p1_m2_mobility_stat: 'Mobility',
			chainsword_p1_m2_sawing_stat: 'Shredder',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	shotgun_p2_m1: {
		family: 'Double-Barrelled Shotgun',
		manufacturer: 'Crucis',
		mark: 'Mk XI',
		stats: {
			shotgun_p2_m1_dps_stat: 'Damage',
			shotgun_p2_m1_power_stat: 'Stopping Power',
			shotgun_p2_m1_mobility_stat: 'Mobility',
			shotgun_p2_m1_range_stat: 'Range',
			shotgun_p2_m1_reload_speed_stat: 'Reload Speed',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	shotgun_p2_m3: {
		family: 'Double-Barrelled Shotgun',
		manufacturer: 'Krourk',
		mark: 'Mk IV',
		stats: {
			shotgun_p2_m3_dps_stat: 'Damage',
			shotgun_p2_m3_power_stat: 'Stopping Power',
			shotgun_p2_m3_mobility_stat: 'Mobility',
			shotgun_p2_m3_range_stat: 'Range',
			shotgun_p2_m3_reload_speed_stat: 'Reload Speed',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	ogryn_powermaul_slabshield_p1_m1: {
		family: 'Battle Maul & Slab Shield',
		manufacturer: 'Orox',
		mark: 'Mk II & Mk III',
		stats: {
			ogryn_powermaul_slabshield_dps_stat: 'Damage',
			ogryn_powermaul_slabshield_armor_pierce_stat: 'Penetration',
			ogryn_powermaul_slabshield_control_stat: 'Crowd Control',
			ogryn_powermaul_slabshield_cleave_damage_stat: 'Cleave Damage',
			ogryn_powermaul_slabshield_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},
	ogryn_powermaul_slabshield_p1_m2: {
		family: 'Battle Maul & Slab Shield',
		manufacturer: 'Gromm',
		mark: 'Mk I & Mk V',
		stats: {
			ogryn_powermaul_slabshield_dps_stat: 'Damage',
			ogryn_powermaul_slabshield_armor_pierce_stat: 'Penetration',
			ogryn_powermaul_slabshield_control_stat: 'Crowd Control',
			ogryn_powermaul_slabshield_cleave_damage_stat: 'Cleave Damage',
			ogryn_powermaul_slabshield_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},

	forcesword_2h_p1_m1: {
		family: 'Blaze Force Greatsword',
		manufacturer: 'Covenant',
		mark: 'Mk VI',
		stats: {
			forcesword_2h_p1_m1_dps_stat: 'Damage',
			forcesword_2h_p1_m1_weapon_special_warp_charge_cost: 'Warp Resistance',
			forcesword_2h_p1_m1_finesse_stat: 'Finesse',
			forcesword_2h_p1_m1_cleave_damage_stat: 'Cleave Damage',
			forcesword_2h_p1_m1_defence_stat: 'Defences',
		},
		recommended: []
	},
	forcesword_2h_p1_m2: {
		family: 'Blaze Force Greatsword',
		manufacturer: 'Covenant',
		mark: 'Mk VIII',
		stats: {
			forcesword_2h_p1_m2_dps_stat: 'Damage',
			forcesword_2h_p1_m2_weapon_special_warp_charge_cost: 'Warp Resistance',
			forcesword_2h_p1_m2_finesse_stat: 'Finesse',
			forcesword_2h_p1_m2_cleave_damage_stat: 'Cleave Damage',
			forcesword_2h_p1_m2_defence_stat: 'Defences',
		},
		recommended: []
	},

	forcesword_p1_m1: {
		family: 'Blaze Force Sword',
		manufacturer: 'Obscurus',
		mark: 'Mk II',
		stats: {
			forcesword_p1_m1_dps_stat: 'Damage',
			forcesword_p1_m1_finesse_stat: 'Finesse',
			forcesword_p1_m1_first_target_stat: 'First Target',
			forcesword_p1_m1_weapon_special_warp_charge_cost: 'Warp Resistance',
			forcesword_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: []
	},
	forcesword_p1_m2: {
		family: 'Blaze Force Sword',
		manufacturer: 'Deimos',
		mark: 'Mk IV',
		stats: {
			forcesword_p1_m1_dps_stat: 'Damage',
			forcesword_p1_m1_finesse_stat: 'Finesse',
			forcesword_p1_m1_first_target_stat: 'First Target',
			forcesword_p1_m1_weapon_special_warp_charge_cost: 'Warp Resistance',
			forcesword_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: []
	},
	forcesword_p1_m3: {
		family: 'Blaze Force Sword',
		manufacturer: 'Illisi',
		mark: 'Mk V',
		stats: {
			forcesword_p1_m1_dps_stat: 'Damage',
			forcesword_p1_m1_finesse_stat: 'Finesse',
			forcesword_p1_m1_first_target_stat: 'First Target',
			forcesword_p1_m1_weapon_special_warp_charge_cost: 'Warp Resistance',
			forcesword_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: []
	},

	boltpistol_p1_m1: {
		family: 'Bolt Pistol',
		manufacturer: 'Godwyn-Branx',
		mark: 'Mk IV',
		stats: {
			boltpistol_p1_m1_dps_stat: 'Damage',
			boltpistol_p1_m1_stability_stat: 'Stability',
			boltpistol_p1_m1_mobility_stat: 'Mobility',
			boltpistol_p1_m1_reload_speed_stat: 'Reload Speed',
			boltpistol_p1_m1_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	boltpistol_p1_m2: {
		family: 'Bolt Pistol',
		manufacturer: 'Godwyn-Branx',
		mark: 'Mk VI',
		stats: {
			boltpistol_p1_m2_dps_stat: 'Damage',
			boltpistol_p1_m2_stability_stat: 'Stability',
			boltpistol_p1_m2_mobility_stat: 'Mobility',
			boltpistol_p1_m2_reload_speed_stat: 'Reload Speed',
			boltpistol_p1_m2_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},

	saw_p1_m1: {
		family: 'Bone Saw',
		manufacturer: "Chirurgeon's",
		mark: 'Mk IV',
		stats: {
			saw_p1_m1_dps_stat: 'Damage',
			saw_p1_m1_crit_stat: 'Critical Bonus',
			saw_p1_m1_first_target_stat: 'First Target',
			saw_p1_m1_mobility_stat: 'Mobility',
			saw_p1_m1_finesse_stat: 'Finesse',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	autogun_p2_m1: {
		family: 'Braced Autogun',
		manufacturer: 'Vraks',
		mark: 'Mk II',
		stats: {
			autogun_p2_m1_dps_stat: 'Damage',
			autogun_p2_m1_ammo_stat: 'Ammo',
			autogun_p2_m1_stability_stat: 'Stability',
			autogun_p2_m1_control_stat: 'Collateral',
			autogun_p2_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	autogun_p2_m2: {
		family: 'Braced Autogun',
		manufacturer: 'Graia',
		mark: 'Mk IV',
		stats: {
			autogun_p2_m2_dps_stat: 'Damage',
			autogun_p2_m2_ammo_stat: 'Ammo',
			autogun_p2_m2_stability_stat: 'Stability',
			autogun_p2_m2_control_stat: 'Collateral',
			autogun_p2_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	autogun_p2_m3: {
		family: 'Braced Autogun',
		manufacturer: 'Agripinaa',
		mark: 'Mk VIII',
		stats: {
			autogun_p2_m3_dps_stat: 'Damage',
			autogun_p2_m3_ammo_stat: 'Ammo',
			autogun_p2_m3_stability_stat: 'Stability',
			autogun_p2_m3_power_stat: 'Stopping Power',
			autogun_p2_m3_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	ogryn_club_p2_m1: {
		family: 'Bully Club',
		manufacturer: '"Brunt Special"',
		mark: 'Mk I',
		stats: {
			ogryn_club_p2_m1_dps_stat: 'Damage',
			ogryn_club_p2_m1_armor_pierce_stat: 'Penetration',
			ogryn_club_p2_m1_finesse_stat: 'Finesse',
			ogryn_club_p2_m1_defence_stat: 'Defences',
			ogryn_club_p2_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Defences': 60 }, { 'Mobility': 60 }]
	},
	ogryn_club_p2_m2: {
		family: 'Bully Club',
		manufacturer: "\"Brunt's Pride\"",
		mark: 'Mk II',
		stats: {
			ogryn_club_p2_m2_dps_stat: 'Damage',
			ogryn_club_p2_m2_armor_pierce_stat: 'Penetration',
			ogryn_club_p2_m2_finesse_stat: 'Finesse',
			ogryn_club_p2_m2_defence_stat: 'Defences',
			ogryn_club_p2_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Defences': 60 }, { 'Mobility': 60 }]
	},
	ogryn_club_p2_m3: {
		family: 'Bully Club',
		manufacturer: "\"Brunt's Basher\"",
		mark: 'Mk IIIb',
		stats: {
			ogryn_club_p2_m3_dps_stat: 'Damage',
			ogryn_club_p2_m3_armor_pierce_stat: 'Penetration',
			ogryn_club_p2_m3_finesse_stat: 'Finesse',
			ogryn_club_p2_m3_defence_stat: 'Defences',
			ogryn_club_p2_m3_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Defences': 60 }, { 'Mobility': 60 }]
	},

	ogryn_combatblade_p1_m1: {
		family: 'Cleaver',
		manufacturer: 'Krourk',
		mark: 'Mk VI',
		stats: {
			ogryn_combatblade_p1_m1_dps_stat: 'Damage',
			ogryn_combatblade_p1_m1_armor_pierce_stat: 'Penetration',
			ogryn_combatblade_p1_m1_cleave_stat: 'Cleave Damage',
			ogryn_combatblade_p1_m1_first_target_stat: 'First Target',
			ogryn_combatblade_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	ogryn_combatblade_p1_m2: {
		family: 'Cleaver',
		manufacturer: 'Bull Butcher',
		mark: 'Mk III',
		stats: {
			ogryn_combatblade_p1_m1_dps_stat: 'Damage',
			ogryn_combatblade_p1_m1_armor_pierce_stat: 'Penetration',
			ogryn_combatblade_p1_m1_cleave_stat: 'Cleave Damage',
			ogryn_combatblade_p1_m1_first_target_stat: 'First Target',
			ogryn_combatblade_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	ogryn_combatblade_p1_m3: {
		family: 'Cleaver',
		manufacturer: 'Krourk',
		mark: 'Mk IV',
		stats: {
			ogryn_combatblade_p1_m1_dps_stat: 'Damage',
			ogryn_combatblade_p1_m1_armor_pierce_stat: 'Penetration',
			ogryn_combatblade_p1_m1_cleave_stat: 'Cleave Damage',
			ogryn_combatblade_p1_m1_first_target_stat: 'First Target',
			ogryn_combatblade_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	combataxe_p1_m1: {
		family: 'Combat Axe',
		manufacturer: 'Rashad',
		mark: 'Mk II',
		stats: {
			combataxe_p1_m1_dps_stat: 'Damage',
			combataxe_p1_m1_armor_pierce_stat: 'Penetration',
			combataxe_p1_m1_finesse_stat: 'Finesse',
			combataxe_p1_m1_first_target_stat: 'First Target',
			combataxe_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	combataxe_p1_m2: {
		family: 'Combat Axe',
		manufacturer: 'Antax',
		mark: 'Mk V',
		stats: {
			combataxe_p1_m1_dps_stat: 'Damage',
			combataxe_p1_m1_armor_pierce_stat: 'Penetration',
			combataxe_cleave_targets_stat: 'Cleave Targets',
			combataxe_p1_m1_first_target_stat: 'First Target',
			combataxe_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Cleave Targets': 60 }]
	},
	combataxe_p1_m3: {
		family: 'Combat Axe',
		manufacturer: 'Achlys',
		mark: 'Mk VIII',
		stats: {
			combataxe_p1_m1_dps_stat: 'Damage',
			combataxe_p1_m1_armor_pierce_stat: 'Penetration',
			combataxe_p1_m1_finesse_stat: 'Finesse',
			combataxe_p1_m1_first_target_stat: 'First Target',
			combataxe_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	combatknife_p1_m1: {
		family: 'Combat Blade',
		manufacturer: 'Catachan',
		mark: 'Mk III',
		stats: {
			combatknife_p1_m1_dps_stat: 'Damage',
			combatknife_p1_m1_armor_pierce_stat: 'Penetration',
			combatknife_p1_m1_finesse_stat: 'Finesse',
			combatknife_p1_m1_first_target_stat: 'First Target',
			combatknife_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	combatknife_p1_m2: {
		family: 'Combat Blade',
		manufacturer: 'Catachan',
		mark: 'Mk VI',
		stats: {
			combatknife_p1_m2_dps_stat: 'Damage',
			combatknife_p1_m2_armor_pierce_stat: 'Penetration',
			combatknife_p1_m2_finesse_stat: 'Finesse',
			combatknife_p1_m2_first_target_stat: 'First Target',
			combatknife_p1_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	shotgun_p1_m1: {
		family: 'Combat Shotgun',
		manufacturer: 'Zarona',
		mark: 'Mk VI',
		stats: {
			shotgun_p1_m1_dps_stat: 'Damage',
			shotgun_p1_m1_power_stat: 'Stopping Power',
			shotgun_p1_m1_stability_stat: 'Stability',
			shotgun_p1_m1_ammo_stat: 'Ammo',
			shotgun_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	shotgun_p1_m2: {
		family: 'Combat Shotgun',
		manufacturer: 'Agripinaa',
		mark: 'Mk VII',
		stats: {
			shotgun_p1_m2_dps_stat: 'Damage',
			shotgun_p1_m2_power_stat: 'Stopping Power',
			shotgun_p1_m2_stability_stat: 'Stability',
			shotgun_p1_m2_ammo_stat: 'Ammo',
			shotgun_p1_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	shotgun_p1_m3: {
		family: 'Combat Shotgun',
		manufacturer: 'Accatran',
		mark: 'Mk IX',
		stats: {
			shotgun_p1_m3_dps_stat: 'Damage',
			shotgun_p1_m3_power_stat: 'Stopping Power',
			shotgun_p1_m3_stability_stat: 'Stability',
			shotgun_p1_m3_ammo_stat: 'Ammo',
			shotgun_p1_m3_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	crossbow_p1_m1: {
		family: 'Condemnor Stakethrower',
		manufacturer: 'Banisher',
		mark: 'Mk VII',
		stats: {
			crossbow_p1_m1_dps_stat: 'Damage',
			crossbow_p1_m1_stability_stat: 'Stability',
			crossbow_p1_m1_mobility_stat: 'Mobility',
			crossbow_p1_m1_reload_speed_stat: 'Reload Speed',
			crossbow_p1_m1_control_stat: 'Collateral',
		},
    recommended: [{ 'Collateral': 60 }, { 'Mobility': 60 }]
	},

	crowbar_p1_m1: {
		family: 'Crowbar',
		manufacturer: "Enginseer's",
		mark: 'Mk VI',
		stats: {
			crowbar_p1_m1_dps_stat: 'Damage',
			crowbar_p1_m1_defence_stat: 'Defences',
			crowbar_p1_m1_armor_pierce_stat: 'Penetration',
			crowbar_p1_m1_first_target_stat: 'First Target',
			crowbar_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Defences': 60 }, { 'Mobility': 60 }]
	},

	powermaul_2h_p1_m1: {
		family: 'Crusher',
		manufacturer: 'Indignatus',
		mark: 'Mk IVe',
		stats: {
			powermaul_2h_dps_stat: 'Damage',
			powermaul_2h_control_stat: 'Crowd Control',
			powermaul_2h_armor_pierce_stat: 'Penetration',
			ogryn_powermaul_power_output_stat: 'Power Output',
			powermaul_2h_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},
	powermaul_2h_p1_m2: {
		family: 'Crusher',
		manufacturer: 'Krourk',
		mark: 'Mk VII',
		stats: {
			powermaul_2h_dps_stat: 'Damage',
			powermaul_2h_control_stat: 'Crowd Control',
			powermaul_2h_armor_pierce_stat: 'Penetration',
			ogryn_powermaul_power_output_stat: 'Power Output',
			powermaul_2h_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},

	// This doesn't seem to be a thing.
	// cryptic_transonic_claw: {
	// 	family: 'Cryptic Transonic Claw',
	// 	stats: {
	// 		combatknife_p1_m1_dps_stat: 'Damage',
	// 		combatknife_p1_m1_armor_pierce_stat: 'Penetration',
	// 		combatknife_p1_m1_finesse_stat: 'Finesse',
	// 		combatknife_p1_m1_first_target_stat: 'First Target',
	// 		combatknife_p1_m1_mobility_stat: 'Mobility',
	// 	},
	// 	recommended: []
	// },

	dual_autopistols_p1_m1: {
		family: 'Dual Autopistols',
		manufacturer: 'Branx',
		mark: 'Mk III',
		stats: {
			dual_autopistols_p1_dps_stat: 'Damage',
			dual_autopistols_p1_mobility_stat: 'Mobility',
			dual_autopistols_p1_power_stat: 'Stopping Power',
			dual_autopistols_p1_control_stat: 'Collateral',
			dual_autopistols_p1_ammo_stat: 'Ammo',
		},
		recommended: [{ 'Ammo': 60 }, { 'Mobility': 60 }]
	},

	dual_stubpistols_p1_m1: {
		family: 'Dual Stub Pistols',
		manufacturer: 'Branx',
		mark: 'Mk VIII',
		stats: {
			dual_stubpistols_p1_dps_stat: 'Damage',
			dual_stubpistols_p1_control_stat: 'Collateral',
			dual_stubpistols_p1_mobility_stat: 'Mobility',
			dual_stubpistols_p1_piercing_stat: 'Penetration',
			dual_stubpistols_p1_crit_stat: 'Critical Bonus',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	combatsword_p3_m1: {
		family: 'Duelling Sword',
		manufacturer: 'Maccabian',
		mark: 'Mk II',
		stats: {
			combatsword_p3_m1_dps_stat: 'Damage',
			combatsword_p3_m1_finesse_stat: 'Finesse',
			combatsword_p3_m1_armor_pierce_stat: 'Penetration',
			combatsword_p3_m1_cleave_damage_stat: 'Cleave Damage',
			combatsword_p3_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }, { 'Cleave Damage': 60 }]
	},
	combatsword_p3_m2: {
		family: 'Duelling Sword',
		manufacturer: 'Maccabian',
		mark: 'Mk IV',
		stats: {
			combatsword_p3_m2_dps_stat: 'Damage',
			combatsword_p3_m2_finesse_stat: 'Finesse',
			combatsword_p3_m2_armor_pierce_stat: 'Penetration',
			combatsword_p3_m2_cleave_damage_stat: 'Cleave Damage',
			combatsword_p3_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }, { 'Cleave Damage': 60 }]
	},
	combatsword_p3_m3: {
		family: 'Duelling Sword',
		manufacturer: 'Maccabian',
		mark: 'Mk V',
		stats: {
			combatsword_p3_m3_dps_stat: 'Damage',
			combatsword_p3_m3_finesse_stat: 'Finesse',
			combatsword_p3_m3_armor_pierce_stat: 'Penetration',
			combatsword_p3_m3_defence_stat: 'Defences',
			combatsword_p3_m3_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Defences': 60 }, { 'Mobility': 60 }]
	},

	shotgun_p4_m1: {
		family: 'Exterminator Shotgun',
		manufacturer: 'Exaction',
		mark: 'Mk III',
		stats: {
			shotgun_p4_m1_dps_stat: 'Damage',
			shotgun_p4_m1_power_stat: 'Stopping Power',
			shotgun_p4_m1_stability_stat: 'Stability',
			shotgun_p4_m1_ammo_stat: 'Ammo',
			shotgun_p4_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	shotgun_p4_m2: {
		family: 'Exterminator Shotgun',
		manufacturer: 'Exaction',
		mark: 'Mk VIII',
		stats: {
			shotgun_p4_m2_dps_stat: 'Damage',
			shotgun_p4_m2_power_stat: 'Stopping Power',
			shotgun_p4_m2_stability_stat: 'Stability',
			shotgun_p4_m2_ammo_stat: 'Ammo',
			shotgun_p4_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	galvanic_rifle_p1_m1: {
		family: 'Galvanic Rifle',
		manufacturer: 'Branx',
		mark: 'Mk CV',
		stats: {
			galvanic_rifle_p1_m1_dps_stat: 'Damage',
			galvanic_rifle_p1_m1_ammo_stat: 'Ammo',
			galvanic_rifle_p1_m1_power_stat: 'Stopping Power',
			galvanic_rifle_p1_m1_finesse_stat: 'Finesse',
			galvanic_rifle_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	ogryn_gauntlet_p1_m1: {
		family: 'Grenadier Gauntlet',
		manufacturer: 'Blastoom',
		mark: 'Mk III',
		stats: {
			ogryn_gauntlet_p1_m1_ammo: 'Ammo',
			ogryn_gauntlet_p1_m1_explosion_damage: 'Blast Damage',
			ogryn_gauntlet_p1_m1_explosion_size: 'Blast Radius',
			ogryn_gauntlet_p1_m1_dps_stat: 'Melee Damage',
			ogryn_gauntlet_p1_m1_explosion_antiarmor: 'Penetration (Blast)',
		},
		recommended: [{ 'Melee Damage': 60 }]
	},

	flamer_pistol_p1_m1: {
		family: 'Hand Flamer',
		manufacturer: 'Purgatus',
		mark: 'Mk IV',
		stats: {
			flamer_pistol_p1_m1_ammo_stat: 'Ammo',
			flamer_pistol_p1_m1_mobility_stat: 'Mobility',
			flamer_pistol_p1_m1_burninating_stat: 'Burn',
			flamer_pistol_p1_m1_damage_stat: 'Damage',
			flamer_pistol_p1_m1_size_of_flame_stat: 'Cloud Radius',
		},
		recommended: [{ 'Damage': 60 }, { 'Mobility': 60 }]
	},

	autogun_p3_m1: {
		family: 'Vigilant Autogun',
		manufacturer: 'Columnus',
		mark: 'Mk III',
		stats: {
			autogun_p3_m1_dps_stat: 'Damage',
			autogun_p3_m1_ammo_stat: 'Ammo',
			autogun_p3_m1_stability_stat: 'Stability',
			autogun_p3_m1_power_stat: 'Stopping Power',
			autogun_p3_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	autogun_p3_m2: {
		family: 'Vigilant Autogun',
		manufacturer: 'Graia',
		mark: 'Mk VII',
		stats: {
			autogun_p3_m1_dps_stat: 'Damage',
			autogun_p3_m1_ammo_stat: 'Ammo',
			autogun_p3_m1_stability_stat: 'Stability',
			autogun_p3_m1_power_stat: 'Stopping Power',
			autogun_p3_m1_mobility_stat: 'Mobility',
		},
    recommended: [{ 'Mobility': 60 }]
	},
	autogun_p3_m3: {
		family: 'Vigilant Autogun',
		manufacturer: 'Agripinaa',
		mark: 'Mk IX',
		stats: {
			autogun_p3_m1_dps_stat: 'Damage',
			autogun_p3_m1_ammo_stat: 'Ammo',
			autogun_p3_m1_stability_stat: 'Stability',
			autogun_p3_m1_power_stat: 'Stopping Power',
			autogun_p3_m1_mobility_stat: 'Mobility',
		},
    recommended: [{ 'Mobility': 60 }]
	},

	chainsword_2h_p1_m1: {
		family: 'Heavy Eviscerator',
		manufacturer: 'Tigrus',
		mark: 'Mk II',
		stats: {
			chainsword_2h_dps_stat: 'Damage',
			chainsword_2h_armor_pierce_stat: 'Penetration',
			chainsword_2h_cleave_targets_stat: 'Cleave Targets',
			chainsword_2h_sawing_stat: 'Shredder',
			chainsword_2h_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	chainsword_2h_p1_m2: {
		family: 'Heavy Eviscerator',
		manufacturer: 'Tigrus',
		mark: 'Mk XV',
		stats: {
			chainsword_2h_dps_stat: 'Damage',
			chainsword_2h_armor_pierce_stat: 'Penetration',
			chainsword_2h_cleave_targets_stat: 'Cleave Targets',
			chainsword_2h_sawing_stat: 'Shredder',
			chainsword_2h_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Cleave Targets': 60 }, { 'Mobility': 60 }]
	},

	laspistol_p1_m1: {
		family: 'Heavy Laspistol',
		manufacturer: 'Accatran MG',
		mark: 'Mk II',
		stats: {
			laspistol_dps_stat: 'Damage',
			laspistol_mobility_stat: 'Mobility',
			laspistol_stability_stat: 'Stability',
			laspistol_power_stat: 'Stopping Power',
			laspistol_ammo_stat: 'Ammo',
		},
		recommended: [{ 'Stability': 60 }, { 'Mobility': 60 }]
	},
	laspistol_p1_m3: {
		family: 'Heavy Laspistol',
		manufacturer: 'Kantrael',
		mark: 'Mk X',
		stats: {
			laspistol_dps_stat: 'Damage',
			laspistol_mobility_stat: 'Mobility',
			laspistol_stability_stat: 'Stability',
			laspistol_power_stat: 'Stopping Power',
			laspistol_ammo_stat: 'Ammo',
		},
		recommended: [{ 'Stability': 60 }, { 'Mobility': 60 }]
	},

	ogryn_heavystubber_p2_m1: {
		family: 'Heavy Stubber',
		manufacturer: 'Krourk',
		mark: 'Mk IIa',
		stats: {
			ogryn_heavystubber_p2_m1_dps_stat: 'Damage',
			ogryn_heavystubber_p2_m1_stability_stat: 'Stability',
			ogryn_heavystubber_p2_m1_range_stat: 'Range',
			ogryn_heavystubber_p2_m1_control_stat: 'Collateral',
			ogryn_heavystubber_p2_m1_power_stat: 'Stopping Power',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	ogryn_heavystubber_p2_m2: {
		family: 'Heavy Stubber',
		manufacturer: 'Gorgonum',
		mark: 'Mk IIIa',
		stats: {
			ogryn_heavystubber_p2_m2_dps_stat: 'Damage',
			ogryn_heavystubber_p2_m2_stability_stat: 'Stability',
			ogryn_heavystubber_p2_m2_range_stat: 'Range',
			ogryn_heavystubber_p2_m2_control_stat: 'Collateral',
			ogryn_heavystubber_p2_m2_crit_stat: 'Critical Bonus',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	ogryn_heavystubber_p2_m3: {
		family: 'Heavy Stubber',
		manufacturer: 'Achlys',
		mark: 'Mk II',
		stats: {
			ogryn_heavystubber_p2_m3_dps_stat: 'Damage',
			ogryn_heavystubber_p2_m3_stability_stat: 'Stability',
			ogryn_heavystubber_p2_m3_range_stat: 'Range',
			ogryn_heavystubber_p2_m3_control_stat: 'Collateral',
			ogryn_heavystubber_p2_m3_crit_stat: 'Critical Bonus',
		},
		recommended: [{ 'Collateral': 60 }]
	},

	combatsword_p2_m1: {
		family: 'Heavy Sword',
		manufacturer: 'Turtolsky',
		mark: 'Mk VI',
		stats: {
			combatsword_p2_m1_dps_stat: 'Damage',
			combatsword_p2_m1_cleave_damage_stat: 'Cleave Damage',
			combatsword_p2_m1_first_target_stat: 'First Target',
			combatsword_p2_m1_cleave_targets_stat: 'Cleave Targets',
			combatsword_p2_m1_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},
	combatsword_p2_m2: {
		family: 'Heavy Sword',
		manufacturer: 'Turtolsky',
		mark: 'Mk VII',
		stats: {
			combatsword_p2_m2_dps_stat: 'Damage',
			combatsword_p2_m2_cleave_damage_stat: 'Cleave Damage',
			combatsword_p2_m2_first_target_stat: 'First Target',
			combatsword_p2_m2_cleave_targets_stat: 'Cleave Targets',
			combatsword_p2_m2_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},
	combatsword_p2_m3: {
		family: 'Heavy Sword',
		manufacturer: 'Turtolsky',
		mark: 'Mk IX',
		stats: {
			combatsword_p2_m3_dps_stat: 'Damage',
			combatsword_p2_m3_cleave_damage_stat: 'Cleave Damage',
			combatsword_p2_m3_first_target_stat: 'First Target',
			combatsword_p2_m3_cleave_targets_stat: 'Cleave Targets',
			combatsword_p2_m3_defence_stat: 'Defences',
		},
    recommended: [{ 'Defences': 60 }]
	},

	lasgun_p2_m1: {
		family: 'Helbore Lasgun',
		manufacturer: 'Lucius',
		mark: 'Mk IIIa',
		stats: {
			lasgun_p2_m1_dps_stat: 'Damage',
			lasgun_p2_m1_stability_stat: 'Stability',
			lasgun_p2_m1_ammo_stat: 'Ammo',
			lasgun_p2_m1_charge_speed_stat: 'Charge Rate',
			lasgun_p2_m1_power_stat: 'Stopping Power',
		},
		recommended: [{ 'Stability': 60 }]
	},
	lasgun_p2_m2: {
		family: 'Helbore Lasgun',
		manufacturer: 'Lucius',
		mark: 'Mk V',
		stats: {
			lasgun_p2_m2_dps_stat: 'Damage',
			lasgun_p2_m2_stability_stat: 'Stability',
			lasgun_p2_m2_ammo_stat: 'Ammo',
			lasgun_p2_m2_charge_speed_stat: 'Charge Rate',
			lasgun_p2_m2_power_stat: 'Stopping Power',
		},
		recommended: [{ 'Stability': 60 }]
	},
	lasgun_p2_m3: {
		family: 'Helbore Lasgun',
		manufacturer: 'Lucius',
		mark: 'Mk IV',
		stats: {
			lasgun_p2_m3_dps_stat: 'Damage',
			lasgun_p2_m3_stability_stat: 'Stability',
			lasgun_p2_m3_ammo_stat: 'Ammo',
			lasgun_p2_m3_charge_speed_stat: 'Charge Rate',
			lasgun_p2_m3_power_stat: 'Stopping Power',
		},
		recommended: [{ 'Stability': 60 }]
	},

	autogun_p1_m1: {
		family: 'Infantry Autogun',
		manufacturer: 'Agripinaa',
		mark: 'Mk I',
		stats: {
			autogun_p1_m1_stability_stat: 'Stability',
			autogun_p1_m1_ammo_stat: 'Ammo',
			autogun_p1_m1_dps_stat: 'Damage',
			autogun_p1_m1_power_stat: 'Stopping Power',
			autogun_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	autogun_p1_m2: {
		family: 'Infantry Autogun',
		manufacturer: 'Vraks',
		mark: 'Mk V',
		stats: {
			autogun_p1_m1_stability_stat: 'Stability',
			autogun_p1_m1_ammo_stat: 'Ammo',
			autogun_p1_m1_dps_stat: 'Damage',
			autogun_p1_m1_power_stat: 'Stopping Power',
			autogun_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Ammo': 60 }, { 'Mobility': 60 }]
	},
	autogun_p1_m3: {
		family: 'Infantry Autogun',
		manufacturer: 'Columnus',
		mark: 'Mk VIII',
		stats: {
			autogun_p1_m1_stability_stat: 'Stability',
			autogun_p1_m1_ammo_stat: 'Ammo',
			autogun_p1_m1_dps_stat: 'Damage',
			autogun_p1_m1_power_stat: 'Stopping Power',
			autogun_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Ammo': 60 }, { 'Mobility': 60 }]
	},

	lasgun_p1_m1: {
		family: 'Infantry Lasgun',
		manufacturer: 'Kantrael',
		mark: 'Mk VII',
		stats: {
			lasgun_p1_m1_dps_stat: 'Damage',
			lasgun_p1_m1_ammo_stat: 'Ammo',
			lasgun_p1_m1_stability_stat: 'Stability',
			lasgun_p1_m1_mobility_stat: 'Mobility',
			lasgun_p1_m1_power_stat: 'Stopping Power',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	lasgun_p1_m2: {
		family: 'Infantry Lasgun',
		manufacturer: 'Kantrael',
		mark: 'Mk IIb',
		stats: {
			lasgun_p1_m2_dps_stat: 'Damage',
			lasgun_p1_m2_ammo_stat: 'Ammo',
			lasgun_p1_m2_stability_stat: 'Stability',
			lasgun_p1_m2_mobility_stat: 'Mobility',
			lasgun_p1_m2_power_stat: 'Stopping Power',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	lasgun_p1_m3: {
		family: 'Infantry Lasgun',
		manufacturer: 'Kantrael',
		mark: 'Mk IX',
		stats: {
			lasgun_p1_m3_dps_stat: 'Damage',
			lasgun_p1_m3_ammo_stat: 'Ammo',
			lasgun_p1_m3_stability_stat: 'Stability',
			lasgun_p1_m3_mobility_stat: 'Mobility',
			lasgun_p1_m3_power_stat: 'Stopping Power',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	ogryn_thumper_p1_m1: {
		family: 'Kickback',
		manufacturer: 'Lorenz',
		mark: 'Mk V',
		stats: {
			ogryn_thumper_dps_stat: 'Damage',
			ogryn_thumper_reload_speed_stat: 'Reload Speed',
			ogryn_thumper_mobility_stat: 'Mobility',
			ogryn_thumper_default_range_stat: 'Range',
			ogryn_thumper_power_stat: 'Stopping Power',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	ogryn_thumper_p1_m2: {
		family: 'Rumbler',
		manufacturer: 'Lorenz',
		mark: 'Mk VI',
		stats: {
			ogryn_thumper_p1_m2_ammo_stat: 'Ammo',
			ogryn_thumper_p1_m2_explosion_damage_stat: 'Blast Damage',
			ogryn_thumper_p1_m2_explosion_size_stat: 'Blast Radius',
			ogryn_thumper_p1_m2_mobility_stat: 'Mobility',
			ogryn_thumper_p1_m2_explosion_antiarmor_stat: 'Penetration (Blast)',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	ogryn_thumper_p1_m3: {
		family: 'Thugshot',
		manufacturer: 'Lorenz',
		mark: 'Mk VII',
		stats: {
			ogryn_thumper_dps_stat: 'Damage',
			ogryn_thumper_reload_speed_stat: 'Reload Speed',
			ogryn_thumper_mobility_stat: 'Mobility',
			ogryn_thumper_default_range_stat: 'Range',
			ogryn_thumper_power_stat: 'Stopping Power',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	ogryn_club_p1_m1: {
		family: 'Latrine Shovel',
		manufacturer: 'Brute-Brainer',
		mark: 'Mk III',
		stats: {
			ogryn_club_p1_m1_dps_stat: 'Damage',
			ogryn_club_p1_m1_armor_pierce_stat: 'Penetration',
			ogryn_club_p1_m1_control_stat: 'Crowd Control',
			ogryn_club_p1_m1_first_target_stat: 'First Target',
			ogryn_club_p1_m1_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},
	ogryn_club_p1_m2: {
		family: 'Latrine Shovel',
		manufacturer: 'Brute-Brainer',
		mark: 'Mk XIX',
		stats: {
			ogryn_club_p1_m2_dps_stat: 'Damage',
			ogryn_club_p1_m2_armor_pierce_stat: 'Penetration',
			ogryn_club_p1_m2_control_stat: 'Crowd Control',
			ogryn_club_p1_m2_first_target_stat: 'First Target',
			ogryn_club_p1_m2_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},
	ogryn_club_p1_m3: {
		family: 'Latrine Shovel',
		manufacturer: 'Brute-Brainer',
		mark: 'Mk V',
		stats: {
			ogryn_club_p1_m3_dps_stat: 'Damage',
			ogryn_club_p1_m3_armor_pierce_stat: 'Penetration',
			ogryn_club_p1_m3_control_stat: 'Crowd Control',
			ogryn_club_p1_m3_first_target_stat: 'First Target',
			ogryn_club_p1_m3_defence_stat: 'Defences',
		},
    recommended: [{ 'Defences': 60 }]
	},

	maul_2h_p1_m1: {
		family: 'Mace of the Righteous',
		manufacturer: 'Sanctified',
		mark: 'Mk II',
		stats: {
			maul_2h_p1_m1_dps_stat: 'Damage',
			maul_2h_p1_m1_control_stat: 'Crowd Control',
			maul_2h_p1_m1_armor_pierce_stat: 'Penetration',
			maul_2h_p1_m1_capacity_stat: 'Capacity',
			maul_2h_p1_m1_defence_stat: 'Defences',
		},
    recommended: [{ 'Defences': 60 }, { 'Capacity': 60 }]
	},

	powersword_p3_m1: {
		family: 'Mechanicus Power Sword',
		manufacturer: 'Branx',
		mark: 'Mk VI',
		stats: {
			powersword_p3_m1_dps_stat: 'Damage',
			powersword_p3_m1_first_target_stat: 'First Target',
			powersword_p3_m1_power_output_stat: 'Power Output',
			powersword_p3_m1_finesse_stat: 'Finesse',
			powersword_p3_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Power Output': 60 }, { 'Mobility': 60 }]
	},

	meltagun_p1_m1: {
		family: 'Meltagun',
		manufacturer: 'Kantrael',
		mark: 'Mk Ib',
		stats: {
			meltagun_p1_m1_dps_stat: 'Damage',
			meltagun_p1_m1_stability_stat: 'Stability',
			meltagun_p1_m1_mobility_stat: 'Mobility',
			meltagun_p1_m1_reload_speed_stat: 'Reload Speed',
			meltagun_p1_m1_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }, { 'Mobility': 60 }]
	},

	// This doesn't seem to be a thing.
	// missile_launcher: {
	// 	family: 'Missile Launcher',
	// 	stats: {
	// 		ogryn_thumper_p1_m2_ammo_stat: 'Ammo',
	// 		ogryn_thumper_p1_m2_explosion_damage_stat: 'Blast Damage',
	// 		ogryn_thumper_p1_m2_explosion_size_stat: 'Blast Radius',
	// 		ogryn_thumper_p1_m2_mobility_stat: 'Mobility',
	// 		ogryn_thumper_p1_m2_explosion_antiarmor_stat: 'Penetration (Blast)',
	// 	},
	// 	recommended: []
	// },

	needlepistol_p1_m1: {
		family: 'Needle Pistol',
		manufacturer: 'Branx',
		mark: 'Mk VI',
		stats: {
			needlepistol_p1_dps_stat: 'Damage',
			needlepistol_p1_mobility_stat: 'Mobility',
			needlepistol_p1_stability_stat: 'Stability',
			needlepistol_p1_power_stat: 'Stopping Power',
			needlepistol_p1_ammo_stat: 'Ammo',
		},
		recommended: [{ 'Damage': 60 }]
	},
	needlepistol_p1_m2: {
		family: 'Needle Pistol',
		manufacturer: 'Branx',
		mark: 'Mk II',
		stats: {
			needlepistol_p1_dps_stat: 'Damage',
			needlepistol_p1_mobility_stat: 'Mobility',
			needlepistol_p1_stability_stat: 'Stability',
			needlepistol_p1_power_stat: 'Stopping Power',
			needlepistol_p1_ammo_stat: 'Ammo',
		},
		recommended: [{ 'Damage': 60 }]
	},
	// This definitely isn't a thing.
	// needlepistol_p1_m3: {
	// 	family: 'Needle Pistol',
	// 	stats: {
	// 		laspistol_dps_stat: 'Damage',
	// 		laspistol_mobility_stat: 'Mobility',
	// 		laspistol_stability_stat: 'Stability',
	// 		laspistol_power_stat: 'Stopping Power',
	// 		laspistol_ammo_stat: 'Ammo',
	// 	},
	// 	recommended: [{ 'Damage': 60 }]
	// },

	combatsword_p4_m1: {
		family: 'Novitiate Blade',
		manufacturer: 'Crucis',
		mark: 'Mk I',
		stats: {
			combatsword_p4_m1_dps_stat: 'Damage',
			combatsword_p4_m1_cleave_damage_and_targets_stat: 'Cleave Efficiency',
			combatsword_p4_m1_finesse_stat: 'Finesse',
			combatsword_p4_m1_first_target_stat: 'First Target',
			combatsword_p4_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Cleave Efficiency': 60 }, { 'Mobility': 60 }]
	},
	// Not currently a thing.
	// combatsword_p4_m2: {
	// 	family: 'Novitiate Blade',
	// 	stats: {
	// 		combatsword_p1_m1_dps_stat: 'Damage',
	// 		combatsword_p1_m1_cleave_damage_stat: 'Cleave Damage',
	// 		combatsword_p1_m1_finesse_stat: 'Finesse',
	// 		combatsword_p1_m1_cleave_targets_stat: 'Cleave Targets',
	// 		combatsword_p1_m1_mobility_stat: 'Mobility',
	// 	},
	// 	recommended: [{ 'Cleave Efficiency': 60 }, { 'Mobility': 60 }]
	// },

	combatsword_shield_p1_m1: {
		family: 'Novitiate Blade and Shield',
		manufacturer: 'Hallowed',
		mark: 'Mk Ia',
		stats: {
			combatsword_shield_p1_m1_dps_stat: 'Damage',
			combatsword_shield_p1_m1_armor_pierce_stat: 'Penetration',
			combatsword_shield_p1_m1_control_stat: 'Crowd Control',
			combatsword_shield_p1_m1_defence_stat: 'Defences',
			combatsword_shield_p1_m1_first_target_stat: 'First Target',
		},
		recommended: [{ 'Defences': 60 }]
	},
	combatsword_shield_p1_m2: {
		family: 'Novitiate Blade and Shield',
		manufacturer: 'Hallowed',
		mark: 'Mk IIb',
		stats: {
			combatsword_shield_p1_m2_dps_stat: 'Damage',
			combatsword_shield_p1_m2_cleave_damage_and_targets_stat: 'Cleave Efficiency',
			combatsword_shield_p1_m2_control_stat: 'Crowd Control',
			combatsword_shield_p1_m2_defence_stat: 'Defences',
			combatsword_shield_p1_m2_first_target_stat: 'First Target',
		},
		recommended: [{ 'Cleave Efficiency': 60 }, { 'Defences': 60 }]
	},

	ogryn_hammer_2h_p1_m1: {
		family: 'Ogryn Hammer 2h',
		manufacturer: 'Krourk',
		mark: 'Mk IIa',
		stats: {
			ogryn_hammer_2h_p1_m1_dps_stat: 'Damage',
			ogryn_hammer_2h_p1_m1_armor_pierce_stat: 'Penetration',
			ogryn_hammer_2h_p1_m1_defence_stat: 'Defences',
			ogryn_hammer_2h_p1_m1_first_target_stat: 'First Target',
			ogryn_hammer_2h_p1_m1_control_stat: 'Crowd Control',
		},
		recommended: [{ 'Defences': 60 }]
	},

	transonic_sword_transonic_knife_p1_m1: {
		family: 'Paired Transonic Blades',
		manufacturer: 'Branx',
		mark: 'Mk XI',
		stats: {
			transonic_sword_transonic_knife_p1_m1_dps_stat: 'Damage',
			transonic_sword_transonic_knife_p1_m1_cleave_damage_and_targets_stat: 'Cleave Efficiency',
			transonic_sword_transonic_knife_p1_m1_crit_stat: 'Critical Bonus',
			transonic_sword_transonic_knife_p1_m1_finesse_stat: 'Finesse',
			transonic_sword_transonic_knife_p1_m1_armor_pierce_stat: 'Penetration',
		},
		recommended: [{ 'Cleave Efficiency': 60 }]
	},

	chainsword_2h_p2_m1: {
		family: 'Penitent Eviscerator',
		manufacturer: 'Gloriana',
		mark: 'Mk III',
		stats: {
			chainsword_2h_dps_stat: 'Damage',
			chainsword_2h_armor_pierce_stat: 'Penetration',
			chainsword_2h_cleave_targets_stat: 'Cleave Targets',
			chainsword_2h_sawing_stat: 'Shredder',
			chainsword_2h_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	phosphor_pistol_p1_m1: {
		family: 'Phosphor Blast Pistol',
		manufacturer: 'Branx',
		mark: 'Mk XI',
		stats: {
			phosphor_pistol_p1_m1_dps_stat: 'Damage',
			phosphor_pistol_p1_m1_ammo_stat: 'Ammo',
			phosphor_pistol_p1_m1_mobility_stat: 'Mobility',
			phosphor_pistol_p1_m1_armor_piercing_stat: 'Penetration',
			phosphor_pistol_p1_m1_crit_stat: 'Critical Bonus',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	ogryn_pickaxe_2h_p1_m1: {
		family: 'Pickaxe',
		manufacturer: 'Branx',
		mark: 'Mk Ia',
		stats: {
			ogryn_pickaxe_p1_m1_dps_stat: 'Damage',
			ogryn_pickaxe_p1_m1_armor_pierce_stat: 'Penetration',
			ogryn_pickaxe_p1_m1_defence_stat: 'Defences',
			ogryn_pickaxe_p1_m1_first_target_stat: 'First Target',
			ogryn_pickaxe_p1_m1_cleave_damage_stat: 'Cleave Damage',
		},
		recommended: [{ 'Defences': 60 }]
	},
	ogryn_pickaxe_2h_p1_m2: {
		family: 'Pickaxe',
		manufacturer: 'Borovian',
		mark: 'Mk III',
		stats: {
			ogryn_pickaxe_p1_m2_dps_stat: 'Damage',
			ogryn_pickaxe_p1_m2_armor_pierce_stat: 'Penetration',
			ogryn_pickaxe_p1_m2_defence_stat: 'Defences',
			ogryn_pickaxe_p1_m2_first_target_stat: 'First Target',
			ogryn_pickaxe_p1_m2_cleave_targets_stat: 'Cleave Targets',
		},
		recommended: [{ 'Defences': 60 }]
	},
	ogryn_pickaxe_2h_p1_m3: {
		family: 'Pickaxe',
		manufacturer: 'Karsolas',
		mark: 'Mk II',
		stats: {
			ogryn_pickaxe_p1_m3_dps_stat: 'Damage',
			ogryn_pickaxe_p1_m3_armor_pierce_stat: 'Penetration',
			ogryn_pickaxe_p1_m3_control_stat: 'Crowd Control',
			ogryn_pickaxe_p1_m3_defence_stat: 'Defences',
			ogryn_pickaxe_p1_m3_cleave_damage_stat: 'Cleave Damage',
		},
		recommended: [{ 'Defences': 60 }]
	},

	plasmagun_p1_m1: {
		family: 'Plasma Gun',
		manufacturer: 'M35 Magnacore',
		mark: 'Mk II',
		stats: {
			plasmagun_p1_m1_dps_stat: 'Damage',
			plasmagun_p1_m1_power_stat: 'Stopping Power',
			plasmagun_charge_cost_stat: 'Thermal Resistance',
			plasmagun_charge_speed_stat: 'Charge Rate',
			plasmagun_p1_m1_ammo_stat: 'Ammo',
		},
		recommended: [{ 'Thermal Resistance': 68, 'Charge Rate': 72 }]
	},
	plasmagun_p1_m2: {
		family: 'Plasma Gun',
		manufacturer: 'M35 Magnacore',
		mark: 'Mk III',
		stats: {
			plasmagun_p1_m2_dps_stat: 'Damage',
			plasmagun_p1_m2_power_stat: 'Stopping Power',
			plasmagun_charge_cost_stat: 'Thermal Resistance',
			plasmagun_charge_speed_stat: 'Charge Rate',
			plasmagun_p1_m2_ammo_stat: 'Ammo',
		},
		recommended: [{ 'Thermal Resistance': 60 }]
	},

	powersword_p2_m1: {
		family: 'Power Falchion',
		manufacturer: 'Aridin',
		mark: 'Mk I',
		stats: {
			powersword_p2_m1_dps_stat: 'Damage',
			powersword_p2_m1_power_output_stat: 'Power Output',
			powersword_p2_m1_heat_stat: 'Heat Management',
			powersword_p2_m1_finesse_stat: 'Finesse',
			powersword_p2_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	powersword_p2_m2: {
		family: 'Power Falchion',
		manufacturer: 'Lawbringer',
		mark: 'Mk IIb',
		stats: {
			powersword_p2_m2_dps_stat: 'Damage',
			powersword_p2_m2_power_output_stat: 'Power Output',
			powersword_p2_m2_heat_stat: 'Heat Management',
			powersword_p2_m2_finesse_stat: 'Finesse',
			powersword_p2_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	powersword_2h_p1_m1: {
		family: 'Relic Blade',
		manufacturer: 'Munitorum',
		mark: 'Mk X',
		stats: {
			powersword_2h_p1_m1_dps_stat: 'Damage',
			powersword_2h_p1_m1_power_output_stat: 'Power Output',
			powersword_2h_p1_m1_heat_stat: 'Heat Management',
			powersword_2h_p1_m1_finesse_stat: 'Finesse',
			powersword_2h_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Heat Management': 60 }, { 'Mobility': 60 }]
	},
	powersword_2h_p1_m2: {
		family: 'Relic Blade',
		manufacturer: 'Munitorum',
		mark: 'Mk II',
		stats: {
			powersword_2h_p1_m2_dps_stat: 'Damage',
			powersword_2h_p1_m2_power_output_stat: 'Power Output',
			powersword_2h_p1_m2_heat_stat: 'Heat Management',
			powersword_2h_p1_m2_finesse_stat: 'Finesse',
			powersword_2h_p1_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Heat Management': 60 }, { 'Mobility': 60 }]
	},

	ogryn_powermaul_p1_m1: {
		family: 'Power Maul',
		manufacturer: 'Achlys',
		mark: 'Mk I',
		stats: {
			ogryn_powermaul_dps_stat: 'Damage',
			ogryn_powermaul_armor_pierce_stat: 'Penetration',
			ogryn_powermaul_control_stat: 'Crowd Control',
			ogryn_powermaul_power_output_stat: 'Power Output',
			ogryn_powermaul_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},
	// Not a thing.
	// ogryn_powermaul_p1_m2: {
	// 	family: 'Power Maul',
	// 	stats: {
	// 		ogryn_powermaul_dps_stat: 'Damage',
	// 		ogryn_powermaul_armor_pierce_stat: 'Penetration',
	// 		ogryn_powermaul_control_stat: 'Crowd Control',
	// 		ogryn_powermaul_cleave_damage_stat: 'Cleave Damage',
	// 		ogryn_powermaul_defence_stat: 'Defences',
	// 	},
	// 	recommended: [{ 'Defences': 60 }]
	// },
	ogryn_powermaul_p1_m3: {
		family: 'Power Maul',
		stats: {
			ogryn_powermaul_dps_stat: 'Damage',
			ogryn_powermaul_armor_pierce_stat: 'Penetration',
			ogryn_powermaul_control_stat: 'Crowd Control',
			ogryn_powermaul_power_output_stat: 'Power Output',
			ogryn_powermaul_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},

	powersword_p1_m1: {
		family: 'Power Sword',
		manufacturer: 'Scandar',
		mark: 'Mk III',
		stats: {
			powersword_p1_m1_dps_stat: 'Damage',
			powersword_p1_m1_cleave_damage_stat: 'Cleave Damage',
			powersword_p1_m1_cleave_targets_stat: 'Cleave Targets',
			powersword_p1_m1_finesse_stat: 'Finesse',
			powersword_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Cleave Targets': 60 }]
	},
	powersword_p1_m2: {
		family: 'Power Sword',
		manufacturer: 'Achlys',
		mark: 'Mk VI',
		stats: {
			powersword_p1_m2_dps_stat: 'Damage',
			powersword_p1_m2_cleave_damage_stat: 'Cleave Damage',
			powersword_p1_m2_finesse_stat: 'Finesse',
			powersword_p1_m2_cleave_targets_stat: 'Cleave Targets',
			powersword_p1_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Cleave Targets': 60 }]
	},

	flamer_p1_m1: {
		family: 'Purgation Flamer',
		manufacturer: 'Artemia',
		mark: 'Mk III',
		stats: {
			flamer_p1_m1_ammo_stat: 'Ammo',
			flamer_p1_m1_mobility_stat: 'Mobility',
			flamer_p1_m1_burninating_stat: 'Burn',
			flamer_p1_m1_damage_stat: 'Damage',
			flamer_p1_m1_size_of_flame_stat: 'Cloud Radius',
		},
		recommended: [{ 'Damage': 60 }, { 'Mobility': 60 }]
	},

	forcestaff_p2_m1: {
		family: 'Inferno Force Staff',
		manufacturer: 'Rifthaven',
		mark: 'Mk II',
		stats: {
			forcestaff_p2_m1_damage_stat: 'Damage',
			forcestaff_p2_m1_burninating_stat: 'Burn',
			forcestaff_p1_m1_vent_speed_stat: 'Quell Speed',
			forcestaff_p2_m1_size_of_flame_stat: 'Cloud Radius',
			forcestaff_p2_m1_warp_charge_cost_stat: 'Warp Resistance',
		},
		recommended: []
	},

	stubrevolver_p1_m1: {
		family: 'Quickdraw Stub Revolver',
		manufacturer: 'Zarona',
		mark: 'Mk IIa',
		stats: {
			stubrevolver_dps_stat: 'Damage',
			stubrevolver_reload_speed_stat: 'Reload Speed',
			stubrevolver_mobility_stat: 'Mobility',
			stubrevolver_armor_piercing_stat: 'Penetration',
			stubrevolver_crit_stat: 'Critical Bonus',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	stubrevolver_p1_m2: {
		family: 'Quickdraw Stub Revolver',
		manufacturer: 'Agripinaa',
		mark: 'Mk XIV',
		stats: {
			stubrevolver_dps_stat: 'Damage',
			stubrevolver_reload_speed_stat: 'Reload Speed',
			stubrevolver_mobility_stat: 'Mobility',
			stubrevolver_armor_piercing_stat: 'Penetration',
			stubrevolver_crit_stat: 'Critical Bonus',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	lasgun_p3_m1: {
		family: 'Recon Lasgun',
		manufacturer: 'Accatran',
		mark: 'Mk VIc',
		stats: {
			lasgun_p3_m1_dps_stat: 'Damage',
			lasgun_p3_m1_ammo_stat: 'Ammo',
			lasgun_p3_m1_stability_stat: 'Stability',
			lasgun_p3_m1_mobility_stat: 'Mobility',
			lasgun_p3_m1_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	lasgun_p3_m2: {
		family: 'Recon Lasgun',
		manufacturer: 'Accatran',
		mark: 'Mk XII',
		stats: {
			lasgun_p3_m2_dps_stat: 'Damage',
			lasgun_p3_m2_ammo_stat: 'Ammo',
			lasgun_p3_m2_stability_stat: 'Stability',
			lasgun_p3_m2_mobility_stat: 'Mobility',
			lasgun_p3_m2_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	lasgun_p3_m3: {
		family: 'Recon Lasgun',
		manufacturer: 'Accatran',
		mark: 'Mk XIV',
		stats: {
			lasgun_p3_m3_dps_stat: 'Damage',
			lasgun_p3_m3_ammo_stat: 'Ammo',
			lasgun_p3_m3_stability_stat: 'Stability',
			lasgun_p3_m3_mobility_stat: 'Mobility',
			lasgun_p3_m3_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},

	ogryn_rippergun_p1_m1: {
		family: 'Ripper Gun',
		manufacturer: 'Foe-Rend',
		mark: 'Mk II',
		stats: {
			rippergun_p1_m1_dps_stat: 'Damage',
			rippergun_p1_m1_stability_stat: 'Stability',
			shotgun_default_range_stat: 'Range',
			shotgun_p1_m1_ammo_stat: 'Ammo',
			shotgun_p1_m1_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	ogryn_rippergun_p1_m2: {
		family: 'Ripper Gun',
		manufacturer: 'Foe-Rend',
		mark: 'Mk V',
		stats: {
			rippergun_p1_m1_dps_stat: 'Damage',
			rippergun_p1_m1_stability_stat: 'Stability',
			shotgun_default_range_stat: 'Range',
			shotgun_p1_m1_ammo_stat: 'Ammo',
			shotgun_p1_m1_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	ogryn_rippergun_p1_m3: {
		family: 'Ripper Gun',
		manufacturer: 'Foe-Rend',
		mark: 'Mk VI',
		stats: {
			rippergun_p1_m1_dps_stat: 'Damage',
			rippergun_p1_m1_stability_stat: 'Stability',
			shotgun_default_range_stat: 'Range',
			shotgun_p1_m1_ammo_stat: 'Ammo',
			shotgun_p1_m1_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},



	combataxe_p3_m1: {
		family: 'Sapper Shovel',
		manufacturer: 'Munitorum',
		mark: 'Mk I',
		stats: {
			combataxe_p3_m1_dps_stat: 'Damage',
			combataxe_p3_m1_defence_stat: 'Defences',
			combataxe_p3_m1_armor_pierce_stat: 'Penetration',
			combataxe_p3_m1_first_target_stat: 'First Target',
			combataxe_p3_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	combataxe_p3_m2: {
		family: 'Sapper Shovel',
		manufacturer: 'Munitorum',
		mark: 'Mk III',
		stats: {
			combataxe_p3_m2_dps_stat: 'Damage',
			combataxe_p3_m2_defence_stat: 'Defences',
			combataxe_p3_m2_armor_pierce_stat: 'Penetration',
			combataxe_p3_m2_first_target_stat: 'First Target',
			combataxe_p3_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	combataxe_p3_m3: {
		family: 'Sapper Shovel',
		manufacturer: 'Munitorum',
		mark: 'Mk VII',
		stats: {
			combataxe_p3_m3_dps_stat: 'Damage',
			combataxe_p3_m3_defence_stat: 'Defences',
			combataxe_p3_m3_armor_pierce_stat: 'Penetration',
			combataxe_p3_m3_first_target_stat: 'First Target',
			combataxe_p3_m3_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	dual_shivs_p1_m1: {
		family: 'Shivs',
		manufacturer: 'Improvised',
		mark: 'Mk I',
		stats: {
			dual_shivs_p1_m1_dps_stat: 'Damage',
			dual_shivs_p1_m1_armor_pierce_stat: 'Penetration',
			dual_shivs_p1_m1_finesse_stat: 'Finesse',
			dual_shivs_p1_m1_first_target_stat: 'First Target',
			dual_shivs_p1_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	dual_shivs_p1_m2: {
		family: 'Shivs',
		manufacturer: 'Improvised',
		mark: 'Mk III',
		stats: {
			dual_shivs_p1_m1_dps_stat: 'Damage',
			dual_shivs_p1_m1_armor_pierce_stat: 'Penetration',
			dual_shivs_p1_m1_finesse_stat: 'Finesse',
			dual_shivs_p1_m1_first_target_stat: 'First Target',
			dual_shivs_p1_m1_mobility_stat: 'Mobility',
		},
    recommended: [{ 'Mobility': 60 }]
	},

	powermaul_p1_m1: {
		family: 'Shock Maul',
		manufacturer: 'Agni',
		mark: 'Mk Ia',
		stats: {
			powermaul_dps_stat: 'Damage',
			powermaul_armor_pierce_stat: 'Penetration',
			powermaul_control_stat: 'Crowd Control',
			powermaul_finesse_stat: 'Finesse',
			powermaul_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	powermaul_p1_m2: {
		family: 'Shock Maul',
		manufacturer: 'Indignatus',
		mark: 'Mk III',
		stats: {
			powermaul_dps_stat: 'Damage',
			powermaul_armor_pierce_stat: 'Penetration',
			powermaul_control_stat: 'Crowd Control',
			powermaul_finesse_stat: 'Finesse',
			powermaul_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	powermaul_shield_p1_m1: {
		family: 'Shock Maul and Suppression Shield',
		manufacturer: 'Branx',
		mark: 'Mk VI',
		stats: {
			powermaul_shield_p1_m1_dps_stat: 'Damage',
			powermaul_shield_p1_m1_armor_pierce_stat: 'Penetration',
			powermaul_shield_p1_m1_control_stat: 'Crowd Control',
			powermaul_shield_p1_m1_defence_stat: 'Defences',
			powermaul_shield_p1_m1_power_output_stat: 'Power Output',
		},
		recommended: [{ 'Power Output': 60 }, { 'Defences': 60 }]
	},
	powermaul_shield_p1_m2: {
		family: 'Shock Maul and Suppression Shield',
		manufacturer: 'Branx',
		mark: 'Mk XI',
		stats: {
			powermaul_shield_p1_m1_dps_stat: 'Damage',
			powermaul_shield_p1_m1_armor_pierce_stat: 'Penetration',
			powermaul_shield_p1_m1_control_stat: 'Crowd Control',
			powermaul_shield_p1_m1_defence_stat: 'Defences',
			powermaul_shield_p1_m1_power_output_stat: 'Power Output',
		},
		recommended: [{ 'Power Output': 60 }, { 'Defences': 60 }]
	},

	// Not sure what this is. shotgun_p4 is exterminator.
	// shotgun_p3_m1: {
	// 	family: 'Shotgun',
	// 	stats: {
	// 		shotgun_p4_m2_dps_stat: 'Damage',
	// 		shotgun_p4_m2_power_stat: 'Stopping Power',
	// 		shotgun_p4_m2_stability_stat: 'Stability',
	// 		shotgun_p4_m2_ammo_stat: 'Ammo',
	// 		shotgun_p4_m2_mobility_stat: 'Mobility',
	// 	},
	// 	recommended: [{ 'Mobility': 60 }]
	// },

	autopistol_p1_m1: {
		family: 'Shredder Autopistol',
		manufacturer: 'Ius',
		mark: 'Mk III',
		stats: {
			autopistol_p1_m1_dps_stat: 'Damage',
			autopistol_p1_m1_mobility_stat: 'Mobility',
			autopistol_p1_m1_power_stat: 'Stopping Power',
			autopistol_p1_m1_control_stat: 'Collateral',
			autopistol_p1_m1_ammo_stat: 'Ammo',
		},
		recommended: [{ 'Collateral': 60 }, { 'Mobility': 60 }]
	},

	bolter_p1_m1: {
		family: 'Spearhead Boltgun',
		manufacturer: 'Locke',
		mark: 'Mk IIb',
		stats: {
			bolter_p1_m1_dps_stat: 'Damage',
			bolter_p1_m1_stability_stat: 'Stability',
			bolter_p1_m1_mobility_stat: 'Mobility',
			bolter_p1_m1_reload_speed_stat: 'Reload Speed',
			bolter_p1_m1_control_stat: 'Collateral',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	bolter_p1_m2: {
		family: 'Spearhead Boltgun',
		manufacturer: 'Locke',
		mark: 'Mk III',
		stats: {
			bolter_p1_m2_dps_stat: 'Damage',
			bolter_p1_m2_stability_stat: 'Stability',
			bolter_p1_m2_mobility_stat: 'Mobility',
			bolter_p1_m2_reload_speed_stat: 'Reload Speed',
			bolter_p1_m2_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},

	shotpistol_shield_p1_m1: {
		family: 'Subductor Shotpistol and Riot Shield',
		manufacturer: 'Judgement',
		mark: 'Mk IV',
		stats: {
			shotpistol_shield_p1_m1_dps_stat: 'Damage',
			shotpistol_shield_p1_m1_reload_speed_stat: 'Reload Speed',
			shotpistol_shield_p1_m1_mobility_stat: 'Mobility',
			shotpistol_shield_p1_m1_armor_piercing_stat: 'Penetration',
			shotpistol_shield_p1_m1_crit_stat: 'Critical Bonus',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	forcestaff_p3_m1: {
		family: 'Electrokinetic Force Staff',
		manufacturer: 'Nomanus',
		mark: 'Mk VI',
		stats: {
			forcestaff_p3_m1_dps_stat: 'Damage',
			forcestaff_p3_m1_vent_speed_stat: 'Quell Speed',
			forcestaff_p3_m1_charge_speed_stat: 'Charge Rate',
			forcestaff_p3_m1_warp_charge_cost_stat: 'Warp Resistance',
			forcestaff_p3_m1_crit_stat: 'Critical Bonus',
		},
		recommended: []
	},

	combataxe_p2_m1: {
		family: 'Tactical Axe',
		manufacturer: 'Atrox',
		mark: 'Mk II',
		stats: {
			combataxe_p2_m1_dps_stat: 'Damage',
			combataxe_p2_m1_armor_pierce_stat: 'Penetration',
			combataxe_p2_m1_finesse_stat: 'Finesse',
			combataxe_p2_m1_crit_stat: 'Critical Bonus',
			combataxe_p2_m1_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	combataxe_p2_m2: {
		family: 'Tactical Axe',
		manufacturer: 'Atrox',
		mark: 'Mk IV',
		stats: {
			combataxe_p2_m2_dps_stat: 'Damage',
			combataxe_p2_m2_armor_pierce_stat: 'Penetration',
			combataxe_p2_m2_finesse_stat: 'Finesse',
			combataxe_p2_m2_crit_stat: 'Critical Bonus',
			combataxe_p2_m2_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},
	combataxe_p2_m3: {
		family: 'Tactical Axe',
		manufacturer: 'Atrox',
		mark: 'Mk VII',
		stats: {
			combataxe_p2_m3_dps_stat: 'Damage',
			combataxe_p2_m3_armor_pierce_stat: 'Penetration',
			combataxe_p2_m3_finesse_stat: 'Finesse',
			combataxe_p2_p3_crit_stat: 'Critical Bonus',
			combataxe_p2_m3_mobility_stat: 'Mobility',
		},
		recommended: [{ 'Mobility': 60 }]
	},

	thunderhammer_2h_p1_m1: {
		family: 'Thunder Hammer',
		manufacturer: 'Crucis',
		mark: 'Mk II',
		stats: {
			thunderhammer_p1_m1_dps_stat: 'Damage',
			thunderhammer_p1_m1_armor_pierce_stat: 'Penetration',
			thunderhammer_p1_m1_control_stat: 'Crowd Control',
			thunderhammer_p1_m1_first_target_stat: 'First Target',
			thunderhammer_p1_m1_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},
	thunderhammer_2h_p1_m2: {
		family: 'Thunder Hammer',
		manufacturer: 'Ironhelm',
		mark: 'Mk IV',
		stats: {
			thunderhammer_p1_m2_dps_stat: 'Damage',
			thunderhammer_p1_m2_armor_pierce_stat: 'Penetration',
			thunderhammer_p1_m2_control_stat: 'Crowd Control',
			thunderhammer_p1_m2_first_target_stat: 'First Target',
			thunderhammer_p1_m2_defence_stat: 'Defences',
		},
		recommended: [{ 'Defences': 60 }]
	},

	// Not a thing?
	// transonic_knife_p1_m1: {
	// 	family: 'Transonic Knife',
	// 	stats: {
	// 		combatknife_p1_m1_dps_stat: 'Damage',
	// 		combatknife_p1_m1_armor_pierce_stat: 'Penetration',
	// 		combatknife_p1_m1_finesse_stat: 'Finesse',
	// 		combatknife_p1_m1_first_target_stat: 'First Target',
	// 		combatknife_p1_m1_mobility_stat: 'Mobility',
	// 	},
	// 	recommended: []
	// },

	// Not a thing?
	// transonic_sword_p1_m1: {
	// 	family: 'Transonic Sword',
	// 	stats: {
	// 		combatsword_p1_m1_dps_stat: 'Damage',
	// 		combatsword_p1_m1_cleave_damage_stat: 'Cleave Damage',
	// 		combatsword_p1_m1_finesse_stat: 'Finesse',
	// 		combatsword_p1_m1_cleave_targets_stat: 'Cleave Targets',
	// 		combatsword_p1_m1_mobility_stat: 'Mobility',
	// 	},
	// 	recommended: []
	// },

	forcestaff_p1_m1: {
		family: 'Voidblast Force Staff',
		manufacturer: 'Equinox',
		mark: 'Mk III',
		stats: {
			forcestaff_p1_m1_dps_stat: 'Damage',
			forcestaff_p1_m1_explosion_size_stat: 'Blast Radius',
			forcestaff_p1_m1_vent_speed_stat: 'Quell Speed',
			forcestaff_p1_m1_charge_speed_stat: 'Charge Rate',
			forcestaff_p1_m1_warp_charge_cost_stat: 'Warp Resistance',
		},
		recommended: []
	},

	ogryn_heavystubber_p1_m1: {
		family: 'Twin-Linked Heavy Stubber',
		manufacturer: 'Krourk',
		mark: 'Mk V',
		stats: {
			ogryn_heavystubber_dps_stat: 'Damage',
			ogryn_heavystubber_stability_stat: 'Stability',
			ogryn_heavystubber_range_stat: 'Range',
			ogryn_heavystubber_ammo_stat: 'Ammo',
			ogryn_heavystubber_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	ogryn_heavystubber_p1_m2: {
		family: 'Twin-Linked Heavy Stubber',
		manufacturer: 'Gorgonum',
		mark: 'Mk IV',
		stats: {
			ogryn_heavystubber_dps_stat: 'Damage',
			ogryn_heavystubber_stability_stat: 'Stability',
			ogryn_heavystubber_range_stat: 'Range',
			ogryn_heavystubber_ammo_stat: 'Ammo',
			ogryn_heavystubber_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},
	ogryn_heavystubber_p1_m3: {
		family: 'Twin-Linked Heavy Stubber',
		manufacturer: 'Achlys',
		mark: 'Mk VII',
		stats: {
			ogryn_heavystubber_dps_stat: 'Damage',
			ogryn_heavystubber_stability_stat: 'Stability',
			ogryn_heavystubber_range_stat: 'Range',
			ogryn_heavystubber_ammo_stat: 'Ammo',
			ogryn_heavystubber_control_stat: 'Collateral',
		},
		recommended: [{ 'Collateral': 60 }]
	},

	forcestaff_p4_m1: {
		family: 'Voidstrike Force Staff',
		manufacturer: 'Equinox',
		mark: 'Mk IV',
		stats: {
			forcestaff_p4_m1_dps_stat: 'Damage',
			forcestaff_p4_m1_explosion_size_stat: 'Blast Radius',
			forcestaff_p4_m1_vent_speed_stat: 'Quell Speed',
			forcestaff_p4_m1_charge_speed_stat: 'Charge Rate',
			forcestaff_p4_m1_warp_charge_cost_stat: 'Warp Resistance',
		},
		recommended: []
	},
};
