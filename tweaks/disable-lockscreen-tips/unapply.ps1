$ErrorActionPreference = "Stop"

# Enable fun facts, tips, and more on the lock screen
$content = "HKCU:\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager"
if (-not (Test-Path $content)) { New-Item -Path $content -Force | Out-Null }
Set-ItemProperty -Path $content -Name "RotatingLockScreenOverlayEnabled" -Value 1 -Type DWord
Set-ItemProperty -Path $content -Name "SubscribedContent-338387Enabled" -Value 1 -Type DWord
