$ErrorActionPreference = "Stop"

$path = "HKCU:\Software\Microsoft\GameBar"
if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
Set-ItemProperty -Path $path -Name "AllowAutoGameMode" -Type DWord -Value 1
Set-ItemProperty -Path $path -Name "AutoGameModeEnabled" -Type DWord -Value 1
