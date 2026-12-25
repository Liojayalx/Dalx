$ErrorActionPreference = "Stop"

$content = "HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager"
if (-not (Test-Path $content)) { New-Item -Path $content -Force | Out-Null }
Set-ItemProperty -Path $content -Name "SilentInstalledAppsEnabled" -Type DWord -Value 1
Set-ItemProperty -Path $content -Name "SystemPaneSuggestionsEnabled" -Type DWord -Value 1
Set-ItemProperty -Path $content -Name "SoftLandingEnabled" -Type DWord -Value 1
Set-ItemProperty -Path $content -Name "SubscribedContent-338388Enabled" -Type DWord -Value 1
Set-ItemProperty -Path $content -Name "SubscribedContent-338389Enabled" -Type DWord -Value 1
