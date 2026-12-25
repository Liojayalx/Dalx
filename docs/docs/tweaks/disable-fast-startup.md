# Disable Fast Startup

## Overview
- **ID/URL**: `disable-fast-startup`
- **Description**: Disables Windows Fast Startup to improve system stability





## Details

- Disables Windows Fast Startup by setting HiberbootEnabled to 0, preventing the system from using hybrid hibernation during shutdown for a full clean boot.





## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

Set-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Power' -Name HiberbootEnabled -Value 0

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

Set-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Power' -Name HiberbootEnabled -Value 1

```
