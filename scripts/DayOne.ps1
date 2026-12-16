param([ValidateSet('CapSeed','Cap','Amend','Release','Revoked','StateBefore','StateAfter','Upgrade','RestoreCheck','Field','Accounts','Exercise','Joint','Showcase','Cold','Queue','Prepare','Serve','Web','Vision','Orders','Book','Browser','Check','Reopen','Profile','Baseline','After','Snapshot','Race','Pilot','Probe','Mobile','Tour','Boundary','Walk','Review','Inspect','Delta','Advance','Active','Stress','Repeat','Cases','Checks','Dress','Backdrop','Chain','Portfolio','Offline','Final','Proof','SpatialSeed','Spatial','Routes','Keys')][string]$Mode,[ValidateSet('Field','FinalQA','FieldNext','LastQA','FieldLogin','DemoFill')][string]$BuildName='DemoFill',[int]$Port=8196,[string]$Role,[ValidateRange(1,60)][int]$Minutes=5)
Set-Location (Join-Path $PSScriptRoot '..')
. "$PSScriptRoot/Launch.ps1"
. "$PSScriptRoot/Qa.ps1"
Initialize-InfraPulseQa
Set-InfraPulseFixturePasswords
$dir=Join-Path $env:LOCALAPPDATA 'InfraPulse QA S06 Day1'
[IO.Directory]::CreateDirectory($dir)|Out-Null
$env:ConnectionStrings__InfraPulse=$env:ConnectionStrings__InfraPulse.Replace("S01_Sandbox","S05_Sandbox")
$env:INFRAPULSE_DEMO=$null
$env:S05_MANUAL_SWEEP='1'
$env:S05_QA='1'
$env:S02_MOBILE_PORT='8182'
$env:S01_BROWSER='1'
$env:S03_DIR=$dir
$env:DAY_EVIDENCE="$pwd/qa-evidence/field"
$env:FIELD_API='8196'
$env:SERVER_PORT=$Port
$env:AI_SERVICE_URL='http://127.0.0.1:8115'
$env:JWT_ACCESS_TOKEN_EXPIRATION_MS='3600000'
$env:S05_CLOCK="$dir/clock.txt"
$env:DAY_ONE_FIXTURE='1'
$env:S05_ROLLBACK_OP='7f9b6152-a982-466f-87b9-832987e04225'
$api="backend/bin/$BuildName/net10.0/InfraPulse.dll"
function Assert-DayResult {if($LASTEXITCODE){throw "Command failed ($LASTEXITCODE)"}}
if($Mode -in 'CapSeed','Cap','Amend','Release','Revoked'){
    $dir=Join-Path $dir 'limit'
    [IO.Directory]::CreateDirectory($dir)|Out-Null
    $env:S03_DIR=$dir
    $env:FIELD_ORDER=$Mode
    if($Mode -eq 'CapSeed'){
        if(Test-Path "$dir/scenario.id"){throw 'Already provisioned'}
        $env:S03_RUN='q'+[guid]::NewGuid().ToString('N').Substring(0,8)
        $env:S03_PASS=[guid]::NewGuid().ToString('N')
        dotnet $api --s03-fixture
        Assert-DayResult
        $env:S03_PASS|ConvertTo-SecureString -AsPlainText -Force|ConvertFrom-SecureString|Set-Content "$dir/scenario.dpapi"
        Set-Content "$dir/scenario.id" $env:S03_RUN
    }
    $env:S03_RUN=Get-Content "$dir/scenario.id"
    $env:S03_PASS=[Net.NetworkCredential]::new('',(Get-Content "$dir/scenario.dpapi"|ConvertTo-SecureString)).Password
    if($Mode -in 'CapSeed','Amend'){node tests/day-orders.mjs}
    else{node tests/day-flow.mjs $Mode.ToLowerInvariant()}
    exit $LASTEXITCODE
}
if($Mode -in 'SpatialSeed','Spatial'){
    $dir=Join-Path $dir 'spatial'
    [IO.Directory]::CreateDirectory($dir)|Out-Null
    $env:S03_DIR=$dir
    $env:DAY_ONE_FIXTURE=$null
    $env:DAY_SPATIAL='1'
    if($Mode -eq 'SpatialSeed'){
        if(Test-Path "$dir/scenario.id"){throw 'Already provisioned'}
        $env:S03_RUN='q'+[guid]::NewGuid().ToString("N").Substring(0,8)
        $env:S03_PASS=[guid]::NewGuid().ToString('N')
        dotnet $api --s03-fixture
        Assert-DayResult
        $env:S03_PASS|ConvertTo-SecureString -AsPlainText -Force|ConvertFrom-SecureString|Set-Content "$dir/scenario.dpapi"
        Set-Content "$dir/scenario.id" $env:S03_RUN
        node tests/s05-setup.mjs
        exit $LASTEXITCODE
    }
    $env:S03_RUN=Get-Content "$dir/scenario.id"
    $env:S03_PASS=[Net.NetworkCredential]::new('',(Get-Content "$dir/scenario.dpapi"|ConvertTo-SecureString)).Password
    node tests/s05.mjs booking-only
    Assert-DayResult
    foreach($test in 'S05-09-10-11','S05-06-split','S05-06-boundary'){
        $env:S05_ONLY=$test
        node tests/s05.mjs
        Assert-DayResult
    }
    return
}
if($Mode -eq 'Advance'){
    if(!(Test-Path -LiteralPath "$dir/scenario.id" -PathType Leaf) -or !(Test-Path -LiteralPath $env:S05_CLOCK -PathType Leaf)){throw 'Local QA scenario required'}
    $time=[DateTimeOffset]::Parse([IO.File]::ReadAllText($env:S05_CLOCK)).AddMinutes($Minutes).ToUniversalTime().ToString('o')
    [IO.File]::WriteAllText($env:S05_CLOCK,$time)
    Write-Host "Local QA site clock UTC $time"
    return
}
if($Mode -eq 'Upgrade'){
    dotnet $api --day-migration
    Assert-DayResult
    return
}
if($Mode -eq 'Routes'){$env:DAY_ASSEMBLY=$api;node tests/routes.mjs;exit $LASTEXITCODE}
if($Mode -eq 'Vision'){
    Set-Location ai-service
    ..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8115
    exit $LASTEXITCODE
}
if($Mode -eq 'Web'){node tests/day-web.mjs;exit $LASTEXITCODE}
if($Mode -eq 'Prepare'){
    if(Test-Path "$dir/scenario.id"){throw "Already provisioned"}
    dotnet $api --day-migration
    Assert-DayResult
    $env:S03_RUN="q"+[guid]::NewGuid().ToString("N").Substring(0,8)
    $env:S03_PASS=[guid]::NewGuid().ToString('N')
    dotnet $api --s03-fixture
    Assert-DayResult
    $env:S03_PASS|ConvertTo-SecureString -AsPlainText -Force|ConvertFrom-SecureString|Set-Content "$dir/scenario.dpapi"
    Set-Content "$dir/scenario.id" $env:S03_RUN
    [IO.File]::WriteAllText($env:S05_CLOCK,[DateTimeOffset]::UtcNow.ToString('o'))
    return
}
if($Mode -eq 'Serve'){
    Assert-InfraPulsePort $Port
    $env:INFRAPULSE_FIELD_DIRECTORY=$null
    if(Test-Path -LiteralPath "$dir/scenario.id" -PathType Leaf){
        $env:INFRAPULSE_FIELD_DIRECTORY=(Get-Content -LiteralPath "$dir/scenario.id" -Raw).Trim()
    }
    dotnet $api
    exit $LASTEXITCODE
}
$env:S03_RUN=Get-Content "$dir/scenario.id"
$env:S03_PASS=[Net.NetworkCredential]::new('',(Get-Content "$dir/scenario.dpapi"|ConvertTo-SecureString)).Password
if($Mode -eq 'Keys'){
    if($Role -notin 'engineera','reviewera','sponsora','roada','utilitya','issuera','managera','plannera','vendora','vendorb','vendorc','leada','verifiera','coordinatora'){throw "Choose a QA alias"}
    $name=$env:S03_RUN+$Role
    $mac=[Security.Cryptography.HMACSHA256]::new([Text.Encoding]::UTF8.GetBytes($env:INFRAPULSE_QA_FACTOR))
    $period=[Math]::Floor([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()/30)
    $code=[BitConverter]::ToString($mac.ComputeHash([Text.Encoding]::UTF8.GetBytes("s01-${name}:$period"))).Replace('-','').Substring(0,12).ToLowerInvariant()
    Write-Host "$name@example.invalid" $env:S03_PASS $code
    return
}
if($Mode -eq 'Orders'){node tests/day-orders.mjs}
elseif($Mode -in 'Browser','After','Pilot','Mobile','Tour','Portfolio','Dress','Offline','Walk','Showcase','Cold','Queue'){node tests/day-browser.mjs dist/field/browser $Mode.ToLowerInvariant()}
else{node tests/day-flow.mjs $Mode.ToLowerInvariant()}
Assert-DayResult






