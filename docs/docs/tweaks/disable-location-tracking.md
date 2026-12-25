# Disable Location Tracking

## Overview
- **ID/URL**: `disable-location-tracking`
- **Description**: Disables Windows location tracking.





## Details

- Denies location access for all apps and users by setting the system-wide location consent value to Deny.





## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

Set-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location" -Name "Value" -Value "Deny" -Type String

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

Set-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location" -Name "Value" -Value "Allow" -Type String

```
