param([switch]$Create, [switch]$Edit, [switch]$Access, [switch]$Search)

$ErrorActionPreference = 'Stop'
. 'D:\StockFlowConfig\stockflow-env.ps1' *> $null
if ($env:TEST_DB_URL -notmatch '^jdbc:mysql://(?:127\.0\.0\.1|localhost):3306/stockflow_mini_test(?:\?|$)' -or
    $env:TEST_DB_USERNAME -ne 'stockflow_test' -or !$env:TEST_DB_PASSWORD) {
    throw 'StockFlow Test URL and credentials are required.'
}
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$jar = Get-ChildItem "$repo/build/libs/*.jar" | Where-Object Name -NotLike '*-plain.jar' | Select-Object -First 1
if (!$jar) { throw 'Build the Spring Boot jar before running browser QA.' }
$mysql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$suffix = [guid]::NewGuid().ToString('N').Substring(0,12)
$suite = if ($Search) { 'task39' } elseif ($Access) { 'task38' } elseif ($Edit) { 'task37' } elseif ($Create) { 'task36' } else { 'task35' }
$env:STOCKFLOW_QA_EMPLOYEE_CREATE = if ($Create -or $Edit -or $Access -or $Search) { '1' } else { '0' }
$env:STOCKFLOW_QA_EMPLOYEE_EDIT = if ($Edit -or $Access -or $Search) { '1' } else { '0' }
$env:STOCKFLOW_QA_EMPLOYEE_ACCESS = if ($Access -or $Search) { '1' } else { '0' }
$env:STOCKFLOW_QA_EMPLOYEE_SEARCH = if ($Search) { '1' } else { '0' }
$run = (New-Item -ItemType Directory -Path "$repo/build/qa/$suite-browser-$suffix").FullName
$code = "$suffix"
$email = "task35-$suffix-admin@example.invalid"
$staffEmail = "task35-$suffix-staff@example.invalid"
$env:ADMIN_BOOTSTRAP_FULL_NAME = 'Employee QA'
$env:ADMIN_BOOTSTRAP_EMAIL = $email
$env:ADMIN_BOOTSTRAP_PASSWORD = 'Qa9!' + [guid]::NewGuid().ToString('N')
$env:STOCKFLOW_QA_STAFF_EMAIL = $staffEmail
$env:DB_URL = $env:TEST_DB_URL
$env:DB_USERNAME = $env:TEST_DB_USERNAME
$env:DB_PASSWORD = $env:TEST_DB_PASSWORD
$env:MYSQL_PWD = $env:TEST_DB_PASSWORD
$env:SPRING_JPA_SHOW_SQL = 'true'
$env:VITE_API_BASE_URL = 'http://127.0.0.1:20611/api/v1'
$env:STOCKFLOW_FRONTEND_ORIGINS = 'http://127.0.0.1:20610'
$frontend = 'http://127.0.0.1:20610'

function Invoke-TestSql([string]$sql) {
    $result = & $mysql --protocol=TCP -h 127.0.0.1 -P 3306 -u stockflow_test -D stockflow_mini_test -N -B -e $sql
    if ($LASTEXITCODE) { throw 'StockFlow Test query failed.' }
    return $result
}

function Wait-Http([string]$url) {
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        try {
            if ((Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200) { return }
        } catch {
            Start-Sleep -Seconds 1
        }
    }
    throw "Service unavailable at $url"
}

$processes = @()
$bootstrapAttempted = $false
try {
    if (Get-NetTCPConnection -LocalPort 20610,20611 -State Listen -ErrorAction SilentlyContinue) {
        throw 'Browser QA ports 20610/20611 must be free.'
    }
    if ((Invoke-TestSql 'SELECT consumed FROM admin_bootstrap WHERE id=1') -ne '0') {
        throw 'Test bootstrap is already consumed.'
    }
    $bootstrapAttempted = $true
    $bootstrapArgs = '-jar', ('"' + $jar.FullName + '"'), '--spring.main.web-application-type=none', '--stockflow.admin-bootstrap.enabled=true'
    $bootstrap = Start-Process java.exe -ArgumentList $bootstrapArgs -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput "$run/bootstrap.log" -RedirectStandardError "$run/bootstrap-error.log"
    if ($bootstrap.ExitCode) { throw 'Test ADMIN bootstrap failed.' }

    $backendArgs = '-jar', ('"' + $jar.FullName + '"'), '--server.address=127.0.0.1', '--server.port=20611'
    $processes += Start-Process java.exe -ArgumentList $backendArgs -WindowStyle Hidden -PassThru -RedirectStandardOutput "$run/backend.log" -RedirectStandardError "$run/backend-error.log"
    $frontendArgs = '/d', '/c', 'npm.cmd run dev -- --host 127.0.0.1 --port 20610 --strictPort --bypass-lock'
    $processes += Start-Process $env:ComSpec -ArgumentList $frontendArgs -WorkingDirectory "$repo/frontend" -WindowStyle Hidden -PassThru -RedirectStandardOutput "$run/frontend.log" -RedirectStandardError "$run/frontend-error.log"
    Wait-Http "$env:VITE_API_BASE_URL/health"
    Wait-Http $frontend

    $edgeArgs = '--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', ('--user-data-dir="' + "$run/edge" + '"'), 'about:blank'
    $processes += Start-Process $edge -ArgumentList $edgeArgs -WindowStyle Hidden -PassThru
    $portFile = "$run/edge/DevToolsActivePort"
    for ($attempt = 0; $attempt -lt 50 -and !(Test-Path $portFile); $attempt++) { Start-Sleep -Milliseconds 200 }
    $port = Get-Content -LiteralPath $portFile -TotalCount 1
    & node.exe "$PSScriptRoot/employee-browser.mjs" "http://127.0.0.1:$port" $frontend $env:VITE_API_BASE_URL $run $code
    if ($LASTEXITCODE) { throw "Browser QA failed. Artifacts: $run" }
    Write-Output "Artifacts: $run"
} finally {
    try {
        foreach ($process in $processes) {
            if (!$process.HasExited) {
                try { & taskkill.exe /PID $process.Id /T /F *> $null }
                catch { if (!$process.HasExited) { Stop-Process -Id $process.Id -ErrorAction SilentlyContinue } }
            }
        }
    } finally {
        try {
            if ($bootstrapAttempted) {
                Invoke-TestSql "START TRANSACTION; DELETE FROM users WHERE email LIKE 'task35-$suffix-%@example.invalid' AND email <> '$email'; DELETE FROM users WHERE email='$email'; SET @removed_admin = ROW_COUNT(); UPDATE admin_bootstrap SET consumed=FALSE WHERE id=1 AND @removed_admin=1; COMMIT;" | Out-Null
                $remaining = Invoke-TestSql "SELECT COUNT(*) FROM users WHERE email LIKE 'task35-$suffix-%@example.invalid';"
                if ($remaining -ne '0') { throw 'Browser QA fixture cleanup did not complete.' }
            }
        } finally {
            Remove-Item Env:MYSQL_PWD,Env:ADMIN_BOOTSTRAP_PASSWORD -ErrorAction SilentlyContinue
        }
    }
}
