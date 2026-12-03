@echo off
rem Jungle Park: double-click this after adding a flag picture to assets\FLAGS (it packs them into js\flagpics.js).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0update_flags.ps1"
pause
