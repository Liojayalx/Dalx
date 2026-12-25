# Set Win32 Priority Separation

## Overview
- **ID/URL**: `set-win32-priority-separation`
- **Description**: Optimizes foreground app performance by modifying system process priority behavior.





## Details

## Sets Win32PrioritySeparation to 38 (0x26):

- short, variable time slices with the highest foreground boost, so the app or game in focus gets more CPU time.





## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

Set-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\PriorityControl" -Name "Win32PrioritySeparation" -Type DWord -Value 38

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

Set-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\PriorityControl" -Name "Win32PrioritySeparation" -Type DWord -Value 2

```
