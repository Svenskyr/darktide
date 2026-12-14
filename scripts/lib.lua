-- Shared loader for the dump scripts (enemies.lua, weapons.lua): evaluates
-- modules from a Darktide-Source-Code checkout without the engine, and writes
-- Lua values as JSON.
--
--   local lib = dofile(script_dir .. "lib.lua")
--   lib.init(root, is_real)
--
-- Modules for which is_real(path) is true are loaded from the source. Every
-- other require (engine code, animation, sound, UI) returns a stub that soaks
-- up any use: it can be indexed, called, concatenated, compared and combined
-- with numbers.

local lib = {}

local stub_mt = {}
local function stub()
	return setmetatable({}, stub_mt)
end
stub_mt.__index = function()
	return stub()
end
stub_mt.__call = stub
stub_mt.__concat = stub
stub_mt.__add, stub_mt.__sub, stub_mt.__mul, stub_mt.__div, stub_mt.__mod, stub_mt.__pow = stub, stub, stub, stub, stub, stub
stub_mt.__unm = stub
stub_mt.__lt = function()
	return false
end
stub_mt.__le = stub_mt.__lt
local function is_stub(v)
	return getmetatable(v) == stub_mt
end
lib.stub, lib.is_stub = stub, is_stub

-- Engine globals the source uses. The table and math helpers are real, as
-- templates are built with them (table.clone, then changed).

function settings(_, t)
	return t
end
function strict_table(t)
	return t or {}
end

local function clone(t)
	if type(t) ~= "table" or is_stub(t) then
		return t
	end
	local out = {}
	for k, v in pairs(t) do
		out[k] = clone(v)
	end
	return setmetatable(out, getmetatable(t))
end

