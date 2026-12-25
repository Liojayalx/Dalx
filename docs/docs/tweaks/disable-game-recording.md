# Disable Game Recording

## Overview
- **ID/URL**: `disable-game-recording`
- **Description**: Stops Windows from recording your games in the background, which can improve FPS on weaker PCs




!!! note 
    This tweak was added in 2.27.0, Sparkle 2.27.0+ is required.
  
## Details

- Turns off Game DVR capture by setting AppCaptureEnabled and GameDVR_Enabled to 0. Recording and screenshots from the Xbox Game Bar stop working until you undo it. Other recorders such as OBS are not affected.



!!! tip "Recommended"
    This tweak is recommended.


## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

$dvr = "HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR"
if (-not (Test-Path $dvr)) { New-Item -Path $dvr -Force | Out-Null }
Set-ItemProperty -Path $dvr -Name "AppCaptureEnabled" -Type DWord -Value 0

$store = "HKCU:\System\GameConfigStore"
if (-not (Test-Path $store)) { New-Item -Path $store -Force | Out-Null }
Set-ItemProperty -Path $store -Name "GameDVR_Enabled" -Type DWord -Value 0

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

$dvr = "HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR"
if (-not (Test-Path $dvr)) { New-Item -Path $dvr -Force | Out-Null }
Set-ItemProperty -Path $dvr -Name "AppCaptureEnabled" -Type DWord -Value 1

$store = "HKCU:\System\GameConfigStore"
if (-not (Test-Path $store)) { New-Item -Path $store -Force | Out-Null }
Set-ItemProperty -Path $store -Name "GameDVR_Enabled" -Type DWord -Value 1

```
