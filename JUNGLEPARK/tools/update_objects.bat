@echo off
rem Jungle Park: double-click this after adding, removing or changing a picture in assets\Objects\<topic> (it packs them into js\objectpics.js).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update_objects.ps1"
pause
