# Jungle Park: packs the object pictures in assets\Objects\<topic>\ into js\objectpics.js.
# The whiteboard game shows them on the board (part of the 3D world), and a game opened
# straight from the folder (file://) can't use picture files there. A picture written into
# a script is fine, so this copies every picture into js\objectpics.js.
# Each folder is one topic (weather, jobs, planets, ...); each picture's file name is its name
# (an underscore is a space: bell_pepper.jpg -> "bell pepper").
# Run it after adding, removing or changing a picture: double-click update_objects.bat.
# A new topic folder also needs a line in js\config.js -> board.topics (its title and how to say it).
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Join-Path $here '..\assets\Objects'
$out  = Join-Path $here '..\js\objectpics.js'
$types = @{ '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.png' = 'image/png'; '.gif' = 'image/gif'; '.webp' = 'image/webp' }
$nl = "`r`n"
$blocks = New-Object System.Collections.Generic.List[string]
$count = 0
Get-ChildItem -LiteralPath $root -Directory | Sort-Object Name | ForEach-Object {
  $topic = ($_.Name.ToLower() -replace "[^a-z0-9_-]", '')
  if (-not $topic -or $topic.StartsWith('_')) { return }
  $lines = New-Object System.Collections.Generic.List[string]
  Get-ChildItem -LiteralPath $_.FullName -File | Sort-Object Name | ForEach-Object {
    $ext = $_.Extension.ToLower()
    if (-not $types.ContainsKey($ext)) { return }
    $name = (($_.BaseName.ToLower() -replace '_', ' ') -replace "[^a-z0-9 '-]", '').Trim()
    if (-not $name) { return }
    $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($_.FullName))
    $lines.Add("    '" + ($name -replace "'", "\'") + "': 'data:" + $types[$ext] + ";base64," + $b64 + "',")
    $script:count++
  }
  if ($lines.Count) { $blocks.Add("  '" + $topic + "': {" + $nl + ($lines -join $nl) + $nl + "  },") }
}
$text = "/* Jungle Park: the whiteboard pictures from assets\Objects\<topic>\, made by tools\update_objects.bat." + $nl +
        "   Don't edit by hand: add or change a picture there and run that again. */" + $nl +
        "window.JP = window.JP || {};" + $nl + "JP.OBJECT_PICS = {" + $nl + ($blocks -join $nl) + $nl + "};" + $nl
[IO.File]::WriteAllText($out, $text, (New-Object System.Text.UTF8Encoding $false))
Write-Host ("Done: " + $count + " pictures in " + $blocks.Count + " topics packed into js\objectpics.js")
