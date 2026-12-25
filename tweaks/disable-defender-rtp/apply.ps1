Set-MpPreference -DisableRealtimeMonitoring $true

# Tamper Protection ignores the change without raising an error
if (-not (Get-MpPreference).DisableRealtimeMonitoring) {
    Write-Error "Blocked by Tamper Protection. Turn it off in Windows Security first."
    exit 1
}
