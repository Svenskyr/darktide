-- Loads the game's talents, talent trees and buff templates from a
-- Darktide-Source-Code checkout and prints, as JSON for scripts/talents.ts
-- (which runs it with LuaJIT), every talent on a tree with the buffs it can
-- give and those buffs' stat buffs.
--
-- Settings modules (scripts/settings/**), the tree layouts and the utilities
-- in REAL are loaded from the source; every other require returns a stub (see
-- lib.lua).
--
-- A talent reaches a buff template by:
--   - naming it in its own definition (passive, coherency, ability tweak
--     data);
--   - a reached buff naming it: in a field, or as a string constant or upvalue
--     of one of its functions (how most buffs add other buffs, to the player
--     or to an enemy they hit);
--   - the buff listing the talent in its related_talents (how the buffs that
--     ability actions add are tied to their talents);
--   - its description quoting the buff's numbers (how talents that upgrade
--     another buff through a special rule are tied to it).
--
-- A part of a buff that only a special rule turns on goes to the talents with
-- that rule alone: Rampage!'s heavy rending is Channelled Aggression's.

local root = assert(arg[1], "usage: luajit talents.lua <Darktide-Source-Code dir>")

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
	return REAL[path]
		or path:find("^scripts/settings/") ~= nil
		or path:find("^scripts/ui/views/talent_builder_view/layouts/") ~= nil
end)

-- buff_settings gets breed names from the breed files (see lib.lua).
local BUFF_SETTINGS = lib.patch_buff_settings_breeds()

local TalentSettings = require("scripts/settings/talent/talent_settings")
local ArchetypeTalents = require("scripts/settings/ability/archetype_talents/archetype_talents")
local BuffTemplates = require("scripts/settings/buff/buff_templates")

local function is_table(v)
	return type(v) == "table" and not is_stub(v)
end

-- Stats whose value a multiplier function works out as the game runs, so the
-- template's own value is a placeholder (often 1, which would read as +100%).
-- Read from each function: the stat is always worth base, and up to extra
-- more. The calculator gets extra as a lerped stat, for its slider.
local broker, cryptic, dauntless = TalentSettings.broker, TalentSettings.cryptic, TalentSettings.dauntless
local on_reload = broker.broker_passive_damage_on_reload
local on_charge = cryptic.cryptic_damage_vs_electrocuted_scaling_on_charge
local RUNTIME_STATS = {
	-- Hive City Brawler: by spent stamina.
	broker_passive_dr_damage_tradeoff_on_stamina = {
		melee_damage = { base = 0, extra = broker.broker_passive_dr_damage_tradeoff_on_stamina.damage_multiplier },
	},
	-- Unload: by the share of the magazine spent.
	broker_passive_damage_on_reload_buff = {
		ranged_damage = {
			base = on_reload.base_damage,
			extra = on_reload.damage_per_ammo_stage / on_reload.ammo_percentage_per_stage,
		},
	},
	-- Retribution Conduit: by ability charges held, of the 3 every ability has
	-- before talents that add more.
	cryptic_damage_vs_electrocuted_scaling_on_charge = {
		damage_vs_electrocuted = {
			base = on_charge.base_damage_vs_electrocuted,
			extra = on_charge.damage_per_charge * cryptic.discharge_ability.max_charges,
		},
	},
	-- Chordclaw Strike: a constant.
	cryptic_chordclaw = {
		melee_rending_multiplier = { base = cryptic.chordclaw_ability.rending, extra = 0 },
	},
	-- Resolute: by current Faith.
	dauntless_passive_melee_faith_scaling = {
		damage = { base = 0, extra = dauntless.dauntless_passive_melee_faith_scaling.damage },
	},
}

-- Buffs that count something themselves rather than stack: the most they count.
local toxined = broker.broker_passive_damage_after_toxined_enemies
local COUNTED_STACKS = {
	-- Toxin Mania: toxined enemies nearby.
	broker_passive_damage_after_toxined_enemies = math.floor(toxined.max_increase / toxined.damage_per_stack + 0.5),
}

-- Special rules that raise a buff's max stacks (add_max_stacks in its
-- start_func), and what to.
local dissector = cryptic.dissector
local RULE_MAX_STACKS = {
	-- Maxed Out Chems.
	broker_keystone_chemical_dependency_sub_3_duration = {
		broker_keystone_chemical_dependency_stack = broker.broker_keystone_chemical_dependency.sub_3_max_stacks,
	},
	cryptic_dissector_extra_max_stacks = {
		cryptic_dissector_stack = dissector.max_stacks + dissector.extra_max_stacks,
	},
}

-- Strings in a value for which match(s) is true: in tables (to max_depth), and
-- in functions' constants, nested functions and upvalues. Large tables
-- (registries, enums) are skipped, as their strings are names of everything,
-- not references.
local MAX_TABLE_SIZE = 64
-- related_talents names talents, not buffs it gives. format_values quotes
-- buffs for a description, and is read on its own (see talent_buffs).
local SKIP_FIELDS = { related_talents = true, format_values = true }

local function collect_strings(value, match, out, max_depth, seen)
	seen = seen or {}
	local t = type(value)
	if t == "string" then
		if match(value) then
			out[value] = true
		end
	elseif t == "function" or t == "proto" then
		if seen[value] then
			return
		end
		seen[value] = true
		local i = -1
		while true do
			local k = jit_util.funck(value, i)
			if k == nil then
				break
			end
			collect_strings(k, match, out, 0, seen)
			i = i - 1
		end
		if t == "function" then
			local u = 1
			while true do
				local name, v = debug.getupvalue(value, u)
				if name == nil then
					break
				end
				collect_strings(v, match, out, 1, seen)
				u = u + 1
			end
		end
	elseif is_table(value) and max_depth > 0 and not seen[value] then
		seen[value] = true
		local n = 0
		for _ in pairs(value) do
			n = n + 1
			if n > MAX_TABLE_SIZE then
				return
			end
		end
		for k, v in pairs(value) do
			if not SKIP_FIELDS[k] then
				collect_strings(v, match, out, max_depth - 1, seen)
			end
		end
	end
end

local function is_buff_name(s)
	return is_table(BuffTemplates[s])
end

local function collect_names(value, out, max_depth)
	collect_strings(value, is_buff_name, out, max_depth)
end

local function sorted_keys(t)
	local keys = {}
	for k in pairs(t) do
		keys[#keys + 1] = k
	end
	table.sort(keys)
	return keys
end

-- Buffs that list each talent in related_talents.
local related_buffs = {}
for name, template in pairs(BuffTemplates) do
	if is_table(template) and is_table(template.related_talents) then
		for _, talent in ipairs(template.related_talents) do
			related_buffs[talent] = related_buffs[talent] or {}
			related_buffs[talent][#related_buffs[talent] + 1] = name
		end
	end
end

-- Buffs whose functions check each special rule. A talent that only sets a
-- rule (cryptic_dissector_crit_attack_speed) changes what those buffs do.
local SpecialRules = require("scripts/settings/ability/special_rules_settings").special_rules
local function is_rule_name(s)
	return SpecialRules[s] ~= nil
end
local rule_buffs = {}
for name, template in pairs(BuffTemplates) do
	if is_table(template) then
		local rules = {}
		collect_strings(template, is_rule_name, rules, 4)
		for rule in pairs(rules) do
			rule_buffs[rule] = rule_buffs[rule] or {}
			rule_buffs[rule][#rule_buffs[rule] + 1] = name
		end
	end
end
for _, names in pairs(rule_buffs) do
	table.sort(names)
end

-- Which special rule turns on which conditional stats of a buff, read from
-- the source of its functions. The game's pattern:
--
--   start_func:  template_data.rending_talent = talent_extension:has_special_rule("broker_rage_rending")
--                (or through a local, or a local holding the rule's name)
--   conditional_stat_buffs_func (whole block), or conditional_stat_buffs_funcs
--   (one function a stat):  return template_data.rending_talent
--
-- Gives { [rule] = { [field] = true (all of it) or { [stat] = true } } }.
local source_lines = {}
local function function_source(f)
	local info = debug.getinfo(f, "S")
	local path = info.source:match("^@(.*)")
	if not path or info.linedefined <= 0 then
		return ""
	end
	local lines = source_lines[path]
	if not lines then
		lines = {}
		for line in (read_source(path) .. "\n"):gmatch("([^\n]*)\n") do
			lines[#lines + 1] = line
		end
		source_lines[path] = lines
	end
	return table.concat(lines, "\n", info.linedefined, info.lastlinedefined)
end

-- The rule a has_special_rule argument names: a string, special_rules.<name>,
-- or a local set to either in the same function.
local function rule_argument(arg, src)
	local rule = arg:match('^"([%w_]+)"$') or arg:match("^special_rules%.([%w_]+)$")
	if not rule and arg:match("^[%w_]+$") then
		rule = src:match("local " .. arg .. ' = "([%w_]+)"') or src:match("local " .. arg .. " = special_rules%.([%w_]+)")
	end
	return SpecialRules[rule] and rule or nil
end

-- The rules src checks; context is the whole function, for locals.
local function rules_in(src, context)
	local rules = {}
	for arg in src:gmatch("has_special_rule%(%s*([^%)]-)%s*%)") do
		local rule = rule_argument(arg, context or src)
		if rule then
			rules[#rules + 1] = rule
		end
	end
	return rules
end

local CONDITIONAL_FUNCS = {
	conditional_stat_buffs_func = "conditional_stat_buffs",
	conditional_lerped_stat_buffs_func = "conditional_lerped_stat_buffs",
	conditional_stepped_stat_buffs_func = "conditional_stepped_stat_buffs",
	conditional_keywords_func = "conditional_keywords",
}

local function rule_gates(template)
	-- template_data flags set from a rule, in any of the buff's functions.
	local flags = {}
	for _, f in pairs(template) do
		if type(f) == "function" then
			local src = function_source(f)
			for line in src:gmatch("[^\n]+") do
				local rules = rules_in(line, src)
				if rules[1] then
					local flag = line:match("template_data%.([%w_]+)%s*=")
					local var = line:match("local ([%w_]+)%s*=")
					if flag then
						flags[flag] = rules[1]
					elseif var then
						for f2 in src:gmatch("template_data%.([%w_]+)%s*=%s*" .. var .. "[%s\n]") do
							flags[f2] = rules[1]
						end
					end
				end
			end
		end
	end

	local gates = {}
	local function gate(src, field, stat)
		local rules = rules_in(src)
		for flag in src:gmatch("template_data%.([%w_]+)") do
			rules[#rules + 1] = flags[flag]
		end
		for _, rule in pairs(rules) do
			gates[rule] = gates[rule] or {}
			if stat then
				if gates[rule][field] ~= true then
					gates[rule][field] = gates[rule][field] or {}
					gates[rule][field][stat] = true
				end
			else
				gates[rule][field] = true
			end
		end
	end
	for func_field, field in pairs(CONDITIONAL_FUNCS) do
		if type(template[func_field]) == "function" then
			gate(function_source(template[func_field]), field)
		end
	end
	-- Multipliers that are 0 without the rule.
	if is_table(template.stat_buff_multipliers) then
		for stat, f in pairs(template.stat_buff_multipliers) do
			local src = type(f) == "function" and function_source(f) or ""
			if src:find("and 1 or 0") or src:find("if not template_data%.[%w_]+ then%s+return 0") then
				for _, field in ipairs({ "stat_buffs", "conditional_stat_buffs" }) do
					if is_table(template[field]) and template[field][stat] ~= nil then
						gate(src, field, stat)
					end
				end
			end
		end
	end
	if is_table(template.conditional_stat_buffs_funcs) then
		for stat, f in pairs(template.conditional_stat_buffs_funcs) do
			if type(f) == "function" then
				gate(function_source(f), "conditional_stat_buffs", stat)
			end
		end
	end
	return next(gates) and gates or nil
end

-- The fields of a buff template a damage calculator needs. Functions become
-- true, to show a condition exists without its code.
local STAT_FIELDS = {
	"stat_buffs",
	"conditional_stat_buffs",
	"proc_stat_buffs",
	"lerped_stat_buffs",
	"conditional_lerped_stat_buffs",
	"stepped_stat_buffs",
	"conditional_stepped_stat_buffs",
	"keywords",
	"conditional_keywords",
	"proc_keywords",
	"max_stacks",
	"duration",
	"active_duration",
	"cooldown_duration",
	"class_name",
	"proc_events",
	"talent_overrides",
}
local FUNC_FIELDS = {
	"conditional_stat_buffs_func",
	"conditional_keywords_func",
	"check_proc_func",
	"lerp_t_func",
	"min_max_step_func",
}

local function plain(v)
	if is_table(v) then
		local out = {}
		for k, x in pairs(v) do
			out[k] = plain(x)
		end
		return out
	elseif type(v) == "function" then
		return true
	end
	return v
end

local function dump_buff(name, template)
	local out = {}
	for _, field in ipairs(STAT_FIELDS) do
		if template[field] ~= nil and not is_stub(template[field]) then
			out[field] = plain(template[field])
		end
	end
	for _, field in ipairs(FUNC_FIELDS) do
		if type(template[field]) == "function" then
			out[field] = true
		end
	end
	local multiplied = {}
	for _, stat in ipairs(is_table(template.stat_buff_multipliers) and sorted_keys(template.stat_buff_multipliers) or {}) do
		if not (RUNTIME_STATS[name] and RUNTIME_STATS[name][stat]) then
			multiplied[#multiplied + 1] = stat
		end
	end
	out.stat_buff_multipliers = multiplied[1] and multiplied or nil
	for stat, range in pairs(RUNTIME_STATS[name] or {}) do
		assert(out.stat_buffs and out.stat_buffs[stat], name .. " no longer has " .. stat)
		out.stat_buffs[stat] = range.base ~= 0 and range.base or nil
		if range.extra ~= 0 then
			out.lerped_stat_buffs = out.lerped_stat_buffs or {}
			out.lerped_stat_buffs[stat] = { min = 0, max = range.extra }
		end
	end
	out.max_stacks = COUNTED_STACKS[name] or out.max_stacks
	return out
end

-- Format values, resolved and formatted as the talent builder does
-- (talent_layout_parser.lua). Damage-profile lookups need a damage
-- calculation and are left out.
local function num_decimals(value)
	local only_decimals = value - math.floor(value)
	local digit_10_v = only_decimals * 10
	local has_digit_10 = digit_10_v > 1
	only_decimals = digit_10_v - math.floor(digit_10_v)
	local has_digit_100 = only_decimals * 10 > 1
	return has_digit_100 and 2 or has_digit_10 and 1 or 0
end

local function format_number(value, config, scale)
	if config.value_manipulation then
		value = config.value_manipulation(value)
	elseif scale then
		value = value * scale
	end
	local decimals = config.num_decimals or num_decimals(value)
	return string.format(decimals > 0 and string.format("%%.%df", decimals) or "%d", value)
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

local function format_values(defs)
	if not is_table(defs) then
		return nil
	end
	local out = {}
	for key, config in pairs(defs) do
		if is_table(config) then
			local value = config.value
			local find = config.find_value
			if is_table(find) then
				if find.find_value_type == "buff_template" then
					local base = BuffTemplates[find.buff_template_name]
					if find.tier and is_table(base) then
						base = base.talent_overrides and base.talent_overrides[1]
					end
					value = value_from_path(base, find.path)
				else
					value = nil
				end
			end
			local entry = { format = config.format_type }
			local ok, text = true, nil
			if config.format_type == "loc_string" then
				entry.loc = value
			elseif type(value) == "number" then
				if config.format_type == "percentage" then
					ok, text = pcall(format_number, value, config, 100)
					text = ok and text .. "%" or nil
				elseif config.format_type == "number" then
					ok, text = pcall(format_number, value, config)
				else
					text = tostring(value)
				end
			elseif type(value) == "string" then
				text = value
			end
			if text then
				entry.text = (config.prefix or "") .. text .. (config.suffix or "")
			elseif entry.loc == nil then
				entry.unresolved = find and find.find_value_type or "value"
			end
			out[key] = entry
		end
	end
	return out
end

local function as_list(v)
	if type(v) == "string" then
		return { v }
	elseif is_table(v) then
		return v
	end
	return {}
end

local function special_rules(talent)
	local rules = {}
	for _, key in ipairs({ "special_rule", "coherency" }) do
		local v = talent[key]
		if is_table(v) then
			for _, name in ipairs(as_list(v.special_rule_name)) do
				rules[#rules + 1] = name
			end
		end
	end
	return rules
end

local MAX_LINK_DEPTH = 3
local used_buffs = {}

-- Every buff a talent reaches, with the way it was reached.
local function talent_buffs(talent_name, talent)
	local found, order = {}, {}
	-- direct: the talent gives this buff itself (passive, coherency or its
	-- related_talents). Other links skip a buff that lists other talents in
	-- related_talents: shared buffs (veteran_buffs_after_combat_ability) name
	-- the buffs of every talent they serve, and a keystone's modifiers name
	-- the keystone's own buffs.
	-- gate: for a link that ties the talent to part of the buff, which fields
	-- (true) or stats ({ [stat] = true }) are the talent's. A buff reached
	-- again gets the union of the gates, and none (all of it) if a link has
	-- none.
	local function add(name, via, depth, direct, gate)
		local template = BuffTemplates[name]
		if not is_table(template) then
			return
		end
		local entry = found[name]
		if entry then
			if entry.gate and not gate then
				entry.gate = nil
			elseif entry.gate then
				for field, stats in pairs(gate) do
					local have = entry.gate[field]
					if stats == true or have == nil then
						entry.gate[field] = stats
					elseif have ~= true then
						for stat in pairs(stats) do
							have[stat] = true
						end
					end
				end
			end
			return
		end
		if not direct and is_table(template.related_talents) then
			local listed = false
			for _, talent in ipairs(template.related_talents) do
				listed = listed or talent == talent_name
			end
			if not listed then
				return
			end
		end
		entry = { name = name, via = via, depth = depth, gate = gate }
		found[name] = entry
		order[#order + 1] = entry
	end

	for _, source in ipairs({ "passive", "coherency" }) do
		if is_table(talent[source]) then
			for _, name in ipairs(as_list(talent[source].buff_template_name)) do
				add(name, source, 0, true)
			end
		end
	end
	local named = {}
	collect_names(talent, named, 6)
	for _, name in ipairs(sorted_keys(named)) do
		add(name, "talent", 0)
	end
	for _, name in ipairs(related_buffs[talent_name] or {}) do
		add(name, "related_talents", 0, true)
	end

	local i = 1
	while i <= #order do
		local entry = order[i]
		if entry.depth < MAX_LINK_DEPTH then
			local linked = {}
			collect_names(BuffTemplates[entry.name], linked, 4)
			for _, name in ipairs(sorted_keys(linked)) do
				add(name, entry.name, entry.depth + 1)
			end
		end
		i = i + 1
	end

	-- Buffs the description quotes. A talent that works through a special
	-- rule (veteran_improved_tag_more_damage upgrades the tag debuff) is
	-- often tied to its buff only here. The gate is the stats quoted: a
	-- keystone's modifier quotes the one value it changes, and the rest of
	-- the keystone's buff is not the modifier's. Not followed further.
	local quoted, quoted_order = {}, {}
	for _, key in ipairs(sorted_keys(is_table(talent.format_values) and talent.format_values or {})) do
		local config = talent.format_values[key]
		local find = is_table(config) and config.find_value
		if is_table(find) and find.find_value_type == "buff_template" and type(find.buff_template_name) == "string" then
			local name, path = find.buff_template_name, find.path
			if quoted[name] == nil then
				quoted[name] = {}
				quoted_order[#quoted_order + 1] = name
			end
			if is_table(path) and #path == 2 and type(path[1]) == "string" and type(path[2]) == "string" then
				quoted[name][path[1]] = quoted[name][path[1]] or {}
				quoted[name][path[1]][path[2]] = true
			end
		end
	end
	-- The talent's own description quoting a buff ties them, whatever the
	-- buff's related_talents say.
	for _, name in ipairs(quoted_order) do
		add(name, "description", MAX_LINK_DEPTH, true, quoted[name])
	end

	-- Buffs that check one of the talent's special rules (whatever their
	-- related_talents say: the rule ties them). The gate is what the rule turns
	-- on (rule_gates). Not followed further.
	for _, rule in ipairs(special_rules(talent)) do
		for _, name in ipairs(rule_buffs[rule] or {}) do
			local gates = rule_gates(BuffTemplates[name])
			add(name, "special_rule:" .. rule, MAX_LINK_DEPTH, true, gates and gates[rule] or {})
		end
	end

	local has_rule = {}
	for _, rule in ipairs(special_rules(talent)) do
		has_rule[rule] = true
	end

	local out = {}
	for _, entry in ipairs(order) do
		used_buffs[entry.name] = true
		-- What only rules the talent lacks turn on is not its part, unless a
		-- gate says which part is.
		local without
		if not entry.gate then
			for rule, fields in pairs(rule_gates(BuffTemplates[entry.name]) or {}) do
				if not has_rule[rule] then
					without = without or {}
					for field, stats in pairs(fields) do
						if stats == true or without[field] == true then
							without[field] = true
						else
							without[field] = without[field] or {}
							for stat in pairs(stats) do
								without[field][stat] = true
							end
						end
					end
				end
			end
		end
		local max_stacks
		for rule in pairs(has_rule) do
			max_stacks = max_stacks or (RULE_MAX_STACKS[rule] or {})[entry.name]
		end
		out[#out + 1] =
			{ name = entry.name, via = entry.via, gate = entry.gate, without = without, max_stacks = max_stacks }
	end
	return out
end


local archetypes = {}
for _, archetype in ipairs(sorted_keys(ArchetypeTalents)) do
	if archetype ~= "none" then
		local ok, tree = pcall(require, "scripts/ui/views/talent_builder_view/layouts/" .. archetype .. "_tree")
		assert(ok and is_table(tree), "no talent tree for " .. archetype)
		local talents = ArchetypeTalents[archetype]

		local nodes, on_tree = {}, {}
		for _, node in ipairs(tree.nodes) do
			if type(node.talent) == "string" and node.talent ~= "not_selected" then
				nodes[#nodes + 1] = {
					id = node.widget_name,
					talent = node.talent,
					type = node.type,
					cost = node.cost,
					max_points = node.max_points,
					x = node.x,
					y = node.y,
					parents = node.parents or {},
				}
				on_tree[node.talent] = true
			end
		end

		local out = {}
		for _, name in ipairs(sorted_keys(on_tree)) do
			local talent = talents[name]
			if is_table(talent) then
				out[name] = {
					display_name = talent.display_name,
					description = talent.description,
					icon = talent.icon,
					format_values = format_values(talent.format_values),
					special_rules = special_rules(talent),
					buffs = talent_buffs(name, talent),
				}
			end
		end
		archetypes[archetype] = { nodes = nodes, talents = out }
	end
end

local buffs = {}
for name in pairs(used_buffs) do
	buffs[name] = dump_buff(name, BuffTemplates[name])
end

local BuffSettings = require(BUFF_SETTINGS)

io.write(encode({
	archetypes = archetypes,
	buffs = buffs,
	stat_buff_types = BuffSettings.stat_buff_types,
}))
