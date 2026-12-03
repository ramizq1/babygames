# Jungle Park: packs the flag pictures in assets\FLAGS into js\flagpics.js.
# The game is opened straight from the folder (file://), and there the browser won't let
# a picture file become part of the 3D world (the flag on the pole). A picture written
# into a script is fine, so this copies every flag into js\flagpics.js.
# Run it after adding or changing a flag: double-click update_flags.bat (next to this file).
# A new flag needs a name too: js\config.js -> flags.names (e.g.  fi: 'Finland').
$ErrorActionPreference = 'Stop'
$here  = Split-Path -Parent $MyInvocation.MyCommand.Path
$flags = Join-Path $here '..\assets\FLAGS'
$out   = Join-Path $here '..\js\flagpics.js'
$types = @{ '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.png' = 'image/png'; '.gif' = 'image/gif'; '.webp' = 'image/webp' }
$lines = New-Object System.Collections.Generic.List[string]
Get-ChildItem -LiteralPath $flags -File | Sort-Object Name | ForEach-Object {
  $ext = $_.Extension.ToLower()
  if (-not $types.ContainsKey($ext)) { return }
  $code = ($_.BaseName.ToLower() -replace "[^a-z0-9_-]", '')
  if (-not $code) { return }
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($_.FullName))
  $lines.Add("  '" + $code + "': 'data:" + $types[$ext] + ";base64," + $b64 + "',")
}
$nl = "`r`n"
$text = "/* Jungle Park: the flag pictures from assets\FLAGS, made by tools\update_flags.bat." + $nl +
        "   Don't edit by hand: add or change a picture in assets\FLAGS and run that again. */" + $nl +
        "window.JP = window.JP || {};" + $nl + "JP.FLAG_PICS = {" + $nl + ($lines -join $nl) + $nl + "};" + $nl
[IO.File]::WriteAllText($out, $text, (New-Object System.Text.UTF8Encoding $false))
Write-Host ("Done: " + $lines.Count + " flags packed into js\flagpics.js")
