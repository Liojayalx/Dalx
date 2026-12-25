# Disable Suggested Apps

## Overview
- **ID/URL**: `disable-suggested-apps`
- **Description**: Stops Windows from installing apps you didn't ask for and showing ads in the Start menu




!!! note 
    This tweak was added in 2.27.0, Sparkle 2.27.0+ is required.
  
## Details

- Turns off silently installed apps, Start menu suggestions and Windows tips by setting their ContentDeliveryManager values to 0. Apps that are already installed stay.



!!! tip "Recommended"
    This tweak is recommended.


## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

$content = "HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager"
if (-not (Test-Path $content)) { New-Item -Path $content -Force | Out-Null }
Set-ItemProperty -Path $content -Name "SilentInstalledAppsEnabled" -Type DWord -Value 0
Set-ItemProperty -Path $content -Name "SystemPaneSuggestionsEnabled" -Type DWord -Value 0
Set-ItemProperty -Path $content -Name "SoftLandingEnabled" -Type DWord -Value 0
Set-ItemProperty -Path $content -Name "SubscribedContent-338388Enabled" -Type DWord -Value 0
Set-ItemProperty -Path $content -Name "SubscribedContent-338389Enabled" -Type DWord -Value 0

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

$content = "HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager"
if (-not (Test-Path $content)) { New-Item -Path $content -Force | Out-Null }
Set-ItemProperty -Path $content -Name "SilentInstalledAppsEnabled" -Type DWord -Value 1
Set-ItemProperty -Path $content -Name "SystemPaneSuggestionsEnabled" -Type DWord -Value 1
Set-ItemProperty -Path $content -Name "SoftLandingEnabled" -Type DWord -Value 1
Set-ItemProperty -Path $content -Name "SubscribedContent-338388Enabled" -Type DWord -Value 1
Set-ItemProperty -Path $content -Name "SubscribedContent-338389Enabled" -Type DWord -Value 1

```
