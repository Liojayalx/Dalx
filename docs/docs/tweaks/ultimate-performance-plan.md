# Ultimate Performance Power Plan

## Overview
- **ID/URL**: `ultimate-performance-plan`
- **Description**: Enables And Applys The Windows Ultimate Powerplan for better performance





## Details

- Enables the Ultimate Performance power plan by creating it if missing, retrieving its GUID, and activating it to maximize system responsiveness and performance by preventing power-saving limitations.



!!! tip "Recommended"
    This tweak is recommended.


## Apply

```powershell { .no-copy }  
# Fixed GUID instead of a name lookup: plan names are translated on non-English Windows
$plan = "5ba2c1e0-7a9d-4c3e-9b1f-d00d1e5a7e01"
if (-not (powercfg /list | Select-String $plan)) {
    powercfg /duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61 $plan
}
powercfg /setactive $plan
exit $LASTEXITCODE

```

## Unapply

```powershell
$balancedGUID = "381b4222-f694-41f0-9685-ff5bb260df2e"
  
  # check if the Balanced plan exists
  $balancedExists = powercfg -l | Select-String $balancedGUID
  
  if ($balancedExists) {
      powercfg -setactive $balancedGUID
      Write-Host "Balanced power plan is now active." 
  } else {
      Write-Host "Balanced power plan not found. Creating a new Balanced plan..." 
      powercfg -duplicatescheme $balancedGUID
      powercfg -setactive $balancedGUID
      Write-Host "Balanced power plan created and activated." 
  }
```
