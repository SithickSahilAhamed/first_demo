# Optional forwarding for the existing local QA web listener. Only generated output changes.
param([ValidateSet('Enable','Restore')][string]$Mode='Enable')
$ErrorActionPreference='Stop'
$folder=Join-Path $PSScriptRoot '..\dist\field'
$index=Join-Path $folder 'browser\index.html'
$backup=Join-Path $folder 'before-one-demo.html'
$marker='<!-- InfraPulse single-example launcher -->'
$current=[IO.File]::ReadAllText($index)
if($Mode -eq 'Restore'){
    if(!$current.StartsWith($marker)){throw 'No one-example redirect is installed.'}
    Copy-Item -LiteralPath $backup -Destination $index
    return
}
$setup=Invoke-RestMethod 'http://127.0.0.1:4282/api/health/setup'
if(!$setup.qa -or $setup.code -ne 'READY' -or $setup.demoAccounts.Count -notin 4,12 -or ($setup.demoAccounts.alias -join ',') -notmatch '^managera,vendora,leada,engineera(,|$)'){throw 'Start the single example first.'}
if($current.StartsWith($marker)){return}
if((Test-Path -LiteralPath $backup) -and (Get-FileHash -LiteralPath $backup).Hash -ne (Get-FileHash -LiteralPath $index).Hash){
    throw 'A different version of the original page is already saved.'
}
if(!(Test-Path -LiteralPath $backup)){Copy-Item -LiteralPath $index -Destination $backup}
$page='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>InfraPulse</title><meta http-equiv="refresh" content="0;url=http://localhost:4282/login"></head><body><a href="http://localhost:4282/login">Open InfraPulse</a></body></html>'
[IO.File]::WriteAllText($index, $marker+$page)
