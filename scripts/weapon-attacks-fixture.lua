-- Runs the game's own damage profile code on a sample of weapons and prints
-- the results as JSON, for weapon-attacks.test.ts to check the TypeScript
-- port against. scripts/weapons.ts runs it with LuaJIT and writes
-- src/lib/weapon-attacks.fixture.json.
--
-- For each sample mark, at a fixed spread of stats, and each attack's profile:
-- the lerp values from WeaponTweakTemplates.calculate_lerp_values, then for
-- the first targets, power distribution, finesse boost multiplier, and armour
-- modifiers from DamageProfile.armor_damage_modifier, with and without a
-- crit, close and far.

local root = assert(arg[1], "usage: luajit weapon-attacks-fixture.lua <Darktide-Source-Code dir>")

local lib = dofile(arg[0]:gsub("[^/\\]*$", "") .. "lib.lua")
local encode, is_stub = lib.encode, lib.is_stub

local REAL = {
	["scripts/utilities/weapon_tweaks"] = true,
	["scripts/utilities/attack/hit_zone"] = true,
	["scripts/utilities/action/action"] = true,
	["scripts/utilities/attack/damage_profile"] = true,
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

local WeaponTemplates = require("scripts/settings/equipment/weapon_templates/weapon_templates")
local WeaponTweakTemplates = require("scripts/extension_systems/weapon/utilities/weapon_tweak_templates")
local DamageProfile = require("scripts/utilities/attack/damage_profile")
local Action = require("scripts/utilities/action/action")

-- One of each kind of attack: melee with stat overrides per profile (chain
-- axe), cloned templates (crowbar), hit-scan with near and far modifiers
-- (lasgun), charged shots (plasma), special shells (shotgun), projectiles and
-- explosions (force staff, thumper).
local MARKS = {
	"combatsword_p1_m1",
	"chainaxe_p1_m1",
	"crowbar_p1_m1",
	"lasgun_p1_m1",
	"plasmagun_p1_m1",
	"shotgun_p1_m1",
	"forcestaff_p1_m1",
	"ogryn_thumper_p1_m1",
}
local ARMOR_TYPES = { "unarmored", "armored", "resistant", "player", "berserker", "super_armor", "disgustingly_resilient", "void_shield" }
local POWER_TYPES = { "attack", "impact" }
local TARGETS = { 1, 2, 5 }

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

local function lerped(entry, lerp_values, ...)
	if type(entry) == "table" then
		return DamageProfile.lerp_damage_profile_entry(entry, DamageProfile.lerp_value_from_path(lerp_values, ...))
	end
	return entry
end

local out = {}
for _, mark in ipairs(MARKS) do
	local template = WeaponTemplates[mark]
	-- Stats from 0.4 to 0.8, different for each, so a stat applied to the
	-- wrong value shows.
	local stats, stat_values = {}, {}
	for i, stat in ipairs(sorted_keys(template.base_stats or {})) do
		local value = 0.4 + 0.1 * ((i * 3) % 5)
		stats[#stats + 1] = { name = stat, value = value }
		stat_values[stat] = value
	end
	local lerp_values = WeaponTweakTemplates.calculate_lerp_values(template, stats, {}, {}, {}).damage

	local attacks = {}
	for _, action_name in ipairs(sorted_keys(template.actions)) do
		local action = template.actions[action_name]
		local ok, profile, special = pcall(Action.damage_template, action)
		if ok and type(profile) == "table" and not action_name:find("^grenade_ability_") then
			local profiles = { profile }
			if type(special) == "table" and special ~= profile and special.name ~= profile.name then
				profiles[2] = special
			end
			local by_profile = {}
			for _, p in ipairs(profiles) do
				local action_lerps = lerp_values[action_name] or {}
				local lerps = action_lerps[p.name] or action_lerps
				local min_range, max_range = DamageProfile.ranges(p, lerps)
				local charged = p.armor_damage_modifier_ranged_charged ~= nil
				local targets = {}
				for _, index in ipairs(TARGETS) do
					local settings = DamageProfile.target_settings(p, index)
					if settings then
						local target_lerps = lerps.targets and (lerps.targets[index] or lerps.targets.default_target) or {}
						lerps.current_target_settings_lerp_values = target_lerps
						local pd = settings.power_distribution or p.power_distribution
						local power = {}
						for _, power_type in ipairs(POWER_TYPES) do
							power[power_type] = pd and lerped(pd[power_type], settings.power_distribution and target_lerps or lerps, "power_distribution", power_type)
						end
						local adm = {}
						for _, power_type in ipairs(POWER_TYPES) do
							adm[power_type] = {}
							for _, armor in ipairs(ARMOR_TYPES) do
								local function modifier(crit, dropoff)
									return DamageProfile.armor_damage_modifier(power_type, p, settings, lerps, armor, crit, dropoff, false, charged and 1 or nil)
								end
								adm[power_type][armor] = { modifier(false, 0), modifier(false, 1), modifier(true, 0), modifier(true, 1) }
							end
						end
						targets[tostring(index)] = {
							power = power,
							finesse = DamageProfile.boost_curve_multiplier(settings, "boost_curve_multiplier_finesse", lerps),
							armor = adm,
						}
					end
				end
				by_profile[p.name] = {
					ranges = min_range and { min_range, max_range } or nil,
					charged = charged or nil,
					targets = targets,
				}
			end
			attacks[action_name] = by_profile
		end
	end
	out[mark] = { stats = stat_values, attacks = attacks }
end

io.write(encode(out))
