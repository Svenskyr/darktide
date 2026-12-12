-- Loads every archetype's talent tree layout, and the node sizes and line
-- colours the talent menu draws them with, from a Darktide-Source-Code
-- checkout, and prints them as JSON for scripts/talent-trees.ts (which runs it
-- with LuaJIT).

local root = assert(arg[1], "usage: luajit talent-trees.lua <Darktide-Source-Code dir>")

local lib = dofile(arg[0]:gsub("[^/\\]*$", "") .. "lib.lua")
local encode, is_stub = lib.encode, lib.is_stub

local SETTINGS = "scripts/ui/views/talent_builder_view/talent_builder_view_settings"
local LAYOUTS = "scripts/ui/views/talent_builder_view/layouts/"

lib.init(root, function(path)
	return path == SETTINGS or path:find("^" .. LAYOUTS) ~= nil
end)

local Settings = require(SETTINGS)

local function plain(t)
	return type(t) == "table" and not is_stub(t)
end

-- Node types to their size in layout units: a node's x, y is its top left.
local sizes = {}
for node_type, s in pairs(Settings.settings_by_node_type) do
	sizes[node_type] = { s.size[1], s.size[2] }
end

-- ARGB, as the game writes colours.
local colors = {}
for archetype, c in pairs(Settings.archetype_glow_colors) do
	colors[archetype] = {
		chosen = c.line_chosen.fill_color,
		chosen_glow = c.line_chosen.blur_color,
		available = c.line_available.fill_color,
	}
end

local trees = {}
for archetype in pairs(Settings.archetype_starting_talent_nodes_offset) do
	local layout = require(LAYOUTS .. archetype .. "_tree")
	assert(plain(layout), "no talent tree for " .. archetype)
	local nodes = {}
	for _, node in ipairs(layout.nodes) do
		local r = node.requirements or {}
		local choices
		if plain(node.choices) then
			choices = {}
			for i, c in ipairs(node.choices) do
				choices[i] = c.target_slot
			end
		end
		nodes[#nodes + 1] = {
			id = node.widget_name,
			talent = node.talent ~= "not_selected" and node.talent or nil,
			type = node.type,
			cost = node.cost,
			max_points = node.max_points,
			x = node.x,
			y = node.y,
			parents = node.parents or {},
			children = node.children or {},
			connector_offset = node.connector_offset,
			only_draw_connector_when_parent_chosen = node.only_draw_connector_when_parent_chosen or nil,
			target_slot = node.target_slot,
			choices = choices,
			exclusive_group = r.exclusive_group ~= "" and r.exclusive_group or nil,
			incompatible_talent = r.incompatible_talent ~= "" and r.incompatible_talent or nil,
			all_parents_chosen = r.all_parents_chosen or nil,
			children_unlock_points = r.children_unlock_points,
			min_points_spent = r.min_points_spent ~= 0 and r.min_points_spent or nil,
			min_points_spent_in_group = r.min_points_spent_in_group,
			group_name = node.group_name ~= "" and node.group_name or nil,
		}
	end
	trees[archetype] = {
		points = layout.node_points,
		background_height = layout.background_height,
		nodes = nodes,
	}
end

io.write(encode({ sizes = sizes, colors = colors, trees = trees }))
