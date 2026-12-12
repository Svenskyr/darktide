-- Loads the game's buff templates and damage profiles from a
-- Darktide-Source-Code checkout and prints, as JSON for scripts/debuffs.ts
-- (which runs it with LuaJIT), the buffs players can put on enemies: damage
-- over time (bleed, burn, soulblaze, toxin, electrocution) and debuffs that
-- raise the damage an enemy takes.
--
-- Settings modules (scripts/settings/**) and the utilities in REAL are loaded
-- from the source; every other require returns a stub (see lib.lua).
--
-- A buff's damage over time lives in its interval_func, so this reads the
-- function's own source: the damage profile it attacks with, the power level
-- it passes and the damage and attack types. Expressions that are constants
-- (talent settings, DEFAULT_POWER_LEVEL) are evaluated with the function's
-- upvalues; the rest are written as the code they are, for debuffs.ts to
-- classify.

local root = assert(arg[1], "usage: luajit debuffs.lua <Darktide-Source-Code dir>")

local lib = dofile(arg[0]:gsub("[^/\\]*$", "") .. "lib.lua")
local encode, is_stub, read_source = lib.encode, lib.is_stub, lib.read_source

local REAL = {
	["scripts/utilities/weapon_tweaks"] = true,
	["scripts/utilities/attack/hit_zone"] = true,
}
local STUB = {
	-- Breed setup needs the engine; buff_settings gets breed names below.
	["scripts/settings/breed/breeds"] = true,
}

lib.init(root, function(path)
	if STUB[path] then
		return false
	end
	return REAL[path] or path:find("^scripts/settings/") ~= nil
end)

-- buff_settings gets breed names from the breed files (see lib.lua).
lib.patch_buff_settings_breeds()

-- Record which file each buff template comes from: buff_templates.lua merges
-- them all into one table.
local buff_paths = {}
BUFF_TEMPLATE_PATHS = buff_paths
lib.patches["scripts/settings/buff/buff_templates"] = function(src)
	local patched, n = src:gsub(
		"templates%[name%] = template%f[^%w_.]",
		"templates[name] = template; BUFF_TEMPLATE_PATHS[name] = path"
	)
	assert(n == 1, "buff_templates.lua no longer has `templates[name] = template`")
	return patched
end

local BuffTemplates = require("scripts/settings/buff/buff_templates")
local BuffSettings = require("scripts/settings/buff/buff_settings")
local DamageProfileTemplates = require("scripts/settings/damage/damage_profile_templates")
local PowerLevelSettings = require("scripts/settings/damage/power_level_settings")

local function is_table(v)
	return type(v) == "table" and not is_stub(v)
end

-- Profiles by identity, to name the ones templates hold directly.
local profile_names = {}
for name, profile in pairs(DamageProfileTemplates) do
	if is_table(profile) then
		profile_names[profile] = profile_names[profile] or name
	end
end

local source_lines = {}
local function function_source(f)
	local info = debug.getinfo(f, "S")
	local path = info.source:match("^@(.*)")
	if not path or info.linedefined <= 0 then
		return "", nil
	end
	local lines = source_lines[path]
	if not lines then
		lines = {}
		for line in (read_source(path) .. "\n"):gmatch("([^\n]*)\n") do
			lines[#lines + 1] = (line:gsub("\r$", ""))
		end
		source_lines[path] = lines
	end
	return table.concat(lines, "\n", info.linedefined, info.lastlinedefined), path
end

local function upvalues(f)
	local env = {}
	local i = 1
	while true do
		local name, v = debug.getupvalue(f, i)
		if name == nil then
			break
		end
		env[name] = v
		i = i + 1
	end
	return env
end

-- The value of a Lua expression, from the function's upvalues and the
-- template, if it is a plain number (or a table of numbers) without runtime
-- state.
local function evaluate(expr, f, template)
	local chunk = loadstring("return " .. expr)
	if not chunk then
		return nil
	end
	local env = upvalues(f)
	env.template = template
	env.math = math
	setfenv(chunk, setmetatable(env, { __index = function()
		error("unknown")
	end }))
	local ok, v = pcall(chunk)
	if ok and (type(v) == "number" or is_table(v)) then
		return v
	end
end

-- The arguments of the first call to fn in src, as one string.
local function call_args(src, fn)
	local start = src:find(fn .. "(", 1, true)
	if not start then
		return nil
	end
	local i, depth = start + #fn, 0
	for j = i, #src do
		local c = src:sub(j, j)
		if c == "(" then
			depth = depth + 1
		elseif c == ")" then
			depth = depth - 1
			if depth == 0 then
				return src:sub(i + 1, j - 1)
			end
		end
	end
end

-- The value after a "name" in an Attack.execute argument list.
local function named_arg(args, name)
	return args:match('"' .. name .. '",%s*([^,]+)')
end

-- What a local holds, followed back one step: `local power_level = ...`.
local function resolve_local(src, expr)
	if expr and expr:match("^[%a_][%w_]*$") then
		local value = src:match("local " .. expr .. " = ([^\n]+)")
		if value then
			return value, true
		end
	end
	return expr, false
end

-- A damage over time: the buff's interval_func attacks its own unit with an
-- attacker (a player, their companion), so the damage counts as theirs.
local function dot_of(name, template)
	local f = template.interval_func
	if type(f) ~= "function" then
		return nil
	end
	local src, path = function_source(f)
	local args = call_args(src, "Attack.execute")
	local chain_lightning = false
	if not args then
		args = call_args(src, "ChainLightning.execute_attack")
		chain_lightning = args ~= nil
	end
	if not args then
		return nil
	end
	-- Without an attacking unit the damage is the buff holder's own (a
	-- trait that hurts its wielder).
	if not chain_lightning and not named_arg(args, "attacking_unit") then
		return nil
	end

	local dot = { function_path = path, chain_lightning = chain_lightning or nil }

	-- Profile: a DamageProfileTemplates field, or the template's own.
	dot.profile = src:match("DamageProfileTemplates%.([%w_]+)")
	-- A template made with table.clone holds a copy of the profile; the copy
	-- keeps the name the registry gave the original.
	if not dot.profile then
		for _, key in ipairs({ "interval_attack_damage_profile", "damage_template" }) do
			local p = template[key]
			if is_table(p) then
				local named = rawget(p, "name")
				dot.profile = profile_names[p]
					or (type(named) == "string" and is_table(DamageProfileTemplates[named]) and named)
					or nil
			end
		end
	end

	-- Power level: ChainLightning.execute_attack(unit, owner, power_level, ...)
	local power_code
	if chain_lightning then
		power_code = args:match("^[^,]+,[^,]+,%s*([^,]+)")
	else
		power_code = named_arg(args, "power_level")
	end
	power_code = power_code and power_code:gsub("%s+$", "")
	local resolved, was_local = resolve_local(src, power_code)
	if was_local then
		power_code = resolved
	end
	dot.power_level_code = power_code
	if power_code then
		dot.power_level = evaluate(power_code, f, template)
	end
	-- Per-stack scaling, as the game writes it.
	dot.stack_multiplier_code = src:match("local stack_multiplier = ([^\n]+)")
	dot.smoothstep_code = src:match("local smoothstep_multiplier = ([^\n]+)")
	-- Difficulty-scaled power (liquid areas): template.power_level by breed
	-- type, then by challenge.
	if src:find("template%.power_level") and is_table(template.power_level) then
		dot.power_level_by_breed_type = template.power_level
		dot.power_level_random = template.power_level_random
	end

	-- Damage type: "damage_type", damage_types.x | "x" | a local from the template.
	local damage_type = chain_lightning and "damage_types.electrocution" or named_arg(args, "damage_type")
	if damage_type then
		damage_type = resolve_local(src, (damage_type:gsub("%s+$", "")))
		dot.damage_type = damage_type:match("^damage_types%.([%w_]+)$") or damage_type:match('^"([%w_]+)"$')
		if not dot.damage_type and damage_type == "damage_type" and type(template.damage_type) == "string" then
			dot.damage_type = template.damage_type
		end
	end

	local attack_type = named_arg(args, "attack_type")
	if attack_type then
		attack_type = attack_type:gsub("%s+$", "")
		dot.attack_type = attack_type:match("^attack_types%.([%w_]+)$")
	end
	if chain_lightning then
		-- ChainLightning.execute_attack passes template.attack_type, or ranged.
		dot.attack_type = type(template.attack_type) == "string" and template.attack_type or "ranged"
		dot.hit_zone = "center_mass"
	end

	-- Ticks crit or hit a weakspot only if they pass those arguments.
	dot.passes_critical_strike = named_arg(args, "is_critical_strike") ~= nil or nil
	dot.passes_hit_zone = (not chain_lightning and named_arg(args, "hit_zone_name") ~= nil) or nil
	-- Reads difficulty settings for enemies (an enemy's attack, not a player's).
	dot.minion_power_level = src:find("MinionDifficultySettings") ~= nil or nil
	-- Ticks that only hit every so often, or only on some breeds.
	dot.has_tick_condition = (src:find("interval_index %%") or src:find("num_ticks")) and true or nil
	return dot
end

local STAT_FIELDS = {
	"stat_buffs",
	"conditional_stat_buffs",
	"proc_stat_buffs",
	"lerped_stat_buffs",
	"conditional_lerped_stat_buffs",
	"stepped_stat_buffs",
	"conditional_stepped_stat_buffs",
}

local function plain_strings(list)
	local out = {}
	if is_table(list) then
		for _, v in ipairs(list) do
			if type(v) == "string" then
				out[#out + 1] = v
			end
		end
	end
	return out
end

local function stats_of(stats)
	if not is_table(stats) then
		return nil
	end
	local out, any = {}, false
	for stat, value in pairs(stats) do
		if type(value) == "number" or is_table(value) then
			out[stat] = value
			any = true
		end
	end
	return any and out or nil
end

local buffs = {}
for name, template in pairs(BuffTemplates) do
	if is_table(template) then
		local b = {
			path = buff_paths[name],
			class_name = template.class_name,
			interval = template.interval,
			duration = template.duration,
			max_stacks = template.max_stacks,
			max_stacks_cap = template.max_stacks_cap,
			refresh_duration_on_stack = template.refresh_duration_on_stack,
			refresh_start_time_on_stack = template.refresh_start_time_on_stack,
			interval_stack_removal = template.interval_stack_removal,
			start_interval_on_apply = template.start_interval_on_apply,
			conditional_infinite_duration = type(template.conditional_infinite_duration_func) == "function" or nil,
			keywords = plain_strings(template.keywords),
			conditional_keywords = plain_strings(template.conditional_keywords),
			conditional_stat_buffs_func = type(template.conditional_stat_buffs_func) == "function" or nil,
			damage_percentage = type(template.damage_percentage) == "number" and template.damage_percentage or nil,
			max_power_level = type(template.max_power_level) == "number" and template.max_power_level or nil,
			max_charge_at_time = type(template.max_charge_at_time) == "number" and template.max_charge_at_time or nil,
		}
		for _, field in ipairs(STAT_FIELDS) do
			b[field] = stats_of(template[field])
		end
		-- The source of conditional_stat_buffs_func, for the state it checks.
		if b.conditional_stat_buffs_func then
			b.conditional_source = (function_source(template.conditional_stat_buffs_func))
		end
		b.dot = dot_of(name, template)
		buffs[name] = b
	end
end

-- Profiles that put buffs on what they hit: profile.buffs = { [event] = { [buff] = stacks } }.
local profile_buffs = {}
for name, profile in pairs(DamageProfileTemplates) do
	if is_table(profile) and is_table(profile.buffs) then
		profile_buffs[name] = profile.buffs
	end
end

-- Buffs the player's own liquid areas (grenades, fire trails) give.
local player_liquid_buffs = {}
for buff in read_source("scripts/settings/liquid_area/liquid_area_templates/player_liquid_area_templates"):gmatch('"([%w_]+)"') do
	if is_table(BuffTemplates[buff]) then
		player_liquid_buffs[buff] = true
	end
end

-- Stats damage_calculation.lua reads from the target, and from the attacker.
local calc = read_source("scripts/utilities/attack/damage_calculation")
local target_stats, attacker_stats = {}, {}
for stat in calc:gmatch("target_stat_buffs%.([%w_]+)") do
	target_stats[stat] = true
end
for stat in calc:gmatch("attacker_stat_buffs%.([%w_]+)") do
	attacker_stats[stat] = true
end
-- _finesse_boost_damage and friends take the attacker's buffs as stat_buffs.
for stat in calc:gmatch("[^_%w]stat_buffs%.([%w_]+)") do
	attacker_stats[stat] = true
end

-- Every profile a damage over time uses, written whole.
local used_profiles = {}
for _, b in pairs(buffs) do
	if b.dot and b.dot.profile then
		used_profiles[b.dot.profile] = DamageProfileTemplates[b.dot.profile]
	end
end

io.write(encode({
	buffs = buffs,
	profiles = used_profiles,
	profile_buffs = profile_buffs,
	player_liquid_buffs = player_liquid_buffs,
	target_stats = target_stats,
	attacker_stats = attacker_stats,
	stat_buff_types = BuffSettings.stat_buff_types,
	electrocuted_keywords = BuffSettings.group_to_keywords[BuffSettings.group_keywords.electrocuted],
	default_power_level = PowerLevelSettings.default_power_level,
}))
