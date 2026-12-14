-- What each weapon stat does, as the game's inventory shows it when you hover
-- a stat bar: a port of the bar_breakdown part of WeaponStats.init
-- (scripts/utilities/weapon_stats.lua), run once per stat value sampled, and
-- printed as JSON for scripts/stat-breakdown.ts, which runs it with LuaJIT.
--
--   luajit stat-breakdown.lua <Darktide-Source-Code dir> [<folder>/<template> ...]
--
-- Extra arguments are templates the registry leaves out, as for weapons.lua.
--
-- Each line the game would show for a stat is written with its labels (loc
-- keys) and either the values at stat 0 and 100 (the game lerps between them)
-- or, for lines a group function works out (recoil, spread, sway, looped
-- reload), the value at every SAMPLES step.

local root = assert(arg[1], "usage: luajit stat-breakdown.lua <Darktide-Source-Code dir> [<folder>/<template> ...]")

local lib = dofile(arg[0]:gsub("[^/\\]*$", "") .. "lib.lua")
local encode, is_stub = lib.encode, lib.is_stub

local REAL = {
	["scripts/utilities/weapon_tweaks"] = true,
	["scripts/utilities/attack/hit_zone"] = true,
	["scripts/utilities/action/action"] = true,
	["scripts/extension_systems/weapon/utilities/weapon_tweak_templates"] = true,
	-- Builds the recoil templates' per-shot offsets.
	["scripts/utilities/recoil_template"] = true,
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

-- math.sign and math.radians_to_degrees aren't used here: display scaling is
-- left to the site.
local WeaponTemplates = require(REGISTRY)
local Action = require("scripts/utilities/action/action")
local WeaponTweakTemplates = require("scripts/extension_systems/weapon/utilities/weapon_tweak_templates")
local WeaponTweakTemplateSettings = require("scripts/settings/equipment/weapon_templates/weapon_tweak_template_settings")
local WeaponTweakStatsUIData = require("scripts/settings/equipment/weapon_tweak_stats_ui_data")
local template_types = WeaponTweakTemplateSettings.template_types
local WeaponTweakStatsUIDataGroups = WeaponTweakStatsUIData.groups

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

local EMPTY_TABLE = {}

-- DamageProfile.lerp_damage_profile_entry
local function lerp_damage_profile_entry(entry, lerp_value)
	return math.lerp(entry[1], entry[2], lerp_value)
end

-- weapon_stats.lua's local helpers, as they are there.
local function _resolve_stat_path(table_tree, path, start_idx, end_idx)
	local resolved_value = table_tree
	for ii = start_idx, end_idx do
		if not resolved_value then
			return nil
		end
		local current_path_segment = path[ii]
		if type(current_path_segment) == "table" then
			local min_range = math.min(current_path_segment[1], #resolved_value)
			local max_range = math.min(current_path_segment[2], #resolved_value)
			local sum = 0
			for sub_tree_idx = min_range, max_range do
				sum = sum + _resolve_stat_path(resolved_value[sub_tree_idx], path, ii + 1, end_idx)
			end
			return sum / (max_range - min_range + 1)
		else
			resolved_value = resolved_value[current_path_segment]
		end
	end
	return resolved_value
end

local function _get_display_data_from_path(display_stats, stat_data)
	local resolved_table = display_stats
	for ii = 1, #stat_data - 1 do
		local path_name = stat_data[ii]
		if resolved_table._array_range then
			local array_range = resolved_table._array_range
			local path_index = tonumber(path_name)
			if path_index >= array_range[1] and path_index <= array_range[2] then
				resolved_table = array_range
			else
				return nil
			end
		else
			resolved_table = resolved_table[path_name]
			if not resolved_table then
				return nil
			end
		end
	end
	return resolved_table
end

local function _resolve_lerps(template_fn, weapon_template, target_name, stat_data, min, max, optional_template)
	local actions = weapon_template.actions
	local action = actions and actions[target_name]
	local resolved_min, resolved_max = 0, 0
	local has_action_but_no_damage_profile = false
	if action or optional_template then
		has_action_but_no_damage_profile = true
		local num_templates = optional_template and 1 or Action.num_damage_templates(action)
		for template_i = 1, num_templates do
			local profile = optional_template or template_fn(action, template_i)
			if type(profile) == "table" and not is_stub(profile) then
				local resolved_table = profile
				for ii = 1, #stat_data - 1 do
					resolved_table = resolved_table[stat_data[ii]]
					if not resolved_table then
						break
					end
				end
				if resolved_table then
					if type(resolved_table) == "table" then
						resolved_min = resolved_min + lerp_damage_profile_entry(resolved_table, min)
						resolved_max = resolved_max + lerp_damage_profile_entry(resolved_table, max)
					else
						resolved_min = resolved_min + resolved_table
						resolved_max = resolved_max + resolved_table
					end
				end
				has_action_but_no_damage_profile = false
			end
		end
	end
	if has_action_but_no_damage_profile then
		return nil, nil
	end
	return min and resolved_min or min, max and resolved_max or max
end
local function _resolve_damage_template_lerps(...)
	return _resolve_lerps(function(a, i)
		return (Action.damage_template(a, i))
	end, ...)
end
local function _resolve_explosion_template_lerps(...)
	return _resolve_lerps(function(a, i)
		return (Action.explosion_template(a, i))
	end, ...)
end

-- The few fields of WeaponStats.calculate_stats the looped_reload group
-- reads: reload times before the reload speed stat's time_scale, and the
-- clip size. base_reload_start_time is total_time / scale * scale.
local function reload_stats(weapon_template, weapon_tweak_templates)
	local stats = {}
	for _, action in pairs(weapon_template.actions) do
		if action.kind == "reload_shotgun" then
			local refill = action.reload_settings.refill_amount
			if action.start_input then
				stats.base_reload_start_time, stats.reload_start_ammo_refill = action.total_time, refill
			else
				stats.base_reload_loop_time, stats.reload_loop_ammo_refill = action.total_time, refill
			end
		end
	end
	local ammo = weapon_tweak_templates[template_types.ammo][weapon_template.ammo_template or "none"]
	stats.ammo = ammo and ammo.ammunition_clips and ammo.ammunition_clips[1]
	return stats
end

-- A line of the breakdown: the game's entry, and for one that isn't a
-- group's, the values at stat 0 and 100 before normalize and rounding.
local function add_entry(entry, e)
	entry[#entry + 1] = e
end

-- WeaponStats.init's bar_breakdown for one stat at one value.
local function breakdown(weapon_template, weapon_tweak_templates, weapon_stats, bar_name, bar_lerp_value)
	local grouped_stats = {}
	local late_group_stats = {}
	local late_groups = {}
	local bar_stats_def = weapon_template.base_stats[bar_name] or EMPTY_TABLE
	local entry = {}

	for template_name, target in pairs(bar_stats_def) do
		if type(target) == "table" and rawget(template_types, template_name) then
			for target_name, target_data in pairs(target) do
				local display_data = target_data.display_data
				local display_stats = display_data and display_data.display_stats

				if display_stats then
					local all_basic_stats = display_stats.__all_basic_stats

					for stat_group_idx = 1, #target_data do
						local stat_group = target_data[stat_group_idx]

						for modified_stat_idx = 1, #stat_group do
							local stat_data = stat_group[modified_stat_idx]
							local stat_display_data = _get_display_data_from_path(display_stats, stat_data) or all_basic_stats and EMPTY_TABLE

							if stat_display_data then
								local ui_data = stat_display_data.use_override_only and stat_display_data or WeaponTweakTemplates.get_stat_ui_data(template_name, stat_data)

								if ui_data then
									local min, max
									local custom_range = stat_display_data.custom_range or ui_data.custom_range

									if custom_range then
										min = custom_range[1]
										max = custom_range[2]
									elseif template_name == template_types.damage then
										min, max = WeaponTweakTemplates.get_base_stats_lerp_values(stat_data)
										min, max = _resolve_damage_template_lerps(weapon_template, target_name, stat_data, min, max)
									elseif template_name == template_types.explosion then
										min, max = WeaponTweakTemplates.get_base_stats_lerp_values(stat_data)
										min, max = _resolve_explosion_template_lerps(weapon_template, target_name, stat_data, min, max)
									else
										local base_stats = WeaponTweakTemplates.get_base_stats(weapon_template, template_name, target_name)

										if base_stats then
											min, max = WeaponTweakTemplates.get_base_stats_values(base_stats, stat_data)
										end
									end

									if min and max then
										local raw_min, raw_max = min, max
										local current = math.lerp(min, max, bar_lerp_value)
										local normalize = stat_display_data.normalize == nil and ui_data.normalize or stat_display_data.normalize

										if normalize then
											max = 2 - min / max
											current = 2 - min / current
											min = 1
										end

										local group_key = stat_display_data.stat_group_key or ui_data.stat_group_key

										if group_key then
											local group_rule = stat_display_data.stat_group_rule or ui_data.stat_group_rule
											local grouped_stat = grouped_stats[group_key]

											if grouped_stat then
												if group_rule == "sum" then
													grouped_stat.min = grouped_stat.min + min
													grouped_stat.max = grouped_stat.max + max
													grouped_stat.current = grouped_stat.current + current
												elseif group_rule == "average" then
													grouped_stat.min = grouped_stat.min + min
													grouped_stat.max = grouped_stat.max + max
													grouped_stat.current = grouped_stat.current + current
													grouped_stat.count = grouped_stat.count + 1
												elseif group_rule == "min" then
													grouped_stat.min = math.min(grouped_stat.min, min)
													grouped_stat.max = math.min(grouped_stat.max, max)
													grouped_stat.current = math.min(grouped_stat.current, current)
												elseif group_rule == "max" then
													grouped_stat.min = math.max(grouped_stat.min, min)
													grouped_stat.max = math.max(grouped_stat.max, max)
													grouped_stat.current = math.max(grouped_stat.current, current)
												end
											else
												grouped_stat = { count = 1, min = min, max = max, current = current }
												grouped_stats[group_key] = grouped_stat

												if stat_display_data.store_for_late_resolve then
													late_group_stats[group_key] = grouped_stat
												end
											end
										elseif math.round_with_precision(min, 5) ~= math.round_with_precision(max, 5) then
											add_entry(entry, {
												group_type_data = display_data,
												type_data = ui_data,
												override_data = stat_display_data,
												min = min,
												max = max,
												value = current,
												lerp = { raw_min, raw_max },
												normalize = normalize or nil,
											})
										end
									end
								end
							end
						end
					end
				end

				local overrides = target_data.overrides

				if overrides and (template_name == template_types.damage or template_name == template_types.explosion) then
					for _, stat_override_data in pairs(overrides) do
						local override_display_data = stat_override_data.display_data
						local override_display_stats = override_display_data and override_display_data.display_stats

						if override_display_stats then
							local all_basic_stats = override_display_stats.__all_basic_stats

							for stat_group_idx = 1, #stat_override_data do
								local stat_group = stat_override_data[stat_group_idx]

								for modified_stat_idx = 1, #stat_group do
									local stat_data = stat_group[modified_stat_idx]
									local stat_display_data = _get_display_data_from_path(override_display_stats, stat_data) or all_basic_stats and EMPTY_TABLE

									if stat_display_data then
										local ui_data = WeaponTweakTemplates.get_stat_ui_data(template_name, stat_data)

										if ui_data then
											local damage_profile_path = override_display_data.damage_profile_path
											local from_weapon_template = damage_profile_path.from_weapon_template
											local actions = weapon_template.actions
											local action = actions and actions[target_name]
											local damage_profile = from_weapon_template and weapon_template or action

											for ii = 1, #damage_profile_path do
												damage_profile = damage_profile[damage_profile_path[ii]]

												if not damage_profile then
													break
												end
											end

											if damage_profile then
												local min, max

												if template_name == template_types.damage then
													min, max = WeaponTweakTemplates.get_base_stats_lerp_values(stat_data)
													min, max = _resolve_damage_template_lerps(weapon_template, target_name, stat_data, min, max, damage_profile)
												elseif template_name == template_types.explosion then
													min, max = WeaponTweakTemplates.get_base_stats_lerp_values(stat_data)
													min, max = _resolve_explosion_template_lerps(weapon_template, target_name, stat_data, min, max, damage_profile)
												end

												if math.round_with_precision(min, 5) ~= math.round_with_precision(max, 5) then
													add_entry(entry, {
														group_type_data = override_display_data,
														type_data = ui_data,
														override_data = stat_display_data,
														min = min,
														max = max,
														value = math.lerp(min, max, bar_lerp_value),
														lerp = { min, max },
													})
												end
											end
										end
									end
								end
							end
						end
					end
				end

				for _, grouped_stat in pairs(grouped_stats) do
					local count = grouped_stat.count

					grouped_stat.min = grouped_stat.min / count
					grouped_stat.max = grouped_stat.max / count
					grouped_stat.current = grouped_stat.current / count
				end

				local display_group_stats = display_data and display_data.display_group_stats

				if display_group_stats then
					local _, lerped_identifier = WeaponTweakTemplates.get_template_identifiers(weapon_template, template_name, target_name)

					for group_name, group_data in pairs(display_group_stats) do
						local group_description = WeaponTweakStatsUIDataGroups[group_name]

						if group_description then
							local extra_dependancies = group_description.extra_dependancies

							if extra_dependancies then
								for dependancy_key, dependancy_path in pairs(extra_dependancies) do
									if not grouped_stats[dependancy_key] then
										local resolved_table = weapon_tweak_templates[template_name][lerped_identifier]

										if resolved_table then
											local value = _resolve_stat_path(resolved_table, dependancy_path, 1, #dependancy_path)

											if value then
												grouped_stats[dependancy_key] = { min = value, max = value, current = value }
											end
										end
									end
								end
							end

							if group_data.resolve_late then
								late_groups[group_name] = group_data
							else
								local func = group_data.func or group_description.func
								local min, max, current = func(grouped_stats, weapon_stats)

								if math.round_with_precision(min, 5) ~= math.round_with_precision(max, 5) then
									add_entry(entry, {
										group_type_data = display_data,
										type_data = group_description.type_data,
										override_data = group_data.type_data or EMPTY_TABLE,
										min = min,
										max = max,
										value = current,
									})
								end
							end
						end
					end
				end

				table.clear(grouped_stats)
			end
		end
	end

	for group_name, group_data in pairs(late_groups) do
		local group_description = WeaponTweakStatsUIDataGroups[group_name]
		local func = group_data.func or group_description.func
		local min, max, current = func(late_group_stats, weapon_stats)

		if math.round_with_precision(min, 5) ~= math.round_with_precision(max, 5) then
			add_entry(entry, {
				group_type_data = EMPTY_TABLE,
				type_data = group_description.type_data,
				override_data = group_data.type_data or EMPTY_TABLE,
				min = min,
				max = max,
				value = current,
			})
		end
	end

	return entry
end

-- ViewElementWeaponInfo._scale_value_by_type, for _strip_redundant_stats.
local function scale_value_by_type(value, display_type)
	if display_type == "multiplier" then
		return (value - 1) * 100
	elseif display_type == "inverse_multiplier" then
		return (1 - 1 / value) * 100
	elseif display_type == "inverse_percentage" then
		return (1 / value - 1) * 100
	elseif display_type == "percentage" then
		return value * 100
	end
	return value
end

local ROUNDING = { [math.floor] = "floor", [math.ceil] = "ceil" }

-- A line as the site needs it: the loc keys and formatting
-- ViewElementWeaponInfo._get_stats_text uses, and its values.
local function line(e)
	local override, type_data, group = e.override_data or EMPTY_TABLE, e.type_data, e.group_type_data or EMPTY_TABLE
	return {
		groupPrefix = group.prefix,
		postfix = group.postfix,
		prefix = override.prefix or type_data.prefix,
		name = override.display_name or type_data.display_name,
		suffix = override.suffix or type_data.suffix,
		displayType = override.display_type or type_data.display_type,
		units = override.display_units or type_data.display_units,
		prefixUnits = override.prefix_display_units or type_data.prefix_display_units,
		signed = type_data.signed or nil,
		inverted = type_data.inverted or nil,
		rounding = type_data.rounding and ROUNDING[type_data.rounding],
		normalize = e.normalize,
		lerp = e.lerp,
	}
end

local SAMPLES = 20

local out = {}
for name, template in pairs(WeaponTemplates) do
	if type(template) == "table" and not is_stub(template) and type(template.base_stats) == "table" and template.__base_template_lookup then
		-- Templates resolved with no stat values (DEFAULT_STAT_TRAIT_VALUE), for
		-- the values groups read that the stat doesn't move.
		local lerp_values = WeaponTweakTemplates.calculate_lerp_values(template, {}, {}, {}, {})
		local tweak_templates = WeaponTweakTemplates.create(lerp_values, template)
		local weapon_stats = reload_stats(template, tweak_templates)
		local stats = {}
		for bar_name, def in pairs(template.base_stats) do
			if type(def) == "table" and not is_stub(def) then
				local runs = {}
				for i = 0, SAMPLES do
					runs[i] = breakdown(template, tweak_templates, weapon_stats, bar_name, i / SAMPLES)
				end
				local lines = {}
				for j, e in ipairs(runs[0]) do
					local display_type = (e.override_data or EMPTY_TABLE).display_type or e.type_data.display_type
					-- ViewElementWeaponInfo._strip_redundant_stats
					if scale_value_by_type(e.min, display_type) ~= 0 or scale_value_by_type(e.max, display_type) ~= 0 then
						local l = line(e)
						if not e.lerp then
							l.values = {}
							for i = 0, SAMPLES do
								local ei = runs[i][j]
								assert(ei and ei.type_data == e.type_data, "breakdown lines differ between stat values in " .. name)
								l.values[i + 1] = ei.value
							end
						end
						lines[#lines + 1] = l
					end
				end
				stats[bar_name] = { name = def.display_name, description = def.description, lines = lines }
			end
		end
		out[name] = stats
	end
end

io.write(encode(out))
