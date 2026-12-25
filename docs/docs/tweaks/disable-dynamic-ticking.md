# Disable Dynamic Ticking

## Overview
- **ID/URL**: `disable-dynamic-ticking`
- **Description**: Improves system responsiveness and reduces latency by disabling dynamic timer ticks.





## Details

## Deep Description:

- Disables Windows Dynamic Ticking by setting `disabledynamictick` to `yes` using `bcdedit`, which prevents the system timer from stopping to reduce input latency and improve responsiveness.


!!! warning "Tweak Warning"
    May increase power consumption


## Apply

```powershell { .no-copy }  
bcdedit /set disabledynamictick yes
exit $LASTEXITCODE

```

## Unapply

```powershell
bcdedit /set disabledynamictick no
exit $LASTEXITCODE

```
