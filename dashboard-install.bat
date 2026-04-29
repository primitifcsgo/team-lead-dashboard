@echo off
title Dashboard Auto-Start Setup
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0dashboard-install.ps1"
