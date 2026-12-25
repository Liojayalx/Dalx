# Reduce Visual Effects

## Overview
- **ID/URL**: `reduce-visual-effects`
- **Description**: Turns off transparency and window animations so older PCs feel quicker




!!! note 
    This tweak was added in 2.27.0, Sparkle 2.27.0+ is required.
  
## Details

- Turns off transparency, taskbar animations and the minimize and maximize animation. Takes full effect after you sign in again.





## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

$theme = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"
if (-not (Test-Path $theme)) { New-Item -Path $theme -Force | Out-Null }
Set-ItemProperty -Path $theme -Name "EnableTransparency" -Type DWord -Value 0

$advanced = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced"
if (-not (Test-Path $advanced)) { New-Item -Path $advanced -Force | Out-Null }
Set-ItemProperty -Path $advanced -Name "TaskbarAnimations" -Type DWord -Value 0

$metrics = "HKCU:\Control Panel\Desktop\WindowMetrics"
if (-not (Test-Path $metrics)) { New-Item -Path $metrics -Force | Out-Null }
Set-ItemProperty -Path $metrics -Name "MinAnimate" -Type String -Value "0"

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

$theme = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"
if (-not (Test-Path $theme)) { New-Item -Path $theme -Force | Out-Null }
Set-ItemProperty -Path $theme -Name "EnableTransparency" -Type DWord -Value 1

$advanced = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced"
if (-not (Test-Path $advanced)) { New-Item -Path $advanced -Force | Out-Null }
Set-ItemProperty -Path $advanced -Name "TaskbarAnimations" -Type DWord -Value 1

$metrics = "HKCU:\Control Panel\Desktop\WindowMetrics"
if (-not (Test-Path $metrics)) { New-Item -Path $metrics -Force | Out-Null }
Set-ItemProperty -Path $metrics -Name "MinAnimate" -Type String -Value "1"

```
