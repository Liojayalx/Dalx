# Enable Game Mode

## Overview
- **ID/URL**: `enable-game-mode`
- **Description**: Enables Game Mode on windows





## Details

- Enables the game mode feature on windows to improve performance and reduce latency. altough it not all users see a performance boost or may even cause worse performance. its recommended to test with and without to see if it works for you.





## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

$path = "HKCU:\Software\Microsoft\GameBar"
if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
Set-ItemProperty -Path $path -Name "AllowAutoGameMode" -Type DWord -Value 1
Set-ItemProperty -Path $path -Name "AutoGameModeEnabled" -Type DWord -Value 1

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

$path = "HKCU:\Software\Microsoft\GameBar"
if (-not (Test-Path $path)) { New-Item -Path $path -Force | Out-Null }
Set-ItemProperty -Path $path -Name "AllowAutoGameMode" -Type DWord -Value 0
Set-ItemProperty -Path $path -Name "AutoGameModeEnabled" -Type DWord -Value 0

```


## Links
- [Game Mode (Microsoft)](https://support.xbox.com/en-US/help/games-apps/game-setup-and-play/use-game-mode-gaming-on-pc)
