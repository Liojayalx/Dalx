$ErrorActionPreference = "Stop"

$dvr = "HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR"
if (-not (Test-Path $dvr)) { New-Item -Path $dvr -Force | Out-Null }
Set-ItemProperty -Path $dvr -Name "AppCaptureEnabled" -Type DWord -Value 0

$store = "HKCU:\System\GameConfigStore"
if (-not (Test-Path $store)) { New-Item -Path $store -Force | Out-Null }
Set-ItemProperty -Path $store -Name "GameDVR_Enabled" -Type DWord -Value 0
