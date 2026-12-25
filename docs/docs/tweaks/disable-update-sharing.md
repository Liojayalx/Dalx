# Disable Update Sharing

## Overview
- **ID/URL**: `disable-update-sharing`
- **Description**: Stops your PC from uploading Windows updates to other PCs




!!! note 
    This tweak was added in 2.27.0, Sparkle 2.27.0+ is required.
  
## Details

- Sets the Delivery Optimization policy to 0 (HTTP only), so updates come straight from Microsoft and are not shared with other PCs. Windows Update keeps working normally.





## Apply

```powershell { .no-copy }  
$ErrorActionPreference = "Stop"

$policy = "HKLM:\SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization"
if (-not (Test-Path $policy)) { New-Item -Path $policy -Force | Out-Null }
Set-ItemProperty -Path $policy -Name "DODownloadMode" -Type DWord -Value 0

```

## Unapply

```powershell
$ErrorActionPreference = "Stop"

$policy = "HKLM:\SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization"
if (Test-Path $policy) {
    Remove-ItemProperty -Path $policy -Name "DODownloadMode" -ErrorAction SilentlyContinue
}

```
