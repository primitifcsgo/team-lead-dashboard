$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$vbsPath = Join-Path $scriptDir 'dashboard-server-hidden.vbs'
$taskName = 'DashboardServer'

Write-Host ""
Write-Host "=== Dashboard auto-start setup ===" -ForegroundColor Cyan
Write-Host ""

# 1) Verify VBS exists
if (-not (Test-Path $vbsPath)) {
  Write-Host "ERROR: $vbsPath nenalezen." -ForegroundColor Red
  pause; exit 1
}

# 2) Kill any existing node.exe running http-server on 5173 (optional cleanup)
try {
  Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
} catch {}

# 3) Create / replace Scheduled Task: run VBS at logon, hidden
$action  = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "`"$vbsPath`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -RestartInterval (New-TimeSpan -Minutes 1) `
  -RestartCount 3 `
  -ExecutionTimeLimit (New-TimeSpan -Hours 0)

if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
  Write-Host "Stary task smazan." -ForegroundColor Yellow
}
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings | Out-Null
Write-Host "OK: Scheduled Task '$taskName' registrovan." -ForegroundColor Green

# 4) Start it now
Start-ScheduledTask -TaskName $taskName
Start-Sleep -Seconds 3

# 5) Verify
$ok = $false
try {
  $r = Invoke-WebRequest -Uri 'http://localhost:5173/dashboard.html' -UseBasicParsing -TimeoutSec 5
  if ($r.StatusCode -eq 200) { $ok = $true }
} catch {}

Write-Host ""
if ($ok) {
  Write-Host "=================================================" -ForegroundColor Green
  Write-Host " Dashboard bezi na: http://localhost:5173/dashboard.html" -ForegroundColor Green
  Write-Host " Auto-start pri prihlaseni do Windows: ANO" -ForegroundColor Green
  Write-Host "=================================================" -ForegroundColor Green
} else {
  Write-Host "VAROVANI: Nepodarilo se overit server na :5173 behem 3s." -ForegroundColor Yellow
  Write-Host "Server se pravdepodobne jeste rozbiha (npx stahuje http-server)." -ForegroundColor Yellow
  Write-Host "Za minutu skus otevrit http://localhost:5173/dashboard.html v prohlizeci." -ForegroundColor Yellow
}
Write-Host ""
Write-Host "Pro odstraneni auto-startu spust: dashboard-uninstall.ps1" -ForegroundColor Gray
Write-Host ""
pause
