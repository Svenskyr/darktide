-- Loads the game's weapon blessings (bespoke weapon traits) and their buff
-- templates from a Darktide-Source-Code checkout and prints, as JSON for
-- scripts/blessings.ts (which runs it with LuaJIT), every blessing with its
-- weapon family, its per-rank overrides, its description values at each rank,
-- and the buff templates it can reach.
--
-- Settings modules (scripts/settings/**) and the utilities in REAL are loaded
-- from the source; every other require returns a stub (see lib.lua).
--
-- A blessing names one buff template per rank (weapon_trait_templates.lua).
-- In the game the rank's override is merged into that buff's own data, and
-- into the data of any buff it adds with itself as parent_buff_template (the
-- child of a parent proc buff, internal buffs). Debuffs it puts on enemies
-- (target_buff_data) do not get the override: their stats are fixed, the
-- override changes how many stacks are applied. blessings.ts does the merge.

local root = assert(arg[1], "usage: luajit blessings.lua <Darktide-Source-Code dir>")

-- Before lib.lua, which replaces require.
local jit_util = require("jit.util")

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
local BUFF_SETTINGS = lib.patch_buff_settings_breeds()

local TRAITS = "scripts/settings/equipment/weapon_traits/weapon_trait_templates"
local WeaponTraitTemplates = require(TRAITS)
local BuffTemplates = require("scripts/settings/buff/buff_templates")
local BuffSettings = require(BUFF_SETTINGS)

local function is_table(v)
	return type(v) == "table" and not is_stub(v)
end

local function sorted_keys(t)
	local keys = {}
	for k in pairs(t) do
		keys[#keys + 1] = k
	end
	table.sort(keys)
	return keys
end

-- The weapon family of each blessing: the bespoke file it comes from
-- (weapon_traits_bespoke_combataxe_p1 gives combataxe_p1).
local family_of = {}
for path in read_source(TRAITS):gmatch('_create_entry%("([^"]+)"') do
	local family = path:match("weapon_traits_bespoke_([%w_]+)$")
	if family then
		for name in pairs(require(path)) do
			family_of[name] = family
		end
	end
end

-- The game's shared condition helpers, by function, so a condition that only
-- checks the blessed weapon is wielded can be told from one that limits when
-- the stats apply. A helper built at load by a combinator
-- (CheckProcFunctions.all(a, b)) is named from the closure the combinator
-- returns and the helpers it holds: "all(on_item_match,on_one_hit_kill)".
local helper_names, combinators = {}, {}
local COMBINATORS = { all = true, any = true, combine = true }
for _, module in ipairs({ "conditional_functions", "check_proc_functions" }) do
	local helpers = require("scripts/settings/buff/helper_functions/" .. module)
	for name, f in pairs(helpers) do
		if type(f) == "function" then
			helper_names[f] = name
			if COMBINATORS[name] then
				local info = debug.getinfo(f(function() end), "S")
				combinators[info.source .. ":" .. info.linedefined] = name
			end
		end
	end
end

local function function_name(f)
	if helper_names[f] then
		return helper_names[f]
	end
	local info = debug.getinfo(f, "S")
	local combinator = combinators[info.source .. ":" .. info.linedefined]
	if combinator then
		local _, parts = debug.getupvalue(f, 1)
		local names = {}
		for i, part in ipairs(type(parts) == "table" and parts or {}) do
			names[i] = type(part) == "function" and function_name(part) or "?"
			if names[i] == true then
				names[i] = "?"
			end
		end
		return combinator .. "(" .. table.concat(names, ",") .. ")"
	end
	return true
end

-- Plain copy: functions become their helper name or true (a condition
-- exists), stubs nil.
-- Explosion templates and damage profiles in overrides are left out: they
-- are not stat buffs.
local SKIP = { explosion_template = true, damage_profile = true, close_damage_profile = true }
local function plain(v, depth)
	depth = depth or 6
	if is_table(v) then
		if depth == 0 then
			return nil
		end
		local out = {}
		for k, x in pairs(v) do
			if not SKIP[k] then
				out[k] = plain(x, depth - 1)
			end
		end
		return out
	elseif type(v) == "function" then
		return function_name(v)
	elseif is_stub(v) then
		return nil
	end
	return v
end

-- Buff template fields blessings.ts reads. Functions become true.
local FIELDS = {
	"class_name",
	"stat_buffs",
	"conditional_stat_buffs",
	"proc_stat_buffs",
	"off_cooldown_stat_buffs",
	"lerped_stat_buffs",
	"conditional_lerped_stat_buffs",
	"stepped_stat_buffs",
	"conditional_stepped_stat_buffs",
	"conditional_switch_stat_buffs",
	"keywords",
	"conditional_keywords",
	"proc_keywords",
	"max_stacks",
	"max_stacks_cap",
	"stack_offset",
	"duration",
	"active_duration",
	"cooldown_duration",
	"child_duration",
	"child_buff_template",
	"add_child_proc_events",
	"proc_events",
	"target_buff_data",
	"buff_data",
	"buff_to_add",
	"conditional_threshold",
	"duration_per_stack",
	"num_steps_for_max_stat",
	"duration_per_step",
	"conditional_stat_buffs_func",
	"conditional_keywords_func",
	"conditional_proc_func",
	"check_proc_func",
	"conditional_lerped_stat_buffs_func",
	"conditional_stepped_stat_buffs_func",
	"lerp_t_func",
	"min_max_step_func",
	"stat_buff_multiplier",
	"num_stacks_on_proc_func",
}

local function dump_buff(template)
	local out = {}
	for _, field in ipairs(FIELDS) do
		local v = template[field]
		if v ~= nil and not is_stub(v) then
			out[field] = plain(v)
		end
	end
	if is_table(template.stat_buff_multipliers) then
		out.stat_buff_multipliers = sorted_keys(template.stat_buff_multipliers)
	end
	if is_table(template.conditional_stat_buffs_funcs) then
		out.conditional_stat_buffs_funcs = sorted_keys(template.conditional_stat_buffs_funcs)
	end
	-- A stepped buff's step range, when min_max_step_func returns constants
	-- (power_bonus_scaled_on_stamina: 0 to 5 steps, one per 20% stamina
	-- missing). bonus_step_func, which picks the step, is code.
	if type(template.min_max_step_func) == "function" then
		local ok, min, max = pcall(template.min_max_step_func, lib.stub(), lib.stub())
		if ok and type(min) == "number" and type(max) == "number" then
			out.step_range = { min = min, max = max }
		end
	end
	if type(template.bonus_step_func) == "function" then
		out.bonus_step_func = function_name(template.bonus_step_func)
	end
	return out
end

-- Buff names a template reaches through its functions: string constants and
-- upvalues (how proc buffs add other buffs by name).
local function function_buff_names(f, out, seen)
	if seen[f] then
		return
	end
	seen[f] = true
	local i = -1
	while true do
		local k = jit_util.funck(f, i)
		if k == nil then
			break
		end
		if type(k) == "string" and is_table(BuffTemplates[k]) then
			out[k] = true
		elseif type(k) == "proto" then
			function_buff_names(k, out, seen)
		end
		i = i - 1
	end
	if type(f) == "function" then
		local u = 1
		while true do
			local name, v = debug.getupvalue(f, u)
			if name == nil then
				break
			end
			if type(v) == "string" and is_table(BuffTemplates[v]) then
				out[v] = true
			end
			u = u + 1
		end
	end
end

-- The buffs one buff adds, and how: child (child_buff_template, gets the
-- override), internal (buff_data/buff_to_add/function constants, added to
-- the player), target (target_buff_data, a debuff on the enemy hit).
local function linked_buffs(self_name, template)
	local links = {}
	local function add(name, role)
		if type(name) == "string" and name ~= self_name and is_table(BuffTemplates[name]) and not links[name] then
			links[name] = role
		end
	end
	add(template.child_buff_template, "child")
	if is_table(template.target_buff_data) then
		-- One debuff, or several with num_stacks_on_proc a list to match
		-- (combatsword_p4: holy and rending_debuff).
		local names = template.target_buff_data.internal_buff_name
		for _, name in ipairs(is_table(names) and names or { names }) do
			add(name, "target")
		end
	end
	if is_table(template.buff_data) then
		add(template.buff_data.internal_buff_name, "internal")
	end
	add(template.buff_to_add, "internal")
	local named, seen = {}, {}
	for _, v in pairs(template) do
		if type(v) == "function" then
			function_buff_names(v, named, seen)
		end
	end
	for _, name in ipairs(sorted_keys(named)) do
		add(name, "internal")
	end
	return links
end

-- Format values at one rank, resolved and formatted as TraitValueParser does.
local function num_decimals(value)
	local only_decimals = value - math.floor(value)
	local digit_10_v = only_decimals * 10
	local has_digit_10 = digit_10_v > 1
	only_decimals = digit_10_v - math.floor(digit_10_v)
	local has_digit_100 = only_decimals * 10 > 1
	return has_digit_100 and 2 or has_digit_10 and 1 or 0
end

local function value_from_path(base, path)
	if not is_table(path) then
		return nil
	end
	for i = 1, #path do
		if not is_table(base) then
			return nil
		end
		base = base[path[i]]
	end
	return base
end

local function format_value(trait, config, rank)
	local value = config.value
	local find = config.find_value
	if is_table(find) then
		local kind = find.find_value_type
		if kind == "buff_template" then
			value = value_from_path(BuffTemplates[find.buff_template_name], find.path)
		elseif kind == "trait_override" then
			local ranks = trait.buffs[find.buff_template_name]
			value = value_from_path(is_table(ranks) and ranks[rank], find.path)
		elseif kind == "rarity_value" then
			value = is_table(find.trait_value) and find.trait_value[rank]
		else
			value = find.value
		end
	end
	local text
	if type(value) == "number" then
		local ok
		if config.format_type == "percentage" or config.format_type == "number" then
			ok, text = pcall(function()
				local v = value
				if config.value_manipulation then
					v = config.value_manipulation(v)
				elseif config.format_type == "percentage" then
					v = v * 100
				end
				local d = config.num_decimals or num_decimals(v)
				return string.format(d > 0 and string.format("%%.%df", d) or "%d", v)
					.. (config.format_type == "percentage" and "%" or "")
			end)
			text = ok and text or nil
		else
			text = tostring(value)
		end
	elseif type(value) == "string" then
		text = value
	elseif type(value) == "boolean" then
		text = tostring(value)
	end
	if text == nil then
		return nil
	end
	return (config.prefix or "") .. text .. (config.suffix or "")
end

local blessings, reached = {}, {}
local function reach(name)
	if reached[name] then
		return
	end
	reached[name] = true
	for linked in pairs(linked_buffs(name, BuffTemplates[name])) do
		reach(linked)
	end
end

for _, name in ipairs(sorted_keys(WeaponTraitTemplates)) do
	local trait = WeaponTraitTemplates[name]
	if name:find("^weapon_trait_bespoke_") and is_table(trait) then
		local buffs = {}
		for _, buff_name in ipairs(sorted_keys(trait.buffs or {})) do
			buffs[buff_name] = plain(trait.buffs[buff_name])
			if is_table(BuffTemplates[buff_name]) then
				reach(buff_name)
			end
		end
		local format_values = {}
		if is_table(trait.format_values) then
			for key, config in pairs(trait.format_values) do
				local texts = {}
				for rank = 1, 4 do
					texts[rank] = is_table(config) and format_value(trait, config, rank) or (type(config) == "string" and config) or false
				end
				format_values[key] = texts
			end
		end
		blessings[name] = {
			family = family_of[name],
			buffs = buffs,
			format_values = format_values,
		}
	end
end

local buffs = {}
for name in pairs(reached) do
	local template = BuffTemplates[name]
	local out = dump_buff(template)
	out.links = linked_buffs(name, template)
	buffs[name] = out
end

io.write(encode({
	blessings = blessings,
	buffs = buffs,
	stat_buff_types = BuffSettings.stat_buff_types,
}))