local real_table = {
	clone = clone,
	clone_instance = clone,
	shallow_copy = function(t)
		local out = {}
		for k, v in pairs(t) do
			out[k] = v
		end
		return out
	end,
	enum = function(...)
		local t = {}
		for _, v in ipairs({ ... }) do
			t[v] = v
		end
		return t
	end,
	find = function(t, value)
		for k, v in pairs(t) do
			if v == value then
				return k
			end
		end
		return nil
	end,
	contains = function(t, value)
		for _, v in pairs(t) do
			if v == value then
				return true
			end
		end
		return false
	end,
	size = function(t)
		local n = 0
		for _ in pairs(t) do
			n = n + 1
		end
		return n
	end,
	is_empty = function(t)
		return next(t) == nil
	end,
	clear = function(t)
		for k in pairs(t) do
			t[k] = nil
		end
	end,
	keys = function(t)
		local out = {}
		for k in pairs(t) do
			out[#out + 1] = k
		end
		return out
	end,
	merge = function(dest, source)
		for k, v in pairs(source) do
			dest[k] = v
		end
		return dest
	end,
	add_missing = function(dest, source)
		for k, v in pairs(source) do
			if dest[k] == nil then
				dest[k] = v
			end
		end
		return dest
	end,
	append = function(dest, source)
		for i = 1, #source do
			dest[#dest + 1] = source[i]
		end
		return dest
	end,
}
local function merge_recursive(dest, source)
	for k, v in pairs(source) do
		if type(v) == "table" and type(dest[k]) == "table" then
			merge_recursive(dest[k], v)
		else
			dest[k] = v
		end
	end
	return dest
end
real_table.merge_recursive = merge_recursive
-- index_lookup_table("a", "b") gives { "a", "b", a = 1, b = 2 }.
real_table.index_lookup_table = function(...)
	local t = {}
	for i, v in ipairs({ ... }) do
		t[i] = v
		t[v] = i
	end
	return t
end
real_table.enum_from_array = function(a)
	return real_table.enum(unpack(a))
end
real_table.add_missing_recursive = function(dest, source)
	for k, v in pairs(source) do
		if dest[k] == nil then
			dest[k] = clone(v)
		elseif type(v) == "table" and type(dest[k]) == "table" then
			real_table.add_missing_recursive(dest[k], v)
		end
	end
	return dest
end
for k, v in pairs(real_table) do
	table[k] = v
end
-- Other table helpers (set_readonly, make_unique, ...) pass their table through.
setmetatable(table, {
	__index = function()
		return function(t)
			return t
		end
	end,
})

-- LuaJIT randomises string hashing, so pairs() order changes from run to run.
-- Some of the game's setup takes the first match in pairs() order (such as
-- the attack chains in weapon_templates.lua), so iterate in sorted key order
-- to make every run give the same result.
local raw_pairs = pairs
local type_rank = { number = 1, string = 2, boolean = 3 }
local function key_less(a, b)
	local ta, tb = type(a), type(b)
	if ta ~= tb then
		return (type_rank[ta] or 4) < (type_rank[tb] or 4)
	elseif ta == "number" or ta == "string" then
		return a < b
	end
	return tostring(a) < tostring(b)
end
function pairs(t)
	local keys = {}
	for k in raw_pairs(t) do
		keys[#keys + 1] = k
	end
	table.sort(keys, key_less)
	local i = 0
	return function()
		i = i + 1
		local k = keys[i]
		if k ~= nil then
			return k, t[k]
		end
	end, t, nil
end
upairs = pairs

math.degrees_to_radians = math.rad
math.lerp = function(a, b, t)
	return a + (b - a) * t
end
math.clamp = function(v, lo, hi)
	return math.max(lo, math.min(hi, v))
end
-- As foundation/utilities/math.lua: halves round away from zero.
math.round = function(v)
	if v >= 0 then
		return math.floor(v + 0.5)
	end
	return math.ceil(v - 0.5)
end
math.round_with_precision = function(v, precision)
	local mul = 10 ^ (precision or 0)
	if v >= 0 then
		return math.floor(v * mul + 0.5) / mul
	end
	return math.ceil(v * mul - 0.5) / mul
end
math.clamp01 = function(v)
	return math.clamp(v, 0, 1)
end
-- As foundation/utilities/math.lua.
math.sign = function(x)
	if x > 0 then
		return 1
	elseif x < 0 then
		return -1
	end
	return 0
end
setmetatable(math, {
	__index = function()
		return stub
	end,
})

Script = setmetatable({
	new_array = function()
		return {}
	end,
	new_map = function()
		return {}
	end,
}, { __index = function()
	return stub
end })

setmetatable(_G, {
	__index = function()
		return stub()
	end,
})

local root, is_real

function lib.read_source(path)
	local f = assert(io.open(root .. "/" .. path .. ".lua", "rb"))
	local src = f:read("*a")
	f:close()
	return (src:gsub("^\239\187\191", ""))
end

-- Functions to change a module's source before it loads, by path.
lib.patches = {}

local loaded = {}
function require(path)
	if loaded[path] == nil then
		if is_real(path) then
			local src = lib.read_source(path)
			if lib.patches[path] then
				src = lib.patches[path](src)
			end
			loaded[path] = assert(loadstring(src, "@" .. path))()
		else
			loaded[path] = stub()
		end
	end
	return loaded[path]
end

function lib.init(source_root, real)
	root, is_real = source_root, real
end

-- buff_settings adds damage_vs_<breed> and damage_taken_by_<breed>_multiplier
-- stats for every minion breed, from BreedQueries, which needs the engine.
-- Patch in the breed names from the breed files instead. Call after
-- lib.init; the caller should stub scripts/settings/breed/breeds. Returns
-- buff_settings' path.
lib.BUFF_SETTINGS = "scripts/settings/buff/buff_settings"
function lib.patch_buff_settings_breeds()
	local breed_names = {}
	for path in lib.read_source("scripts/settings/breed/breeds"):gmatch('_create_breed_entry%("([^"]+)"%)') do
		-- A variant (chaos_hound_mutator) keeps its base's breed_name and sets
		-- its own name in the breed data.
		local src = lib.read_source(path)
		local name = src:match('\n\tname = "([^"]+)"') or src:match('local breed_name = "([^"]+)"')
		if name then
			breed_names[#breed_names + 1] = string.format("[%q] = true", name)
		end
	end
	lib.patches[lib.BUFF_SETTINGS] = function(src)
		local patched, n = src:gsub(
			"BreedQueries%.minion_breeds_by_name%(%)",
			"{" .. table.concat(breed_names, ",") .. "}"
		)
		assert(n == 1, "buff_settings.lua no longer calls BreedQueries.minion_breeds_by_name()")
		return patched
	end
	return lib.BUFF_SETTINGS
end

-- JSON output. Stubs and functions become null; tables with only 1..n keys
-- become arrays. names maps a table to a string to write in its place, so
-- shared tables (such as damage profiles) can be written once and referenced
-- by name.
function lib.encode(v, names)
	local t = type(v)
	if v == nil or is_stub(v) or t == "function" then
		return "null"
	elseif t == "boolean" then
		return tostring(v)
	elseif t == "number" then
		if v ~= v or v == math.huge or v == -math.huge then
			return "null"
		end
		return string.format("%.14g", v)
	elseif t == "string" then
		return '"' .. v:gsub('[%c"\\]', function(c)
			return string.format("\\u%04x", c:byte())
		end) .. '"'
	elseif t ~= "table" then
		return "null"
	end
	if names and names[v] then
		return lib.encode(names[v])
	end
	local n = #v
	local count = 0
	for k in pairs(v) do
		if type(k) == "string" or type(k) == "number" then
			count = count + 1
		end
	end
	local out = {}
	if count == n and n > 0 then
		for i = 1, n do
			out[i] = lib.encode(v[i], names)
		end
		return "[" .. table.concat(out, ",") .. "]"
	end
	local keys = {}
	for k in pairs(v) do
		if type(k) == "string" or type(k) == "number" then
			keys[#keys + 1] = tostring(k)
		end
	end
	table.sort(keys)
	for _, k in ipairs(keys) do
		local val = v[k]
		if val == nil then
			val = v[tonumber(k)]
		end
		out[#out + 1] = lib.encode(k) .. ":" .. lib.encode(val, names)
	end
	return "{" .. table.concat(out, ",") .. "}"
end

return lib
