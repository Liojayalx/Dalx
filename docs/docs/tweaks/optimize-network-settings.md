# Optimize Network Settings

## Overview
- **ID/URL**: `optimize-network-settings`
- **Description**: Changes various Windows settings to improve network latency and speeds.



!!! note 
    This tweak was last updated in 2.9.0
  

## Details

## Applies netsh TCP settings:

- disables window scaling heuristics and timestamps, and enables receive side scaling, ECN and TCP Fast Open. The effect depends on your network, so test with and without it.





## Apply

```powershell { .no-copy }  
Write-Host "Applying network tweaks..."

netsh int tcp set heuristics disabled
netsh int tcp set global rss=enabled
netsh int tcp set global ecncapability=enabled
netsh int tcp set global timestamps=disabled
netsh int tcp set global fastopen=enabled
netsh int tcp set global fastopenfallback=enabled
netsh int tcp set supplemental template=custom icw=10

Write-Host "Network tweaks applied successfully."

```

## Unapply

```powershell
Write-Host "Reverting network tweaks to defaults..."

netsh int tcp set heuristics enabled
netsh int tcp set supplemental template=internet congestionprovider=default
netsh int tcp set global rss=default
netsh int tcp set global ecncapability=default
netsh int tcp set global timestamps=default
netsh int tcp set global fastopen=default
netsh int tcp set global fastopenfallback=default
netsh int tcp set supplemental template=custom icw=4

Write-Host "Network tweaks reverted to defaults."

```
