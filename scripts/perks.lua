-- Loads the game's weapon perks (the common melee and ranged traits rolled
-- in tiers 1-4) and their buff templates from a Darktide-Source-Code checkout
-- and prints them as JSON for scripts/perks.ts, which runs it with LuaJIT.
--
-- Settings modules (scripts/settings/**) are loaded from the source; every
-- other require returns a stub (see lib.lua).
--
-- A perk is a trait (weapon_traits/weapon_perks_melee.lua and
-- weapon_perks_ranged.lua) that names one buff template and gives that
-- buff's stat_buffs for each tier. When the buff is added, the tier's values
-- replace the template's own (Buff._calculate_override_data in
-- extension_systems/buff/buffs/buff.lua), so the template's values are only
-- defaults. Each tier's display value is formatted as
-- utilities/trait_value_parser.lua does for the item's description.
--
-- Curio perks (gadget_traits_common.lua) are read too, only to list the
-- stats they use, so perks.ts can check none of them changes outgoing damage.

local root = assert(arg[1], "usage: luajit perks.lua <Darktide-Source-Code dir>")

local lib = dofile(arg[0]:gsub("[^/\\]*$", "") .. "lib.lua")
local encode, is_stub = lib.encode, lib.is_stub

local STUB = {
	-- Breed setup needs the engine; buff_settings gets breed names below.
	["scripts/settings/breed/breeds"] = true,
}

lib.init(root, function(path)
	return not STUB[path] and path:find("^scripts/settings/") ~= nil
end)

-- buff_settings gets breed names from the breed files (see lib.lua).
lib.patch_buff_settings_breeds()

local BuffSettings = require("scripts/settings/buff/buff_settings")
local ConditionalFunctions = require("scripts/settings/buff/helper_functions/conditional_functions")

local SOURCES = {
	melee = {
		traits = "scripts/settings/equipment/weapon_traits/weapon_perks_melee",
		buffs = "scripts/settings/buff/weapon_traits_buff_templates/weapon_perks_melee_buff_templates",
	},
	ranged = {
		traits = "scripts/settings/equipment/weapon_traits/weapon_perks_ranged",
		buffs = "scripts/settings/buff/weapon_traits_buff_templates/weapon_perks_ranged_buff_templates",
	},
}
local GADGET_TRAITS = "scripts/settings/equipment/gadget_traits/gadget_traits_common"

local function is_table(v)
	return type(v) == "table" and not is_stub(v)
end

-- As trait_value_parser.lua: _num_decimals, then the percentage and number
-- formatters, then prefix and suffix.
local function num_decimals(value)
	local only_decimals = value - math.floor(value)
	local digit_10_v = only_decimals * 10
	local has_digit_10 = digit_10_v > 1
	only_decimals = digit_10_v - math.floor(digit_10_v)
	local has_digit_100 = only_decimals * 10 > 1
	return has_digit_100 and 2 or has_digit_10 and 1 or 0
end

local function format_value(value, config)
	if type(value) ~= "number" then
		return nil
	end
	local format_type = config.format_type
	if format_type == "percentage" or format_type == "number" then
		if config.value_manipulation then
			value = config.value_manipulation(value)
		elseif format_type == "percentage" then
			value = value * 100
		end
		local decimals = config.num_decimals or num_decimals(value)
		local s = string.format(decimals > 0 and string.format("%%.%df", decimals) or "%d", value)
		if format_type == "percentage" then
			s = s .. "%"
		end
		value = s
	else
		value = tostring(value)
	end
	return (config.prefix or "") .. value .. (config.suffix or "")
end

local function value_from_path(base, path)
	for i = 1, #path do
		if not is_table(base) then
			return nil
		end
		base = base[path[i]]
	end
	return base
end

-- Each tier's format values (the numbers the item's description shows).
local function tier_text(trait, tier)
	local out = {}
	for key, config in pairs(trait.format_values or {}) do
		if is_table(config) then
			local find = config.find_value
			local value = config.value
			if is_table(find) and find.find_value_type == "trait_override" then
				value = value_from_path(trait.buffs[find.buff_template_name][tier], find.path)
			elseif is_table(find) then
				value = nil
			end
			out[key] = format_value(value, config)
		end
	end
	return out
end

local function condition_name(f)
	if f == nil then
		return nil
	end
	for name, g in pairs(ConditionalFunctions) do
		if g == f then
			return name
		end
	end
	return true
end

local used_stats = {}
local function note_stats(stats)
	for stat in pairs(stats or {}) do
		used_stats[stat] = true
	end
end

local perks = {}
for slot, files in pairs(SOURCES) do
	local traits = require(files.traits)
	local templates = require(files.buffs)
	for name, trait in pairs(traits) do
		local buffs = {}
		for buff_name, tiers in pairs(trait.buffs) do
			local template = assert(templates[buff_name], "no buff template " .. buff_name .. " for " .. name)
			local out_tiers = {}
			for i, tier in ipairs(tiers) do
				note_stats(tier.stat_buffs)
				note_stats(tier.conditional_stat_buffs)
				out_tiers[i] = {
					stat_buffs = tier.stat_buffs,
					conditional_stat_buffs = tier.conditional_stat_buffs,
					text = tier_text(trait, i),
				}
			end
			note_stats(template.stat_buffs)
			note_stats(template.conditional_stat_buffs)
			buffs[#buffs + 1] = {
				name = buff_name,
				class_name = template.class_name,
				-- The template's own values, which every tier overrides.
				default_stat_buffs = template.stat_buffs,
				default_conditional_stat_buffs = template.conditional_stat_buffs,
				condition = condition_name(template.conditional_stat_buffs_func),
				keywords = template.keywords,
				tiers = out_tiers,
			}
		end
		perks[name] = { slot = slot, buffs = buffs }
	end
end

local gadget_stats = {}
for name, trait in pairs(require(GADGET_TRAITS)) do
	local stats = {}
	for _, tiers in pairs(is_table(trait.buffs) and trait.buffs or {}) do
		for _, tier in ipairs(tiers) do
			for _, field in ipairs({ "stat_buffs", "conditional_stat_buffs" }) do
				for stat in pairs(is_table(tier[field]) and tier[field] or {}) do
					stats[stat] = true
				end
			end
		end
	end
	gadget_stats[name] = stats
end

local stat_buff_types = {}
for stat in pairs(used_stats) do
	stat_buff_types[stat] = BuffSettings.stat_buff_types[stat]
end

io.write(encode({
	perks = perks,
	gadget_stats = gadget_stats,
	stat_buff_types = stat_buff_types,
}))
