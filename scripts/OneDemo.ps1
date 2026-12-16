param(
    [ValidateSet('Prepare','Serve','Check')][string]$Mode='Serve',
    [switch]$AllRoles
)
Set-Location (Join-Path $PSScriptRoot '..')
. "$PSScriptRoot/Launch.ps1"
$dir=Join-Path $env:LOCALAPPDATA 'InfraPulse QA S06 Day1'
. "$PSScriptRoot/Qa.ps1"
Initialize-InfraPulseQa
$Port=4282
$env:INFRAPULSE_ONE_DEMO='1'
$env:INFRAPULSE_ONE_ALL_ROLES=if($AllRoles){'1'}else{$null}
$env:INFRAPULSE_DEMO=$null
$env:INFRAPULSE_FIELD_DIRECTORY=(Get-Content -LiteralPath "$dir/scenario.id" -Raw).Trim()
$env:ConnectionStrings__InfraPulse='Server=.\SQLEXPRESS;Database=InfraPulse_OneDemo;Integrated Security=True;TrustServerCertificate=True;Connect Timeout=8'
# Separate ephemeral signing keys. Restarting invalidates existing access tokens.
$env:INFRAPULSE_JWT_SECRET=[guid]::NewGuid().ToString()+[guid]::NewGuid().ToString()
$env:SERVER_PORT=$Port
$env:AI_SERVICE_URL='http://127.0.0.1:8115'
$env:JWT_ACCESS_TOKEN_EXPIRATION_MS='3600000'
$env:S05_CLOCK=Join-Path $dir 'one-demo-clock.txt'
$env:S05_MANUAL_SWEEP='1'
$env:S05_QA='1'
$api='backend/bin/OneExample/net10.0/InfraPulse.dll'
if($Mode -eq 'Prepare'){
    dotnet $api --prepare-one
    if($LASTEXITCODE){throw 'Could not prepare the example. No existing scenario was replaced.'}
    $when=sqlcmd -S '.\SQLEXPRESS' -C -E -d InfraPulse_OneDemo -h -1 -W -b -Q 'SET NOCOUNT ON; SELECT CONVERT(varchar(40),DATEADD(minute,1,[Start]),127) FROM dbo.reservations'
    if($LASTEXITCODE -or @($when).Count -ne 1){throw 'Expected one reserved shift.'}
    [IO.File]::WriteAllText($env:S05_CLOCK,([DateTimeOffset]::Parse($when.Trim())).ToUniversalTime().ToString('o'))
    return
}
if(!(Test-Path -LiteralPath $env:S05_CLOCK)){throw 'Prepare the example first.'}
if($Mode -eq 'Check'){dotnet $api --validate;exit $LASTEXITCODE}
Assert-InfraPulsePort $Port
dotnet $api
exit $LASTEXITCODE
