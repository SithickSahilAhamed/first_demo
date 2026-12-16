param([switch]$Build,[switch]$Setup,[switch]$Check,[switch]$Browser,[switch]$Reopen,[switch]$Listen,[switch]$Client,[switch]$Stale,[switch]$Anonymous)
Set-Location (Join-Path $PSScriptRoot '..')
. "$PSScriptRoot/Qa.ps1"
. "$PSScriptRoot/Launch.ps1"
Initialize-InfraPulseQa
Set-InfraPulseFixturePasswords
$env:ConnectionStrings__InfraPulse=$env:ConnectionStrings__InfraPulse.Replace('S01_Sandbox','S05_Sandbox')
$env:INFRAPULSE_DEMO=$null
$env:S05_QA='1'
$env:S05_MANUAL_SWEEP='1'
$env:AI_SERVICE_URL='http://127.0.0.1:8115'
$env:JWT_ACCESS_TOKEN_EXPIRATION_MS='3000000'
function Assert-SprintExit {if($LASTEXITCODE){throw "Sprint 05 verification stopped ($LASTEXITCODE)"}}
$env:S02_MOBILE_PORT='8182'
$env:S01_BROWSER='1'
$env:S03_DIR=Join-Path $env:LOCALAPPDATA 'InfraPulse QA S05'
[IO.Directory]::CreateDirectory($env:S03_DIR)|Out-Null
if($Build){
    dotnet build backend -c Release -o backend/bin/Site/net10.0
    Assert-SprintExit
    npm.cmd run build
    Assert-SprintExit
}
if($Setup){
    $env:S03_RUN="q"+[guid]::NewGuid().ToString("N").Substring(0,8)
    $env:S03_PASS=[guid]::NewGuid().ToString('N')
    dotnet backend/bin/Site/net10.0/InfraPulse.dll --dry-run
    Assert-SprintExit
    dotnet backend/bin/Site/net10.0/InfraPulse.dll --s03-fixture
    Assert-SprintExit
    $env:S03_PASS|ConvertTo-SecureString -AsPlainText -Force|ConvertFrom-SecureString|Set-Content "$env:S03_DIR/scenario.dpapi"
    Set-Content "$env:S03_DIR/scenario.id" $env:S03_RUN
}else{
    $env:S03_RUN=Get-Content "$env:S03_DIR/scenario.id"
    $env:S03_PASS=[Net.NetworkCredential]::new('',(Get-Content "$env:S03_DIR/scenario.dpapi"|ConvertTo-SecureString)).Password
}

$env:S05_CLOCK=Join-Path $env:S03_DIR 'now.txt'
if($Setup){[IO.File]::WriteAllText($env:S05_CLOCK,[DateTimeOffset]::UtcNow.ToString('o'))}
$env:S05_ROLLBACK_OP=[guid]::NewGuid().ToString()
$servers=@()
try{
    if(!$Client){$servers+=Start-InfraPulseApi 8182 Site}
    if($Listen){
        $servers+=Start-InfraPulseApi 8183 Site
        Set-Content "$env:S03_DIR/running" $env:S05_ROLLBACK_OP
        while(Test-Path "$env:S03_DIR/running"){Start-Sleep 1}
    }
    if($Client){$env:S05_ROLLBACK_OP=Get-Content "$env:S03_DIR/running"}
    if($Setup){
        Assert-InfraPulsePort 8115
        .venv/Scripts/python.exe tests/s05-vision.py
        Assert-SprintExit
    }
    if($Check){
        if(!$Client){$servers+=Start-InfraPulseApi 8183 Site}
        node tests/s05.mjs
        Assert-SprintExit
    }
    if($Reopen){
        node tests/s05.mjs reopen
        Assert-SprintExit
    }
    if($Anonymous){
        node tests/routes.mjs
        Assert-SprintExit
    }
    if($Stale){
        $env:S05_STALE='1'
        node tests/startup.mjs dist/frontend/browser --s05
        Assert-SprintExit
        $env:S05_STALE=$null
    }
    if($Browser){
        node tests/startup.mjs dist/frontend/browser --s05
        Assert-SprintExit
    }
}finally{foreach($api in $servers){if(!$api.HasExited){$api.Kill();$api.WaitForExit()}}}
