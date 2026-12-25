# Hide News and Interests

## Overview
- **ID/URL**: `hide-news-and-interests`
- **Description**: Removes the weather and news widget from the Windows 10 taskbar




!!! note 
    This tweak was added in 2.27.0, Sparkle 2.27.0+ is required.
  
## Details

- Turns off News and Interests with the EnableFeeds policy, so it no longer runs in the background.





## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

$policy = "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Windows Feeds"
if (-not (Test-Path $policy)) { New-Item -Path $policy -Force | Out-Null }
Set-ItemProperty -Path $policy -Name "EnableFeeds" -Type DWord -Value 0

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

$policy = "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Windows Feeds"
if (Test-Path $policy) {
    Remove-ItemProperty -Path $policy -Name "EnableFeeds" -ErrorAction SilentlyContinue
}

```
