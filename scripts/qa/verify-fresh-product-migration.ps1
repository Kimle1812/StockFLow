param([switch]$VerifyUpgrade)

$ErrorActionPreference = 'Stop'
. 'D:\StockFlowConfig\stockflow-env.ps1' *> $null
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$jar = Get-ChildItem "$repo/build/libs/*.jar" | Where-Object Name -NotLike '*-plain.jar' | Select-Object -First 1
if (!$jar) { throw 'Build the Spring Boot jar before validating fresh migration.' }
$mysqlBin = 'C:\Program Files\MySQL\MySQL Server 8.0\bin'
$port = 23328
if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
    throw 'The isolated fresh-migration port must be free.'
}
$run = (New-Item -ItemType Directory -Path "$repo/build/qa/task28-fresh-$([guid]::NewGuid().ToString('N').Substring(0,12))").FullName
$testJar = Join-Path $run 'stockflow-flyway.jar'
Copy-Item -LiteralPath $jar.FullName -Destination $testJar
$data = Join-Path $run 'data'
$initSql = Join-Path ([IO.Path]::GetTempPath()) ("stockflow-fresh-" + [guid]::NewGuid().ToString('N') + '.sql')
$rootSecret = 'Qa!3' + [guid]::NewGuid().ToString('N')
$testSecret = 'Qa!8' + [guid]::NewGuid().ToString('N')
$server = $null
$env:SPRING_DATASOURCE_URL = "jdbc:mysql://127.0.0.1:$port/stockflow_mini_fresh_test"
$env:SPRING_DATASOURCE_USERNAME = 'stockflow_fresh'
$env:SPRING_DATASOURCE_PASSWORD = $testSecret
$clientArgs = '--protocol=TCP', '--host=127.0.0.1', "--port=$port", '-u', 'stockflow_fresh',
    '-D', 'stockflow_mini_fresh_test', '--connect-timeout=2', '-N', '-B'
