$ErrorActionPreference = "Stop"

$policy = "HKLM:\SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization"
if (-not (Test-Path $policy)) { New-Item -Path $policy -Force | Out-Null }
Set-ItemProperty -Path $policy -Name "DODownloadMode" -Type DWord -Value 0
