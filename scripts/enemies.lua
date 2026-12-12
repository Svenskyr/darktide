-- Loads the game's breed definitions and minion difficulty settings from a
-- Darktide-Source-Code checkout and prints the fields a damage calculator needs
-- as JSON for scripts/enemies.ts, which runs it with LuaJIT.
--
-- Only the modules in REAL and the breed files are loaded from the source;
-- every other require returns a stub (see lib.lua).

local root = assert(arg[1], "usage: luajit enemies.lua <Darktide-Source-Code dir>")

local lib = dofile(arg[0]:gsub("[^/\\]*$", "") .. "lib.lua")
local encode, is_stub, read_source = lib.encode, lib.is_stub, lib.read_source

local REAL = {
	["scripts/settings/damage/armor_settings"] = true,
	["scripts/settings/breed/breed_settings"] = true,
	["scripts/settings/damage/weakspot_settings"] = true,
	["scripts/utilities/attack/hit_zone"] = true,
	["scripts/settings/difficulty/minion_difficulty_settings"] = true,
	["scripts/settings/difficulty/danger_settings"] = true,
}

lib.init(root, function(path)
	return REAL[path] or path:find("^scripts/settings/breed/breeds/") ~= nil
end)

-- The breeds the game registers, in breeds.lua order.
local breed_paths = {}
for path in read_source("scripts/settings/breed/breeds"):gmatch('_create_breed_entry%("([^"]+)"%)') do
	breed_paths[#breed_paths + 1] = path
end

local FIELDS = {
	"name",
	"display_name",
	"breed_type",
	"faction_name",
	"sub_faction_name",
	"tags",
	"armor_type",
	"hitzone_armor_override",
	"hitzone_damage_multiplier",
	"hit_zone_weakspot_types",
	"hit_mass",
	"stagger_resistance",
	"toughness_armor_type",
	"clamp_health_percent_damage",
	"is_boss",
}

local breeds = {}
for _, path in ipairs(breed_paths) do
	local data = require(path)
	local out = {}
	for _, field in ipairs(FIELDS) do
		local v = data[field]
		if v ~= nil and not is_stub(v) then
			out[field] = v
		end
	end
	local zones = {}
	for _, zone in ipairs(data.hit_zones or {}) do
		if type(zone.name) == "string" then
			zones[#zones + 1] = zone.name
		end
	end
	out.hit_zones = zones
	breeds[#breeds + 1] = out
end

local MinionDifficultySettings = require("scripts/settings/difficulty/minion_difficulty_settings")
local DangerSettings = require("scripts/settings/difficulty/danger_settings")

io.write(encode({
	breeds = breeds,
	health = MinionDifficultySettings.health,
	danger_levels = DangerSettings.danger_levels,
}))
