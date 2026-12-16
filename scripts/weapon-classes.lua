-- Loads the weapons each class unlocks by level from a Darktide-Source-Code
-- checkout and prints them as JSON for scripts/weapon-classes.ts, which runs
-- it with LuaJIT: { <class>: [items unlocked at level 1, at level 2, ...] }.

local root = assert(arg[1], "usage: luajit weapon-classes.lua <Darktide-Source-Code dir>")

local lib = dofile(arg[0]:gsub("[^/\\]*$", "") .. "lib.lua")

lib.init(root, function(path)
	return path:find("^scripts/settings/weapon_unlock/") ~= nil
end)

io.write(lib.encode(require("scripts/settings/weapon_unlock/weapon_unlock_settings")))
