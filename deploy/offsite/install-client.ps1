param([Parameter(Mandatory)][string]$Source,[Parameter(Mandatory)][string]$HostName,[Parameter(Mandatory)][string]$DriveFolder,[Parameter(Mandatory)][string]$DriveId)
$ErrorActionPreference='Stop'
$root=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'DeafNavi/OffsiteVault'
$bin=Join-Path $root 'bin'
$python=Join-Path $env:LOCALAPPDATA 'Python/pythoncore-3.14-64/python.exe'
if(-not [IO.File]::Exists($python)){throw 'Missing installed Python'}
if(-not [IO.Directory]::Exists($DriveFolder)){throw 'Drive folder not synchronized'}
foreach($file in @('client.py','decrypt.ps1','retention.py','RECOVERY.md','RETENTION.md')){
    Copy-Item -LiteralPath (Join-Path $Source "offsite/$file") -Destination (Join-Path $bin $file) -Force
}
Copy-Item -LiteralPath (Join-Path $Source 'admin-vault.py') -Destination (Join-Path $bin 'admin-vault.py') -Force
$hostFile=Join-Path $env:USERPROFILE '.ssh/known_hosts'
$matches=@(& "$env:WINDIR/System32/OpenSSH/ssh-keygen.exe" -F $HostName -f $hostFile | Where-Object {$_ -and -not $_.StartsWith('#')})
if($LASTEXITCODE -ne 0 -or -not $matches.Count){throw 'An independently trusted SSH host key is required'}
$pin=Join-Path $root 'keys/known_hosts'
if(Test-Path -LiteralPath $pin) {
    if(Compare-Object @(Get-Content -LiteralPath $pin) $matches){throw 'Host pin changed; review manually'}
} else {[IO.File]::WriteAllLines($pin,[string[]]$matches,[Text.Encoding]::ASCII)}
$identity= & $python -I -c 'import os,sys,json; s=os.stat(sys.argv[1]); print(json.dumps([s.st_dev,s.st_ino]))' $DriveFolder
if($LASTEXITCODE){throw 'Folder identity unavailable'}
$config=[ordered]@{host=$HostName;drive_path=$DriveFolder;drive_folder_id=$DriveId;drive_identity=($identity|ConvertFrom-Json)}
$cf=Join-Path $root 'config.json'
if(Test-Path -LiteralPath $cf) {
    $before=Get-Content -Raw $cf|ConvertFrom-Json
    if($before.host -ne $HostName -or $before.drive_folder_id -ne $DriveId -or $before.drive_path -ne $DriveFolder -or ($before.drive_identity -join ',') -ne ($config.drive_identity -join ',')){throw 'Existing destination identity differs'}
} else {[IO.File]::WriteAllText($cf,($config|ConvertTo-Json -Compress),[Text.UTF8Encoding]::new($false))}
Write-Output 'PC restore tool, pinned host key and Drive folder binding installed'
