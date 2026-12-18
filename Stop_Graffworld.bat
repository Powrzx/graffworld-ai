@echo off
setlocal
set "APP_DIR=%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $pidFile=Join-Path $env:TEMP 'Graffworld-http-8765.pid'; $app=$env:APP_DIR.TrimEnd('\'); $serverIds=@(); if(Test-Path -LiteralPath $pidFile){$pidText=(Get-Content -LiteralPath $pidFile -Raw).Trim(); $parsedId=0; if([int]::TryParse($pidText,[ref]$parsedId)){$serverIds+= $parsedId}}; $serverIds+=@(Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess); $stopped=$false; foreach($serverId in ($serverIds | Sort-Object -Unique)){$process=Get-CimInstance Win32_Process -Filter ('ProcessId='+$serverId) -ErrorAction SilentlyContinue; $owned=$process -and $process.CommandLine -match '(?i)server\.py\s+--host\s+0\.0\.0\.0\s+--port\s+8765(?:\s|$)' -and $process.CommandLine.Contains($app); if($owned){Stop-Process -Id $serverId -ErrorAction Stop; Wait-Process -Id $serverId -Timeout 5 -ErrorAction SilentlyContinue; $stopped=$true}}; if(Test-Path -LiteralPath $pidFile){Remove-Item -LiteralPath $pidFile -Force}; if($stopped){Write-Host 'Graffworld server stopped.'}else{Write-Host 'No matching Graffworld Python server was found; other port-8765 processes were left untouched.'}"
if errorlevel 1 (
  echo Could not stop the recorded Graffworld server.
  exit /b 1
)
endlocal
