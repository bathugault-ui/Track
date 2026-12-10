-- TrackPin_Sync.lua
-- Importe automatiquement les marqueurs TrackPin dans Reaper
-- Installation : Actions > Show action list > New action > Load ReaScript

local retval, input = reaper.GetUserInputs("TrackPin Sync", 1, "Token ou URL TrackPin :", "")
if not retval or input == "" then return end

-- Extrait uniquement le token si l'URL complète est collée
local token = input:match("([^/%?]+)$") or input
local base_url = input:match("^(https?://[^/]+)") or "http://localhost:3000"
local api_url = base_url .. "/api/markers/" .. token

local handle = io.popen('curl -s "' .. api_url .. '"')
if not handle then
  reaper.ShowMessageBox("Impossible d'exécuter curl.", "Erreur TrackPin", 0)
  return
end

local json = handle:read("*a")
handle:close()

if not json or json == "" or json:find('"error"') then
  reaper.ShowMessageBox("Projet introuvable. Vérifiez le lien ou le token.", "Erreur TrackPin", 0)
  return
end

reaper.Undo_BeginBlock()
local count = 0

for sec, author, cat, content in json:gmatch('"timestamp_sec":([%d%.]+).-"author_name":"(.-)".-"category":"(.-)".-"content":"(.-)"') do
  local pos = tonumber(sec)
  local label = "[" .. string.upper(cat) .. "] " .. author .. ": " .. content

  local color = reaper.ColorToNative(255, 77, 28) | 0x1000000 -- Orange Vermillon TrackPin
  if cat == "vocal" then color = reaper.ColorToNative(236, 72, 153) | 0x1000000 end
  if cat == "arrangement" then color = reaper.ColorToNative(59, 130, 246) | 0x1000000 end
  if cat == "approved" then color = reaper.ColorToNative(16, 185, 129) | 0x1000000 end

  reaper.AddProjectMarker2(0, false, pos, 0, label, -1, color)
  count = count + 1
end

reaper.Undo_EndBlock("Import marqueurs TrackPin", -1)
reaper.ShowMessageBox(count .. " marqueur(s) client importé(s) sur votre timeline !", "TrackPin Sync", 0)
