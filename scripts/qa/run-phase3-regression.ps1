param([string[]]$Only)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$run = (New-Item -ItemType Directory -Path "$repo/build/qa/phase3-audit-$(Get-Date -Format yyyyMMdd-HHmmss)").FullName
$suites = [ordered]@{
    'Task19-Category' = ''
    'Task20-List' = ''
    'Task21-Create' = 'STOCKFLOW_QA_PRODUCT_CREATE'
    'Task22-Detail' = 'STOCKFLOW_QA_PRODUCT_DETAIL'
    'Task23-Update' = 'STOCKFLOW_QA_PRODUCT_UPDATE'
    'Task24-Status' = 'STOCKFLOW_QA_PRODUCT_STATUS'
    'Task25-Search' = 'STOCKFLOW_QA_PRODUCT_SEARCH'
    'Task26-Filter' = 'STOCKFLOW_QA_PRODUCT_FILTER'
    'Task27-Page' = 'STOCKFLOW_QA_PRODUCT_PAGE'
    'Task28-MinimumStock' = 'STOCKFLOW_QA_MINIMUM_STOCK'
    'Phase3-Performance' = 'STOCKFLOW_QA_PHASE3_METRICS'
}
foreach ($name in $Only) {
    if (!$suites.Contains($name)) { throw "Unknown Phase 3 QA suite: $name" }
}
$results = foreach ($suite in $suites.GetEnumerator()) {
    if ($Only -and $suite.Key -notin $Only) { continue }
    $mode = if ($suite.Key -eq 'Task19-Category') { '-CategoryQuery' } else { '-ProductList' }
    if ($suite.Value) { [Environment]::SetEnvironmentVariable($suite.Value, '1', 'Process') }
    try {
        Write-Host "Running $($suite.Key)"
        $log = Join-Path $run "$($suite.Key).log"
        $argsQa = @('-NoProfile', '-File', ('"' + "$PSScriptRoot/run-category-status-browser.ps1" + '"'), $mode)
        $process = Start-Process powershell.exe -ArgumentList $argsQa -Wait -PassThru -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError (Join-Path $run "$($suite.Key)-error.log")
        $result = if ($process.ExitCode -eq 0) { 'PASS' } else { 'FAIL' }
        Write-Host "$($suite.Key) $result"
        [pscustomobject]@{ Suite = $suite.Key; Result = $result; Log = $log }
    } finally {
        if ($suite.Value) { [Environment]::SetEnvironmentVariable($suite.Value, $null, 'Process') }
    }
}
$results | ConvertTo-Json | Set-Content (Join-Path $run 'summary.json')
Write-Output "Evidence: $run"
if ($results.Result -contains 'FAIL') { exit 1 }