try {
    & "$mysqlBin\mysqld.exe" --no-defaults --initialize-insecure "--datadir=$data" "--log-error=$run/initialize.log"
    if ($LASTEXITCODE) { throw 'Failed to initialize isolated MySQL Test instance.' }
    @(
        "ALTER USER 'root'@'localhost' IDENTIFIED BY '$rootSecret';"
        'CREATE DATABASE stockflow_mini_fresh_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'
        "CREATE USER 'stockflow_fresh'@'127.0.0.1' IDENTIFIED BY '$testSecret';"
        "GRANT ALL PRIVILEGES ON stockflow_mini_fresh_test.* TO 'stockflow_fresh'@'127.0.0.1';"
    ) | Set-Content -LiteralPath $initSql -Encoding ASCII
    $argsMysql = '--no-defaults', ('"--datadir=' + $data + '"'), "--port=$port", '--bind-address=127.0.0.1',
        '--skip-name-resolve', '--mysqlx=OFF', ('"--log-error=' + "$run/server.log" + '"'), ('"--init-file=' + $initSql + '"')
    $server = Start-Process "$mysqlBin\mysqld.exe" -ArgumentList $argsMysql -WindowStyle Hidden -PassThru
    $env:MYSQL_PWD = $testSecret
    $ready = $false
    for ($i = 0; $i -lt 45 -and !$server.HasExited; $i++) {
        try {
            & "$mysqlBin\mysql.exe" @clientArgs -e 'SELECT 1' 2>$null | Out-Null
            if (!$LASTEXITCODE) { $ready = $true; break }
        } catch {}
        Start-Sleep -Seconds 1
    }
    if (!$ready) { throw 'Isolated MySQL Test instance failed readiness.' }
    Remove-Item -LiteralPath $initSql
    if ($VerifyUpgrade) {
        & java.exe -jar $testJar --spring.main.web-application-type=none --stockflow.admin-bootstrap.enabled=false --spring.flyway.target=6 *> "$run/flyway-v6.log"
        if ($LASTEXITCODE) { throw "Flyway V6 boot failed. See $run/flyway-v6.log." }
        & "$mysqlBin\mysql.exe" @clientArgs -e "INSERT INTO categories(code,name,status,created_at,updated_at) VALUES ('AUDIT-V6-CAT','Upgrade audit','INACTIVE','2026-01-01','2026-01-02'); INSERT INTO products(code,name,category_id,unit,purchase_price,selling_price,description,status,created_at,updated_at) VALUES ('AUDIT-V6-PROD','Upgrade audit',LAST_INSERT_ID(),'Box',1.50,2.50,'V6 fixture','INACTIVE','2026-01-01','2026-01-02');"
        if ($LASTEXITCODE) { throw 'Cannot seed the isolated V6 fixture.' }
        $legacyQuery = "SELECT id,code,name,category_id,unit,purchase_price,selling_price,description,status,created_at,updated_at FROM products ORDER BY id; SELECT * FROM categories ORDER BY id; SELECT * FROM roles ORDER BY id; SELECT * FROM users ORDER BY id; SELECT * FROM admin_bootstrap ORDER BY id; SELECT * FROM flyway_schema_history WHERE CAST(version AS UNSIGNED) <= 6 ORDER BY installed_rank"
        $before = & "$mysqlBin\mysql.exe" @clientArgs -e $legacyQuery
        if ($LASTEXITCODE) { throw 'Cannot read the isolated V6 snapshot.' }
    }
    & java.exe -jar $testJar --spring.main.web-application-type=none --stockflow.admin-bootstrap.enabled=false *> "$run/flyway.log"
    if ($LASTEXITCODE) { throw "Fresh Flyway boot failed. See $run/flyway.log." }
    $actual = & "$mysqlBin\mysql.exe" @clientArgs -e "SELECT version FROM flyway_schema_history WHERE success=1 ORDER BY installed_rank; SELECT CONCAT(COLUMN_TYPE,':',IS_NULLABLE,':',COLUMN_DEFAULT) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='products' AND column_name='minimum_stock'; SELECT COUNT(*) FROM products"
    $expectedCount = if ($VerifyUpgrade) { 1 } else { 0 }
    if ($LASTEXITCODE -or ($actual -join ',') -ne "1,2,3,4,5,6,7,int:NO:0,$expectedCount") {
        throw 'Isolated schema has an unexpected migration history, column definition or product count.'
    }
    if ($VerifyUpgrade) {
        $after = & "$mysqlBin\mysql.exe" @clientArgs -e $legacyQuery
        if ($LASTEXITCODE -or ($before -join [char]10) -cne ($after -join [char]10)) {
            throw 'Legacy V6 fixture or migration history changed.'
        }
        $minimum = & "$mysqlBin\mysql.exe" @clientArgs -e "SELECT minimum_stock FROM products WHERE code='AUDIT-V6-PROD'"
        if ($LASTEXITCODE -or $minimum -ne '0') { throw 'Legacy Product did not get minimum_stock=0.' }
        'PASS: isolated V6 to V7 migration preserved all legacy rows and V1-V6 Flyway history'
    } else {
        'PASS: fresh MySQL Test applied Flyway V1–V7, minimum_stock int NOT NULL DEFAULT 0'
    }
    "Artifacts: $run"
} finally {
    if (Test-Path -LiteralPath $initSql) { Remove-Item -LiteralPath $initSql }
    Remove-Item Env:MYSQL_PWD,Env:SPRING_DATASOURCE_URL,Env:SPRING_DATASOURCE_USERNAME,Env:SPRING_DATASOURCE_PASSWORD -ErrorAction SilentlyContinue
    if ($server -and !$server.HasExited) { Stop-Process -Id $server.Id }
    $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) {
        $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
        if ($owner.Name -eq 'mysqld.exe' -and $owner.CommandLine -like "*$data*") {
            Stop-Process -Id $listener.OwningProcess
        }
    }
}
