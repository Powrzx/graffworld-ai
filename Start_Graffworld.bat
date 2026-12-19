@echo off
setlocal
set "APP_DIR=%~dp0"
set "PORT=8765"
set "PORT_LISTENING="
for /f "tokens=5" %%P in ('netstat -ano -p tcp ^| findstr /R /C:":%PORT% .*LISTENING"') do set "PORT_LISTENING=1"

if not defined PORT_LISTENING (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $app=$env:APP_DIR.TrimEnd('\'); $launcher=Get-Command py -ErrorAction SilentlyContinue; if($launcher){$pythonPath=(& $launcher.Source -3 -c 'import sys; print(sys.executable)' 2>$null | Select-Object -First 1).Trim(); if($LASTEXITCODE -ne 0 -or -not(Test-Path -LiteralPath $pythonPath)){exit 2}} else {$python=Get-Command python -ErrorAction SilentlyContinue; if(-not $python){exit 2}; $pythonPath=$python.Source}; $serverArgs='server.py --host 0.0.0.0 --port 8765'; $server=Start-Process -FilePath $pythonPath -ArgumentList $serverArgs -WorkingDirectory $app -WindowStyle Minimized -PassThru; Set-Content -LiteralPath (Join-Path $env:TEMP 'Graffworld-http-8765.pid') -Value $server.Id -Encoding ascii"
  if errorlevel 1 (
    echo Could not start the Graffworld server. Python 3 may be unavailable.
    timeout /t 3 /nobreak >nul
    exit /b 1
  )
)

timeout /t 1 /nobreak >nul
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$rule=Get-NetFirewallRule -DisplayName 'Graffworld 8765' -ErrorAction SilentlyContinue; if(-not $rule){Start-Process -FilePath netsh.exe -ArgumentList 'advfirewall','firewall','add','rule','name=Graffworld 8765','dir=in','action=allow','protocol=TCP','localport=8765','profile=private' -Verb RunAs -Wait}"
if exist "%APP_DIR%tools\iPhone_Link.txt" (
  for /f "usebackq delims=" %%I in ("%APP_DIR%tools\iPhone_Link.txt") do echo iPhone URL: %%I
) else (
  echo iPhone URL: server link file unavailable. Check http://127.0.0.1:%PORT%/api/network-info
)
set "URL=http://127.0.0.1:%PORT%/index.html"
if exist "%LOCALAPPDATA%\Programs\Opera\launcher.exe" (
  start "" "%LOCALAPPDATA%\Programs\Opera\launcher.exe" "%URL%"
) else if exist "%LOCALAPPDATA%\Programs\Opera GX\launcher.exe" (
  start "" "%LOCALAPPDATA%\Programs\Opera GX\launcher.exe" "%URL%"
) else if exist "%ProgramFiles%\Opera\launcher.exe" (
  start "" "%ProgramFiles%\Opera\launcher.exe" "%URL%"
) else if exist "%ProgramFiles%\Opera GX\launcher.exe" (
  start "" "%ProgramFiles%\Opera GX\launcher.exe" "%URL%"
) else if exist "%ProgramFiles(x86)%\Opera\launcher.exe" (
  start "" "%ProgramFiles(x86)%\Opera\launcher.exe" "%URL%"
) else (
  start "" "%URL%"
)
endlocal
