# Fixed GUID instead of a name lookup: plan names are translated on non-English Windows
$plan = "5ba2c1e0-7a9d-4c3e-9b1f-d00d1e5a7e01"
if (-not (powercfg /list | Select-String $plan)) {
    powercfg /duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61 $plan
}
powercfg /setactive $plan
exit $LASTEXITCODE
