$ErrorActionPreference = "Stop"

$policy = "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Windows Feeds"
if (Test-Path $policy) {
    Remove-ItemProperty -Path $policy -Name "EnableFeeds" -ErrorAction SilentlyContinue
}
