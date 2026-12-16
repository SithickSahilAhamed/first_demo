param([ValidateSet('Seed','Serve','Web','Password','Test','Reset','Verify','Vision')][string]$Mode='Serve',[string]$Alias,[switch]$FullDemo)
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$root=(Get-Location).Path
$env:DOTNET_ROOT="$root\.dotnet"
$env:Path="$env:DOTNET_ROOT;$env:Path"
$env:DOTNET_ENVIRONMENT='QA'
$env:ASPNETCORE_ENVIRONMENT='QA'
$env:INFRAPULSE_DEMO='S06'
$env:INFRAPULSE_JOURNEY=if($Mode -eq 'Serve' -and !$FullDemo){'P01'}else{''}
$env:SERVER_PORT='8266'
$env:AI_SERVICE_URL='http://127.0.0.1:8066'
if($Mode -eq 'Vision'){
    $file="$root\ai-service\weights\yolov8n.onnx"
    if(!(Test-Path -LiteralPath $file)){
        New-Item -ItemType Directory -Force "$root\ai-service\weights" | Out-Null
        $ProgressPreference='SilentlyContinue'
        Invoke-WebRequest -UseBasicParsing -Uri 'https://huggingface.co/salim4n/yolov8n-detect-onnx/resolve/98100409491fa67f62a2e780a4efe485b86dfd0b/yolov8n-onnx-web/yolov8n.onnx' -OutFile "$file.part"
        if((Get-FileHash "$file.part").Hash -ne '162ec5e9d2886fc411e4b81811c731e81a72c8f85571de1e0ab040833d92d4f2'){throw 'Unexpected YOLO model checksum'}
        Move-Item -LiteralPath "$file.part" -Destination $file
    }
    Set-Location "$root\ai-service"
    & "$root\.venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8066
    return
}
$env:CORS_ALLOWED_ORIGINS='http://127.0.0.1:4266'
$env:INFRAPULSE_JWT_SECRET=[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N')
$folder=New-Item -ItemType Directory -Force "$root\qa-evidence\s06"
$path="$folder\operator.local.json"
if ($Mode -eq 'Reset' -or (!(Test-Path $path) -and $Mode -eq 'Seed')) {
    $bytes=New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $secret=ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
    $config=@{database='InfraPulse_S06_Demo_'+[guid]::NewGuid().ToString('N').Substring(0,8);epoch=[datetime]::UtcNow.ToString('yyyy-MM-dd');key=(ConvertFrom-SecureString $secret)}
    if(Test-Path $path){Copy-Item $path "$folder\archive-$([guid]::NewGuid()).local.json"}
    $config | ConvertTo-Json | Set-Content -Encoding ASCII $path
    $Mode='Seed'
}
$config=Get-Content -Raw $path | ConvertFrom-Json
$db=$config.database
if($db -cnotmatch '^InfraPulse_S06_Demo_[a-f0-9]{8}$'){throw "Invalid demo target"}
$env:ConnectionStrings__InfraPulse="Server=.\SQLEXPRESS;Database=$db;Integrated Security=true;TrustServerCertificate=True"
$env:S06_EPOCH=$config.epoch
if($Mode -in @('Password','Seed','Test')){
    $env:S06_SEED_KEY=[Net.NetworkCredential]::new('',(ConvertTo-SecureString $config.key)).Password
}
if($Mode -eq 'Password'){
    if($Alias -notmatch '^[a-z]+$'){throw 'Specify account alias'}
    $mac=[Security.Cryptography.HMACSHA256]::new([Convert]::FromBase64String($env:S06_SEED_KEY))
    [Convert]::ToBase64String($mac.ComputeHash([Text.Encoding]::UTF8.GetBytes($Alias.ToLowerInvariant())))
    return
}
if($Mode -eq 'Seed'){
    dotnet build backend --no-restore -v:q -o backend/bin/S06/net10.0
    if($LASTEXITCODE){throw 'Build failed'}
    dotnet backend/bin/S06/net10.0/InfraPulse.dll --seed-demo
    if($LASTEXITCODE){throw 'Seed failed'}
    Write-Output $db
}
if($Mode -eq 'Serve'){dotnet backend/bin/S06/net10.0/InfraPulse.dll}
if($Mode -eq 'Web'){node node_modules/@angular/cli/bin/ng.js serve --proxy-config proxy.s06.json --port 4266 --host 127.0.0.1 --no-live-reload}
if($Mode -eq 'Test'){node tests/s06.mjs; if($LASTEXITCODE){throw 'Tests failed'}}
if($Mode -eq 'Verify'){sqlcmd -S '.\SQLEXPRESS' -E -C -d $db -b -W -i scripts/s06.sql}
