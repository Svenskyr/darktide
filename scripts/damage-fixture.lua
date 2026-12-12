-- Runs the game's own DamageCalculation.calculate (utilities/attack/
-- damage_calculation.lua) over a spread of weapons, enemies, hit zones,
-- crits, cleave targets, ranges and stat buffs, and prints the inputs and
-- results as JSON, for damage.test.ts to check the TypeScript port against.
--
--   luajit scripts/damage-fixture.lua REFERENCES/Darktide-Source-Code > src/lib/damage.fixture.json
--
-- The engine is stubbed (see lib.lua): there are no units, so there are no
-- unit extensions or blackboards. What the game reads from them (target buffs,
-- stagger state, suppression) is passed in as calculate's arguments, as
-- Attack._execute would.

local root = assert(arg[1], "usage: luajit damage-fixture.lua <Darktide-Source-Code dir>")

local lib = dofile(arg[0]:gsub("[^/\\]*$", "") .. "lib.lua")
local encode = lib.encode

local REAL = {
	["scripts/utilities/weapon_tweaks"] = true,
	["scripts/utilities/attack/hit_zone"] = true,
	["scripts/utilities/action/action"] = true,
	["scripts/utilities/attack/damage_profile"] = true,
	["scripts/utilities/attack/damage_calculation"] = true,
	["scripts/utilities/attack/power_level"] = true,
	["scripts/utilities/attack/weakspot"] = true,
	["scripts/utilities/attack/armor"] = true,
	["scripts/utilities/breed"] = true,
	["scripts/extension_systems/weapon/utilities/weapon_tweak_templates"] = true,
}
local STUB_PREFIXES = {
	"scripts/settings/equipment/weapon_traits/",
	"scripts/settings/equipment/gadget_traits/",
}
lib.init(root, function(path)
	for _, prefix in ipairs(STUB_PREFIXES) do
		if path:sub(1, #prefix) == prefix then
			return false
		end
	end
	return REAL[path] or path:find("^scripts/settings/") ~= nil
end)

-- No units: every extension lookup finds nothing.
ScriptUnit = {
	has_extension = function()
		return nil
	end,
	extension = function()
		return nil
	end,
}
BLACKBOARDS = {}
ALIVE = {}
HEALTH_ALIVE = {}

local WeaponTemplates = require("scripts/settings/equipment/weapon_templates/weapon_templates")
local WeaponTweakTemplates = require("scripts/extension_systems/weapon/utilities/weapon_tweak_templates")
local DamageProfile = require("scripts/utilities/attack/damage_profile")
local DamageCalculation = require("scripts/utilities/attack/damage_calculation")
local Armor = require("scripts/utilities/attack/armor")
local Weakspot = require("scripts/utilities/attack/weakspot")
local Action = require("scripts/utilities/action/action")

-- Breeds, loaded directly as enemies.lua does.
local function breed(name)
	for path in lib.read_source("scripts/settings/breed/breeds"):gmatch('_create_breed_entry%("([^"]+)"%)') do
		if path:match("/" .. name .. "_breed$") then
			return require(path)
		end
	end
	error("no breed " .. name)
end

local function sorted_keys(t)
	local keys = {}
	for k in pairs(t) do
		keys[#keys + 1] = k
	end
	table.sort(keys, function(a, b)
		return tostring(a) < tostring(b)
	end)
	return keys
end

local STAT_VALUE = 0.8

-- Attacks: mark, action, attack type, charge level.
local ATTACKS = {
	{ "combatsword_p1_m1", "action_left_light", "melee" },
	{ "combatsword_p1_m1", "action_left_heavy", "melee" },
	{ "chainaxe_p1_m1", "action_left_heavy", "melee" },
	{ "thunderhammer_2h_p1_m1", "action_left_heavy", "melee" },
	{ "lasgun_p1_m1", "action_shoot_hip", "ranged" },
	{ "autogun_p1_m1", "action_shoot_hip", "ranged" },
	{ "bolter_p1_m1", "action_shoot_hip", "ranged" },
	{ "plasmagun_p1_m1", "action_shoot_charged", "ranged", 0.5 },
	{ "forcestaff_p1_m1", "rapid_left", "ranged" },
}

local ENEMIES = {
	"chaos_poxwalker",
	"renegade_rifleman",
	"renegade_executor",
	"renegade_berzerker",
	"chaos_ogryn_executor",
	"renegade_captain",
}
local ZONES = { "head", "torso", "lower_left_arm" }

-- Stat sets: attacker stat buffs, target stat buffs, and the target state
-- Attack._execute would read from the unit.
local STAT_SETS = {
	none = { attacker = {}, target = {} },
	buffed = {
		attacker = {
			damage = 1.1,
			melee_damage = 1.15,
			ranged_damage = 1.1,
			damage_vs_elites = 1.12,
			damage_vs_horde = 1.2,
			critical_strike_damage = 1.25,
			melee_critical_strike_damage = 1.1,
			weakspot_damage = 1.3,
			ranged_weakspot_damage = 1.15,
			rending_multiplier = 1.2,
			finesse_modifier_bonus = 1.1,
			power_level_modifier = 1.1,
			melee_power_level_modifier = 1.05,
			damage_near = 1.1,
			damage_far = 1.05,
			ranged_damage_far = 1.1,
			armored_damage = 1.1,
			unarmored_damage = 1.05,
			super_armor_damage = 1.2,
			first_target_melee_damage_modifier = 1.1,
			melee_heavy_damage = 1.1,
			damage_vs_staggered = 1.2,
			damage_vs_heavy_staggered = 1.1,
			damage_vs_suppressed = 1.1,
			stagger_count_damage = 1.05,
			melee_damage_bonus = 5,
			critical_strike_rending_multiplier = 1.1,
			backstab_damage = 1.2,
			fully_charged_damage = 1.05,
			damage_vs_renegade_executor = 1.15,
			finesse_close_range_modifier = 1.1,
		},
		target = {
			rending_multiplier = 1.4,
			damage_taken_multiplier = 1.1,
			weakspot_damage_taken = 1.05,
		},
		staggered = true,
		stagger_impact = 3,
		stagger_count = 2,
		suppressed = true,
		backstab = true,
	},
}

local function stats_for(template)
	local stats, values = {}, {}
	for _, stat in ipairs(sorted_keys(template.base_stats or {})) do
		stats[#stats + 1] = { name = stat, value = STAT_VALUE }
		values[stat] = STAT_VALUE
	end
	return stats, values
end

-- Variants per enemy, zone and stat set: crit and cleave target, at each
-- range for ranged attacks (all three at close range, a plain hit further out).
local VARIANTS = {
	{ crit = false, target_index = 1 },
	{ crit = true, target_index = 1 },
	{ crit = false, target_index = 2 },
}

-- Rows of FIELDS, with the attack as an index into attacks.
local FIELDS = {
	"attack", "enemy", "zone", "crit", "target_index", "distance", "stats",
	"armor_type", "weakspot", "damage", "efficiency", "base_damage", "buff_damage",
	"rending_damage", "finesse_damage", "backstab_damage", "armor_damage_modifier", "hit_zone_multiplier",
}
local attacks, rows = {}, {}
for attack_index, attack in ipairs(ATTACKS) do
	local mark, action_name, attack_type, charge_level = attack[1], attack[2], attack[3], attack[4] or 1
	local template = WeaponTemplates[mark]
	local stats = stats_for(template)
	local lerp_values = WeaponTweakTemplates.calculate_lerp_values(template, stats, {}, {}, {}).damage
	local action = template.actions[action_name]
	local profile = Action.damage_template(action)
	local damage_type = type(action.damage_type) == "string" and action.damage_type
		or type(action.fire_configuration) == "table" and type(action.fire_configuration.damage_type) == "string" and action.fire_configuration.damage_type
		or profile.damage_type
	attacks[attack_index] = {
		mark = mark,
		action = action_name,
		profile = profile.name,
		damage_type = damage_type,
		attack_type = attack_type,
		charge_level = charge_level,
	}
	local action_lerps = lerp_values[action_name] or {}
	local base_lerps = action_lerps[profile.name] or action_lerps
	local ranged = attack_type == "ranged"
	local zones = ranged and ZONES or { "head", "torso" }
	local runs = {}
	for _, distance in ipairs(ranged and { 5, 20, 40 } or { 2 }) do
		for i, variant in ipairs(VARIANTS) do
			if i == 1 or distance <= 5 then
				runs[#runs + 1] = { distance = distance, crit = variant.crit, target_index = variant.target_index }
			end
		end
	end

	for _, enemy in ipairs(ENEMIES) do
		local target_breed = breed(enemy)
		for _, zone in ipairs(zones) do
			for _, run in ipairs(runs) do
				local crit, target_index, distance = run.crit, run.target_index, run.distance
				for _, set_name in ipairs({ "none", "buffed" }) do
					local set = STAT_SETS[set_name]
					-- DamageProfile.lerp_values: the lerp values for this target.
					local lerps = {}
					for k, v in pairs(base_lerps) do
						lerps[k] = v
					end
					lerps.current_target_settings_lerp_values = base_lerps.targets
							and (base_lerps.targets[target_index] or base_lerps.targets.default_target)
						or {}
					local target_settings = DamageProfile.target_settings(profile, target_index)
					local hit_weakspot, hit_shield = Weakspot.hit_weakspot(target_breed, zone, nil)
					local armor_type = Armor.armor_type(nil, target_breed, zone, attack_type)
					-- RangedAction.execute_attack
					local dropoff_scalar = ranged and DamageProfile.dropoff_scalar(distance, profile, lerps) or nil
					-- Attack._execute: power_stat_buffs
					local power_level = 500
					local power_stat_buffs = profile.power_stat_buffs
					if power_stat_buffs then
						local m = 1
						for _, name in pairs(power_stat_buffs) do
							m = m + (set.attacker[name] or 1) - 1
						end
						power_level = power_level * m
					end
					local staggers = set.staggered and 1 or 0
					local damage, efficiency, base_damage, buff_damage, rending_damage, finesse_damage, backstab_damage, _, adm, hit_zone_multiplier =
						DamageCalculation.calculate(
							profile,
							damage_type,
							target_settings,
							lerps,
							zone,
							power_level,
							charge_level,
							target_breed,
							nil,
							nil,
							crit,
							hit_weakspot,
							hit_shield,
							set.backstab or false,
							false,
							dropoff_scalar,
							attack_type,
							set.attacker,
							set.target,
							nil,
							nil,
							false,
							nil,
							nil,
							armor_type,
							set.stagger_count or 0,
							staggers,
							set.suppressed or false,
							distance,
							nil,
							false,
							set.stagger_impact or 0,
							1,
							nil,
							nil,
							nil,
							target_index
						)
					rows[#rows + 1] = {
						attack_index, enemy, zone, crit, target_index, distance, set_name,
						armor_type, hit_weakspot, damage, efficiency, base_damage, buff_damage,
						rending_damage, finesse_damage, backstab_damage, adm, hit_zone_multiplier,
					}
				end
			end
		end
	end
end

io.write(encode({ stat_value = STAT_VALUE, stat_sets = STAT_SETS, attacks = attacks, fields = FIELDS, rows = rows }))
