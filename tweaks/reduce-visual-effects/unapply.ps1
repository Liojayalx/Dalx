$ErrorActionPreference = "Stop"

$theme = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"
if (-not (Test-Path $theme)) { New-Item -Path $theme -Force | Out-Null }
Set-ItemProperty -Path $theme -Name "EnableTransparency" -Type DWord -Value 1

$advanced = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced"
if (-not (Test-Path $advanced)) { New-Item -Path $advanced -Force | Out-Null }
Set-ItemProperty -Path $advanced -Name "TaskbarAnimations" -Type DWord -Value 1

$metrics = "HKCU:\Control Panel\Desktop\WindowMetrics"
if (-not (Test-Path $metrics)) { New-Item -Path $metrics -Force | Out-Null }
Set-ItemProperty -Path $metrics -Name "MinAnimate" -Type String -Value "1"
