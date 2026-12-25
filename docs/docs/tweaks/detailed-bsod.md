# Detailed BSOD

## Overview
- **ID/URL**: `detailed-bsod`
- **Description**: Adds detailed information to the Blue Screen of Death (BSOD) screen





## Details

- Enables detailed technical information on the Blue Screen of Death by setting DisplayParameters to 1 in the CrashControl registry.





## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

Set-ItemProperty -Path "HKLM:\System\CurrentControlSet\Control\CrashControl" -Name "DisplayParameters" -Type DWord -Value 1

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

Set-ItemProperty -Path "HKLM:\System\CurrentControlSet\Control\CrashControl" -Name "DisplayParameters" -Type DWord -Value 0

```
