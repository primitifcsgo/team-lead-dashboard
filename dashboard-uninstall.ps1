$taskName = 'DashboardServer'
if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
  Write-Host "Task '$taskName' odebran." -ForegroundColor Green
} else {
  Write-Host "Task '$taskName' neexistuje." -ForegroundColor Yellow
}
# Kill any running server on 5173
try {
  Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue |
    ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
  Write-Host "Server na :5173 ukoncen." -ForegroundColor Green
} catch {}
pause
