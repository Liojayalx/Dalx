# Menu Show Delay Zero

## Overview
- **ID/URL**: `menu-show-delay-zero`
- **Description**: Removes the delay when opening menus.





## Details

- Reduces the menu show delay to 0ms for faster UI response by editing the 'MenuShowDelay' registry key.





## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

Set-ItemProperty -Path "HKCU:\Control Panel\Desktop" -Name "MenuShowDelay" -Type String -Value "0"

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

Set-ItemProperty -Path "HKCU:\Control Panel\Desktop" -Name "MenuShowDelay" -Type String -Value "400"

```
