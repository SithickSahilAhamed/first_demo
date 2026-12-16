param([switch]$Browser,[switch]$Reuse,[switch]$Build,[switch]$ResumeBrowser)
Set-Location (Join-Path $PSScriptRoot '..')
. "$PSScriptRoot/Qa.ps1"
. "$PSScriptRoot/Launch.ps1"
Initialize-InfraPulseQa
Set-InfraPulseFixturePasswords
function Assert-SprintExit {if($LASTEXITCODE){throw "Sprint 04 verification stopped ($LASTEXITCODE)"}}
$env:S02_MOBILE_PORT='8182'
$env:S01_BROWSER='1'
$env:S03_DIR=Join-Path $env:LOCALAPPDATA 'InfraPulse QA S04'
[IO.Directory]::CreateDirectory($env:S03_DIR)|Out-Null
if($Build){
    dotnet build backend -c Release -o backend/bin/S04/net10.0
    Assert-SprintExit
    npm.cmd run build
    Assert-SprintExit
}
if(!$Reuse -and !$ResumeBrowser){
    $env:S03_RUN="q"+[guid]::NewGuid().ToString("N").Substring(0,8)
    $env:S03_PASS=[guid]::NewGuid().ToString('N')
    dotnet backend/bin/S04/net10.0/InfraPulse.dll --s03-fixture
    Assert-SprintExit
    $env:S03_PASS|ConvertTo-SecureString -AsPlainText -Force|ConvertFrom-SecureString|Set-Content "$env:S03_DIR/scenario.dpapi"
    Set-Content "$env:S03_DIR/scenario.id" $env:S03_RUN
}else{
    $env:S03_RUN=Get-Content "$env:S03_DIR/scenario.id"
    $env:S03_PASS=[Net.NetworkCredential]::new('',(Get-Content "$env:S03_DIR/scenario.dpapi"|ConvertTo-SecureString)).Password
}
function Invoke-SprintApi([string]$Phase){
    Assert-InfraPulsePort 8115
    $env:AI_SERVICE_URL='http://127.0.0.1:8115'
    $child=Start-InfraPulseApi 8182 S04
    try{
        .venv/Scripts/python.exe tests/s04-vision.py $Phase $Browser.IsPresent
        Assert-SprintExit

    }finally{if(!$child.HasExited){$child.Kill();$child.WaitForExit()}}
}
if($ResumeBrowser){Invoke-SprintApi 'browser'}elseif(!$Reuse){Invoke-SprintApi 'exercise'}
function Read-SprintEvidence {
    $result=dotnet backend/bin/S04/net10.0/InfraPulse.dll --s04-evidence
    Assert-SprintExit
    $result | Write-Host
    return ($result -join '')
}
$before=Read-SprintEvidence
dotnet backend/bin/S04/net10.0/InfraPulse.dll --s03-rollback
Assert-SprintExit
Invoke-SprintApi 'reopen'
if((Read-SprintEvidence) -ne $before){ throw "SQL evidence changed after restart" }
