# Registry reference

Every value the Tweak Library writes. "Windows default" is what undo uses when the app has no record of the old value;
"not set" means the value is removed.

| Key | Value | Set to | Windows default | Tweak |
|---|---|---|---|---|
| `HKCU\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo` | `Enabled` | 0 | 1 | ad-id |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\AdvertisingInfo` | `DisabledByGroupPolicy` | 1 | not set | ad-id |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Privacy` | `TailoredExperiencesWithDiagnosticDataEnabled` | 0 | 1 | tailored-experiences |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection` | `AllowTelemetry` | 1 | not set | telemetry-minimum |
| `HKCU\Software\Microsoft\Siuf\Rules` | `NumberOfSIUFInPeriod` | 0 | not set | feedback-requests |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\DataCollection` | `DoNotShowFeedbackNotifications` | 1 | not set | feedback-requests |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` | `PublishUserActivities` | 0 | not set | activity-history |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` | `UploadUserActivities` | 0 | not set | activity-history |
| `HKCU\Software\Microsoft\Speech_OneCore\Settings\OnlineSpeechPrivacy` | `HasAccepted` | 0 | not set | online-speech |
| `HKCU\Software\Microsoft\InputPersonalization` | `RestrictImplicitTextCollection` | 1 | not set | typing-personalization |
| `HKCU\Software\Microsoft\InputPersonalization` | `RestrictImplicitInkCollection` | 1 | not set | typing-personalization |
| `HKCU\Software\Microsoft\InputPersonalization\TrainedDataStore` | `HarvestContacts` | 0 | not set | typing-personalization |
| `HKCU\Software\Microsoft\Personalization\Settings` | `AcceptedPrivacyPolicy` | 0 | not set | typing-personalization |
| `HKCU\Software\Microsoft\input\Settings` | `InsightsEnabled` | 0 | not set | typing-insights |
| `HKCU\Control Panel\International\User Profile` | `HttpAcceptLanguageOptOut` | 1 | not set | language-list |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `Start_TrackProgs` | 0 | 1 | app-launch-tracking |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\SearchSettings` | `IsDeviceSearchHistoryEnabled` | 0 | not set | search-history |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\SearchSettings` | `IsDynamicSearchBoxEnabled` | 0 | not set | search-highlights |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\SearchSettings` | `IsMSACloudSearchEnabled` | 0 | not set | cloud-search |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\SearchSettings` | `IsAADCloudSearchEnabled` | 0 | not set | cloud-search |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\appDiagnostics` | `Value` | Deny | Allow | app-diagnostics |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` | `AllowCrossDeviceClipboard` | 0 | not set | clipboard-sync |
| `HKLM\SOFTWARE\Policies\Microsoft\FindMyDevice` | `AllowFindMyDevice` | 0 | not set | find-my-device |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\Windows Error Reporting` | `Disabled` | 1 | not set | error-reporting |
| `HKLM\SOFTWARE\Policies\Microsoft\SQMClient\Windows` | `CEIPEnable` | 0 | not set | ceip |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\AppCompat` | `AITEnable` | 0 | not set | compat-telemetry |
| `HKLM\SYSTEM\Maps` | `AutoUpdateEnabled` | 0 | not set | maps-updates |
| `HKLM\SYSTEM\CurrentControlSet\Control\Remote Assistance` | `fAllowToGetHelp` | 0 | 1 | remote-assistance |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\AutoplayHandlers` | `DisableAutoplay` | 1 | 0 | autoplay |
| `HKLM\SOFTWARE\Policies\Microsoft\Edge` | `PersonalizationReportingEnabled` | 0 | not set | edge-telemetry |
| `HKLM\SOFTWARE\Policies\Microsoft\Edge` | `UserFeedbackAllowed` | 0 | not set | edge-telemetry |
| `HKLM\SOFTWARE\Policies\Microsoft\Edge` | `DiagnosticData` | 0 | not set | edge-telemetry |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager` | `SubscribedContent-338393Enabled` | 0 | 1 | settings-suggestions |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager` | `SubscribedContent-353694Enabled` | 0 | 1 | settings-suggestions |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager` | `SubscribedContent-353696Enabled` | 0 | 1 | settings-suggestions |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager` | `SubscribedContent-310093Enabled` | 0 | 1 | welcome-screen |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\UserProfileEngagement` | `ScoobeSystemSettingEnabled` | 0 | 1 | finish-setup |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\CloudContent` | `DisableWindowsConsumerFeatures` | 1 | not set | consumer-features |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `ShowSyncProviderNotifications` | 0 | 1 | explorer-ads |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `Start_AccountNotifications` | 0 | 1 | account-notifications |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `Start_IrisRecommendations` | 0 | 1 | start-recommendations |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\Windows.SystemToast.Suggested` | `Enabled` | 0 | not set | notification-suggestions |
| `HKLM\SOFTWARE\Policies\Microsoft\Edge` | `DefaultBrowserSettingsCampaignEnabled` | 0 | not set | edge-promotions |
| `HKLM\SOFTWARE\Policies\Microsoft\Edge` | `ShowRecommendationsEnabled` | 0 | not set | edge-promotions |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsAI` | `DisableAIDataAnalysis` | 1 | not set | recall |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsAI` | `AllowRecallEnablement` | 0 | not set | recall |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsAI` | `DisableClickToDo` | 1 | not set | click-to-do |
| `HKLM\SOFTWARE\Policies\WindowsNotepad` | `DisableAIFeatures` | 1 | not set | notepad-ai |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\Paint` | `DisableImageCreator` | 1 | not set | paint-ai |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\Paint` | `DisableCocreator` | 1 | not set | paint-ai |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\Paint` | `DisableGenerativeFill` | 1 | not set | paint-ai |
| `HKLM\SOFTWARE\Policies\Microsoft\Edge` | `HubsSidebarEnabled` | 0 | not set | edge-copilot |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Serialize` | `StartupDelayInMSec` | 0 | not set | startup-delay |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU` | `NoAutoRebootWithLoggedOnUsers` | 1 | not set | no-autoreboot |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\StorageSense\Parameters\StoragePolicy` | `01` | 1 | 0 | storage-sense |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Authentication\LogonUI\BootAnimation` | `DisableStartupSound` | 1 | 0 | startup-sound |
| `HKLM\SOFTWARE\Policies\Microsoft\Edge` | `StartupBoostEnabled` | 0 | not set | background-edge |
| `HKLM\SOFTWARE\Policies\Microsoft\Edge` | `BackgroundModeEnabled` | 0 | not set | background-edge |
| `HKLM\SOFTWARE\Policies\Google\Chrome` | `BackgroundModeEnabled` | 0 | not set | background-chrome |
| `HKCU\Software\Microsoft\GameBar` | `ShowStartupPanel` | 0 | 1 | gamebar-tips |
| `HKCU\Software\Microsoft\GameBar` | `UseNexusForGameBarEnabled` | 0 | 1 | gamebar-controller |
| `HKCU\Control Panel\Accessibility\StickyKeys` | `Flags` | 506 | 510 | sticky-keys |
| `HKCU\Control Panel\Accessibility\Keyboard Response` | `Flags` | 122 | 126 | filter-keys |
| `HKCU\Control Panel\Accessibility\ToggleKeys` | `Flags` | 58 | 62 | toggle-keys |
| `HKLM\SOFTWARE\Microsoft\Windows\Dwm` | `OverlayTestMode` | 5 | not set | mpo-off |
| `HKCU\Control Panel\Keyboard` | `KeyboardDelay` | 0 | 1 | keyboard-delay |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `HideFileExt` | 0 | 1 | show-extensions |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `Hidden` | 1 | 2 | show-hidden |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `LaunchTo` | 1 | 2 | open-this-pc |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\OperationStatusManager` | `EnthusiastMode` | 1 | 0 | copy-details |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\CabinetState` | `FullPath` | 1 | 0 | full-path |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `UseCompactMode` | 1 | 0 | compact-view |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer` | `ShowRecent` | 0 | 1 | quick-access-recent |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer` | `ShowFrequent` | 0 | 1 | quick-access-recent |
| `HKLM\SYSTEM\CurrentControlSet\Control\FileSystem` | `LongPathsEnabled` | 1 | 0 | long-paths |
| `HKCU\Control Panel\Desktop` | `JPEGImportQuality` | 100 | not set | wallpaper-quality |
| `HKCU\Control Panel\Accessibility` | `DynamicScrollbars` | 0 | 1 | scrollbars |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `DisallowShaking` | 1 | 0 | aero-shake |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `EnableSnapAssistFlyout` | 0 | 1 | snap-flyout |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` | `DisableAcrylicBackgroundOnLogon` | 1 | not set | lock-screen-blur |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System` | `verbosestatus` | 1 | not set | verbose-status |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `TaskbarMn` | 0 | 1 | taskbar-chat |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer` | `HideSCAMeetNow` | 1 | not set | meet-now |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\People` | `PeopleBand` | 0 | not set | taskbar-people |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Search` | `SearchboxTaskbarMode` | 1 | not set | search-icon |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `ShowCortanaButton` | 0 | 1 | cortana-button |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `TaskbarGlomLevel` | 2 | 0 | taskbar-never-combine |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `Start_Layout` | 1 | 0 | start-more-pins |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Start` | `ShowRecentList` | 0 | not set | start-recent-apps |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `Start_TrackDocs` | 0 | 1 | recent-docs |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `IsBatteryPercentageEnabled` | 1 | 0 | battery-percent |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate` | `ExcludeWUDriversInQualityUpdate` | 1 | not set | driver-updates-off |
| `HKLM\SOFTWARE\Policies\Microsoft\WindowsStore` | `AutoDownload` | 2 | not set | store-autoupdate-off |
| `HKLM\SYSTEM\CurrentControlSet\Control\Session Manager` | `DisableWpbtExecution` | 1 | not set | wpbt |
| `HKLM\SYSTEM\CurrentControlSet\Services\LanmanServer\Parameters` | `SMB1` | 0 | not set | smb1-off |

## Services, tasks and power plans

| Type | Name | Set to | Tweak |
|---|---|---|---|
| task | `\Microsoft\Windows\Customer Experience Improvement Program\Consolidator` | False | ceip |
| task | `\Microsoft\Windows\Customer Experience Improvement Program\UsbCeip` | False | ceip |
| task | `\Microsoft\Windows\Application Experience\Microsoft Compatibility Appraiser` | False | compat-telemetry |
| task | `\Microsoft\Windows\Application Experience\ProgramDataUpdater` | False | compat-telemetry |
| service | `DiagTrack` | disabled | diagtrack |
| service | `MapsBroker` | demand | maps-updates |
| service | `SysMain` | disabled | sysmain-off |
| service | `WSearch` | disabled | search-indexing-off |
| power | `active` | 381b4222-f694-41f0-9685-ff5bb260df2e | power-balanced |
| power | `active` | 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c | power-high |
| power | `active` | a1841308-3541-4fab-bc81-f71556f20b4a | power-saver |

## Values found in other projects

The search found 1542 different values, 545 of them in two or more projects. The 40 most common:

| Key | Value | Projects |
|---|---|---|
| `HKCU\Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo` | `Enabled` | 10 |
| `HKCU\System\GameConfigStore` | `GameDVR_Enabled` | 10 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Privacy` | `TailoredExperiencesWithDiagnosticDataEnabled` | 9 |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\DataCollection` | `AllowTelemetry` | 9 |
| `HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR` | `AppCaptureEnabled` | 9 |
| `HKCU\Software\Microsoft\Personalization\Settings` | `AcceptedPrivacyPolicy` | 8 |
| `HKCU\SOFTWARE\Microsoft\Siuf\Rules` | `NumberOfSIUFInPeriod` | 8 |
| `HKCU\Control Panel\Desktop` | `MenuShowDelay` | 8 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `HideFileExt` | 8 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `Hidden` | 8 |
| `HKCU\Control Panel\Accessibility\StickyKeys` | `Flags` | 8 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `TaskbarAl` | 8 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `ShowTaskViewButton` | 8 |
| `HKLM\SYSTEM\CurrentControlSet\Control` | `SvcHostSplitThresholdInKB` | 7 |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\System` | `PublishUserActivities` | 7 |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location` | `Value` | 7 |
| `HKCU\Software\Microsoft\Speech_OneCore\Settings\OnlineSpeechPrivacy` | `HasAccepted` | 7 |
| `HKCU\Software\Microsoft\InputPersonalization\TrainedDataStore` | `HarvestContacts` | 7 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `Start_TrackProgs` | 7 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\TaskbarDeveloperSettings` | `TaskbarEndTask` | 7 |
| `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\DriverSearching` | `SearchOrderConfig` | 7 |
| `HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\Themes\Personalize` | `AppsUseLightTheme` | 7 |
| `HKCU\Control Panel\Mouse` | `MouseSpeed` | 7 |
| `HKCU\Control Panel\International\User Profile` | `HttpAcceptLanguageOptOut` | 7 |
| `HKCU\Software\Microsoft\Input\TIPC` | `Enabled` | 6 |
| `HKCU\Software\Microsoft\InputPersonalization` | `RestrictImplicitTextCollection` | 6 |
| `HKCU\Software\Classes\CLSID\{f874310e-b6b7-47dc-bc84-b9e6b38f5903}` | `System.IsPinnedToNameSpaceTree` | 6 |
| `HKCU\Software\Classes\CLSID\{e88865ea-0e1c-4e20-9aa6-edcd0212c87c}` | `System.IsPinnedToNameSpaceTree` | 6 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `LaunchTo` | 6 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\PushNotifications` | `ToastEnabled` | 6 |
| `HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\Themes\Personalize` | `SystemUsesLightTheme` | 6 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Search` | `SearchboxTaskbarMode` | 6 |
| `HKCU\Software\Microsoft\GameBar` | `AutoGameModeEnabled` | 6 |
| `HKLM\SYSTEM\CurrentControlSet\Control\FileSystem` | `LongPathsEnabled` | 6 |
| `HKLM\Software\Policies\Microsoft\Windows\WindowsUpdate\AU` | `AUOptions` | 6 |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate` | `ExcludeWUDriversInQualityUpdate` | 6 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize` | `EnableTransparency` | 6 |
| `HKLM\System\CurrentControlSet\Control\GraphicsDrivers` | `HwSchMode` | 6 |
| `HKLM\SOFTWARE\Policies\Microsoft\Windows\AppCompat` | `AITEnable` | 6 |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced` | `ShowSyncProviderNotifications` | 6 |
