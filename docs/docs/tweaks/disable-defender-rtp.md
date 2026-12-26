# Disable Defender RTP

!!! warning "No longer offered"
    NEXUS X doesn't turn off Windows protection anymore. If this is on from an older version, you can still turn it off again.

## Overview
- **ID/URL**: `disable-defender-rtp`
- **Description**: Disables Defender Real-time Protection





## Details

- Sets the Defender policy DisableRealtimeMonitoring to true, instructing Windows Security to stop actively scanning files and processes in real time. For better performance


!!! warning "Tweak Warning"
    Leaves your PC without active malware protection. Needs Tamper Protection off; Windows may turn it back on


## Apply

```powershell { .no-copy }  
Set-MpPreference -DisableRealtimeMonitoring $true

# Tamper Protection ignores the change without raising an error
if (-not (Get-MpPreference).DisableRealtimeMonitoring) {
    Write-Error "Blocked by Tamper Protection. Turn it off in Windows Security first."
    exit 1
}

```

## Unapply

```powershell
Set-MpPreference -DisableRealtimeMonitoring $false
```
