-- Loads the game's weapon templates, damage profiles and explosion templates
-- from a Darktide-Source-Code checkout and prints what a damage calculator
-- needs as JSON for scripts/weapons.ts, which runs it with LuaJIT.
--
-- Settings modules (scripts/settings/**) and the utilities in REAL are loaded
-- from the source; every other require returns a stub (see lib.lua). Loading
-- weapon_templates.lua itself runs the game's own setup: it names each action
-- and works out the attack chains the weapon's stats page shows.
--
-- Damage profiles and explosion templates are written once each, by name, and
-- referenced by name everywhere else.

local root = assert(arg[1], "usage: luajit weapons.lua <Darktide-Source-Code dir> [<folder>/<template> ...]")

local lib = dofile(arg[0]:gsub("[^/\\]*$", "") .. "lib.lua")
local encode, is_stub = lib.encode, lib.is_stub

local REAL = {
	["scripts/utilities/weapon_tweaks"] = true,
	["scripts/utilities/attack/hit_zone"] = true,
	["scripts/utilities/action/action"] = true,
	["scripts/extension_systems/weapon/utilities/weapon_tweak_templates"] = true,
}

-- Blessings, perks and gadget traits are buffs, not damage-profile data.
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

-- Templates the registry leaves out but the armoury still sends, given as
-- extra arguments such as ogryn_power_mauls/ogryn_powermaul_p1_m2. They are
-- added to the registry's own list, so they get the same setup.
local extra = {}
for i = 2, #arg do
	extra[#extra + 1] = string.format("%q", arg[i])
end
local REGISTRY = "scripts/settings/equipment/weapon_templates/weapon_templates"
lib.patches[REGISTRY] = function(src)
	local patched, n = src:gsub("local template_names = {}", "local template_names = {" .. table.concat(extra, ",") .. "}")
	assert(n == 1, "weapon_templates.lua no longer has `local template_names = {}`")
	return patched
end

local WeaponTemplates = require("scripts/settings/equipment/weapon_templates/weapon_templates")
local DamageProfileTemplates = require("scripts/settings/damage/damage_profile_templates")
local ExplosionTemplates = require("scripts/settings/damage/explosion_templates")
local DamageProfileSettings = require("scripts/settings/damage/damage_profile_settings")
local PowerLevelSettings = require("scripts/settings/damage/power_level_settings")
local Action = require("scripts/utilities/action/action")
local WeaponTraitTemplates = require("scripts/settings/equipment/weapon_templates/weapon_trait_templates/weapon_trait_templates")
local WeaponHandlingTemplates = require("scripts/settings/equipment/weapon_handling_templates/weapon_handling_templates")

-- Shared tables, by identity, to write as names.
local profile_names, explosion_names = {}, {}
for name, profile in pairs(DamageProfileTemplates) do
	if type(profile) == "table" and not is_stub(profile) then
		profile_names[profile] = name
	end
end
for name, template in pairs(ExplosionTemplates) do
	if type(template) == "table" and not is_stub(template) then
		explosion_names[template] = name
	end
end

-- Stat trait templates (the tweaks a stat makes to an action's profile), by
-- type. Weapons share them, so they are written once each.
-- weapon_handling is kept for its crit chance (critical_strike.chance_modifier).
local TWEAK_TYPES = { "damage", "explosion", "weapon_handling" }
local tweak_names, used_tweaks = {}, {}
for _, type_name in ipairs(TWEAK_TYPES) do
	tweak_names[type_name] = {}
	used_tweaks[type_name] = {}
	for name, template in pairs(WeaponTraitTemplates[type_name] or {}) do
		if type(template) == "table" and not is_stub(template) then
			tweak_names[type_name][template] = name
		end
	end
end

local used_profiles, used_explosions = {}, {}

-- A profile or explosion template's name. Templates are often built with
-- table.clone, which copies the profiles they hold; a copy keeps the name the
-- registry gave the original, and its fields. Names alone aren't enough: some
-- explosion templates share a name with a damage profile.
local function same_fields(copy, original)
	for k, v in pairs(original) do
		if type(rawget(copy, k)) ~= type(v) then
			return false
		end
	end
	return true
end
local function named(registry, by_identity, v)
	if by_identity[v] then
		return by_identity[v]
	end
	local name = rawget(v, "name")
	local original = type(name) == "string" and registry[name]
	if type(original) == "table" and not is_stub(original) and same_fields(v, original) then
		return name
	end
end
local function profile_name(v)
	return named(DamageProfileTemplates, profile_names, v)
end
local function explosion_name(v)
	return named(ExplosionTemplates, explosion_names, v)
end

-- Every damage profile and explosion template an action can use, wherever it
-- sits (sweeps, fire configurations, sticky hits, pushes), with its path.
local function find_refs(action)
	local profiles, explosions = {}, {}
	local seen = {}
	local function walk(t, path, depth)
		if seen[t] or depth > 12 then
			return
		end
		seen[t] = true
		local keys = {}
		for k in pairs(t) do
			if type(k) == "string" or type(k) == "number" then
				keys[#keys + 1] = k
			end
		end
		table.sort(keys, function(a, b)
			return tostring(a) < tostring(b)
		end)
		for _, k in ipairs(keys) do
			local v = t[k]
			if type(v) == "table" and not is_stub(v) then
				local p = path == "" and tostring(k) or path .. "." .. tostring(k)
				local profile, explosion = profile_name(v), explosion_name(v)
				if profile then
					profiles[#profiles + 1] = { path = p, profile = profile }
					used_profiles[profile] = true
				elseif explosion then
					explosions[#explosions + 1] = { path = p, template = explosion }
					used_explosions[explosion] = true
				else
					walk(v, p, depth + 1)
				end
			end
		end
	end
	walk(action, "", 0)
	return profiles, explosions
end

local function name_of(profile)
	return type(profile) == "table" and profile_name(profile) or nil
end

-- Extra templates are registered under their path; use the template name.
for i = 2, #arg do
	local key = arg[i]
	local template = WeaponTemplates[key]
	if template then
		local name = key:match("[^/]+$")
		template.name = name
		WeaponTemplates[key] = nil
		WeaponTemplates[name] = template
	end
end

local weapons = {}
for name, template in pairs(WeaponTemplates) do
	if type(template) == "table" and not is_stub(template) and type(template.actions) == "table" then
		local actions = {}
		for action_name, action in pairs(template.actions) do
			local profiles, explosions = find_refs(action)
			local chain = {}
			for input, target in pairs(type(action.allowed_chain_actions) == "table" and action.allowed_chain_actions or {}) do
				if type(target) == "table" and type(target.action_name) == "string" then
					chain[input] = target.action_name
				end
			end
			if #profiles == 0 and #explosions == 0 then
				actions[action_name] = { kind = action.kind, chain = chain }
			else
				local main = {}
				local n = Action.num_damage_templates(action)
				for i = 1, (type(n) == "number" and n or 1) do
					local ok, dp, special, on_abort, special_on_abort = pcall(Action.damage_template, action, i)
					if ok then
						main[#main + 1] = {
							profile = name_of(dp),
							special = name_of(special),
							onAbort = name_of(on_abort),
							specialOnAbort = name_of(special_on_abort),
						}
					end
				end
				local ok, explosion = pcall(Action.explosion_template, action)
				-- The action's crit chance bonus: a number, or lerp_basic and
				-- lerp_perfect for a stat to move it between.
				-- The registry renames it to "<action>_<template>" (WeaponTweakTemplates.preparse_weapon_template).
				local handling_name = type(action.weapon_handling_template) == "string" and action.weapon_handling_template or nil
				if handling_name and not WeaponHandlingTemplates[handling_name] and handling_name:sub(1, #action_name + 1) == action_name .. "_" then
					handling_name = handling_name:sub(#action_name + 2)
				end
				local handling = handling_name and WeaponHandlingTemplates[handling_name]
				local crit = type(handling) == "table" and type(handling.critical_strike) == "table" and handling.critical_strike.chance_modifier or nil
				actions[action_name] = {
					kind = action.kind,
					damage_type = type(action.damage_type) == "string" and action.damage_type or nil,
					fire_damage_type = type(action.fire_configuration) == "table" and type(action.fire_configuration.damage_type) == "string" and action.fire_configuration.damage_type or nil,
					main = main,
					explosion = ok and type(explosion) == "table" and explosion_name(explosion) or nil,
					profiles = profiles,
					explosions = explosions,
					chain = chain,
					crit_chance = crit,
				}
			end
		end

		local combos = {}
		local stats_table = template.displayed_weapon_stats_table
		for _, combo in ipairs(stats_table and stats_table.damage or {}) do
			local out = {}
			for _, entry in ipairs(combo) do
				out[#out + 1] = {
					action = entry.action_name,
					special = entry.use_special_damage_profile or nil,
				}
			end
			combos[#combos + 1] = out
		end

		-- For each stat and type, by action: the trait templates it applies,
		-- by name, and any it applies to one profile of the action instead.
		local function tweak_refs(type_name, groups)
			local out = {}
			for _, group in ipairs(groups) do
				local name = tweak_names[type_name][group]
				if name then
					used_tweaks[type_name][name] = true
					out[#out + 1] = name
				else
					io.stderr:write("unnamed ", type_name, " trait template in ", template.name, "\n")
				end
			end
			return out
		end
		local base_stats = {}
		for stat, def in pairs(template.base_stats or {}) do
			local entry = {}
			for _, type_name in ipairs(TWEAK_TYPES) do
				local by_action = def[type_name]
				if type(by_action) == "table" then
					local actions = {}
					for action_name, groups in pairs(by_action) do
						local overrides
						if type(groups.overrides) == "table" then
							overrides = {}
							for profile, sub in pairs(groups.overrides) do
								overrides[profile] = tweak_refs(type_name, sub)
							end
						end
						actions[action_name] = { templates = tweak_refs(type_name, groups), overrides = overrides }
					end
					entry[type_name] = actions
				end
			end
			base_stats[stat] = entry
		end

		weapons[name] = {
			keywords = template.keywords,
			special_action_name = template.special_action_name,
			combos = combos,
			actions = actions,
			base_stats = base_stats,
			overclocks = template.overclocks,
		}
	end
end

-- Explosion templates can name profiles of their own; write those by name.
local explosions = {}
for name in pairs(used_explosions) do
	local template = table.shallow_copy(ExplosionTemplates[name])
	for _, key in ipairs({ "close_damage_profile", "damage_profile" }) do
		local p = name_of(template[key])
		if p then
			used_profiles[p] = true
			template[key] = p
		end
	end
	explosions[name] = template
end

local profiles = {}
for name in pairs(used_profiles) do
	profiles[name] = DamageProfileTemplates[name]
end

local names = {}
for t, n in pairs(profile_names) do
	names[t] = n
end

-- The profiles themselves are written out in full; only references inside
-- them (such as an explosion's profile) become names. Boost curves stay
-- inline: cloned profiles hold copies of them.
local function encode_named(map)
	local keys = {}
	for k in pairs(map) do
		keys[#keys + 1] = k
	end
	table.sort(keys)
	local out = {}
	for _, k in ipairs(keys) do
		local v = map[k]
		local saved = names[v]
		names[v] = nil
		out[#out + 1] = encode(k) .. ":" .. encode(v, names)
		names[v] = saved
	end
	return "{" .. table.concat(out, ",") .. "}"
end

for t, n in pairs(explosion_names) do
	names[t] = n
end

io.write("{")
io.write('"weapons":', encode(weapons, names), ",")
io.write('"profiles":', encode_named(profiles), ",")
io.write('"explosions":', encode_named(explosions), ",")
local tweaks = {}
for _, type_name in ipairs(TWEAK_TYPES) do
	tweaks[type_name] = {}
	for name in pairs(used_tweaks[type_name]) do
		tweaks[type_name][name] = WeaponTraitTemplates[type_name][name]
	end
end
io.write('"tweaks":', encode(tweaks), ",")
io.write('"boost_curves":', encode(PowerLevelSettings.boost_curves), ",")
io.write('"power_level_settings":', encode(PowerLevelSettings), ",")
io.write('"damage_profile_settings":', encode(DamageProfileSettings))
io.write("}")
