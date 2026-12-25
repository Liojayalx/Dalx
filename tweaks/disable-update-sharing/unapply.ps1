$ErrorActionPreference = "Stop"

$policy = "HKLM:\SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization"
if (Test-Path $policy) {
    Remove-ItemProperty -Path $policy -Name "DODownloadMode" -ErrorAction SilentlyContinue
}
