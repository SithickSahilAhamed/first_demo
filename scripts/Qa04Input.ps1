param(
    [Parameter(Mandatory)][ValidatePattern('^(author|reviewer|engineer|issuer|manager|sponsor|planner|road|utility|vendor|viewer|tender)[ab]$')][string]$Member,
    [Parameter(Mandatory)][ValidateSet('Email','Password','Verification')][string]$Field)
. "$PSScriptRoot/Qa.ps1"
$dir=Join-Path $env:LOCALAPPDATA 'InfraPulse QA S04'
$run=Get-Content -LiteralPath "$dir/scenario.id"
if($run -cnotmatch '^q[0-9a-f]{8}$'){throw 'Run Sprint04.ps1 in the approved QA environment first.'}
$name=$run+$Member.ToLowerInvariant()
switch($Field){
    Email { Set-Clipboard -Value "$name@example.invalid" }
    Password {
        $secure=Get-Content -LiteralPath "$dir/scenario.dpapi"|ConvertTo-SecureString
        Set-Clipboard -Value ([Net.NetworkCredential]::new('',$secure).Password)
    }
    Verification {
        $vault=Import-Clixml -LiteralPath $secretPath
        $encoding=[Text.Encoding]::UTF8
        $mac=[Security.Cryptography.HMACSHA256]::new($encoding.GetBytes([Net.NetworkCredential]::new('',$vault.factor).Password))
        try{
            $slot=[math]::Floor([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()/30)
            $hash=$mac.ComputeHash($encoding.GetBytes("s01-${name}:$slot"))
            Set-Clipboard -Value (([BitConverter]::ToString($hash) -replace '-','').Substring(0,12).ToLowerInvariant())
        }finally{$mac.Dispose()}
    }
}
Write-Host 'Paste only into the isolated QA application. Clear the clipboard afterwards.'
