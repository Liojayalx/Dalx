# Enable Optimization For Windowed Games

## Overview
- **ID/URL**: `enable-optimization-for-windowed-games`
- **Description**: Enables Optimization For Windowed Games on windows





## Details

- Enables Optimization For Windowed Games on Windows





## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

$regPath = "HKCU:\Software\Microsoft\DirectX\UserGpuPreferences"
$keyName = "DirectXUserGlobalSettings"

if (-not (Test-Path $regPath)) { New-Item -Path $regPath -Force | Out-Null }

# The value also holds other settings (VRR, Auto HDR), so only replace ours
$current = (Get-ItemProperty -Path $regPath).$keyName -replace "SwapEffectUpgradeEnable=\d;?", ""
Set-ItemProperty -Path $regPath -Name $keyName -Value "${current}SwapEffectUpgradeEnable=1;"

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

$regPath = "HKCU:\Software\Microsoft\DirectX\UserGpuPreferences"
$keyName = "DirectXUserGlobalSettings"

if (-not (Test-Path $regPath)) { New-Item -Path $regPath -Force | Out-Null }

# The value also holds other settings (VRR, Auto HDR), so only replace ours
$current = (Get-ItemProperty -Path $regPath).$keyName -replace "SwapEffectUpgradeEnable=\d;?", ""
Set-ItemProperty -Path $regPath -Name $keyName -Value "${current}SwapEffectUpgradeEnable=0;"

```
