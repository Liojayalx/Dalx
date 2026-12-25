$ErrorActionPreference = "Stop"

$policy = "HKLM:\SOFTWARE\Policies\Microsoft\Windows\Windows Feeds"
if (-not (Test-Path $policy)) { New-Item -Path $policy -Force | Out-Null }
Set-ItemProperty -Path $policy -Name "EnableFeeds" -Type DWord -Value 0
