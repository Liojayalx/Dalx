# Disable Core Isolation

!!! warning "No longer offered"
    NEXUS X doesn't turn off Windows protection anymore. If this is on from an older version, you can still turn it off again.

## Overview
- **ID/URL**: `disable-core-isolation`
- **Description**: Disables Core Isolation Memory Integrity to improve system performance





## Details

- Creates the registry path for Hypervisor-Enforced Code Integrity under DeviceGuard if missing, and disables HVCI by setting Enabled to 0 in the system-wide registry.


!!! warning "Tweak Warning"
    Lowers protection against malicious drivers


## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

$path = "HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity"

# New-Item -Force on an existing key would wipe its other values
if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }

Set-ItemProperty -Path $path -Name "Enabled" -Value 0 -Type DWord

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

$path = "HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity"

# New-Item -Force on an existing key would wipe its other values
if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }

Set-ItemProperty -Path $path -Name "Enabled" -Value 1 -Type DWord

```
