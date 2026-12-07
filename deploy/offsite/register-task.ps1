$ErrorActionPreference='Stop'
$root=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'DeafNavi/OffsiteVault'
$name='Deaf Navi Offsite Backup'
$user=[Security.Principal.WindowsIdentity]::GetCurrent().Name
$python=Join-Path $env:LOCALAPPDATA 'Python/pythoncore-3.14-64/pythonw.exe'
if(-not (Test-Path -LiteralPath $python -PathType Leaf)){throw 'Missing scheduled Python'}
$action=New-ScheduledTaskAction -Execute $python -Argument ('-I "'+(Join-Path $root 'bin/client.py')+'" pull') -WorkingDirectory $root
$principal=New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$daily=New-ScheduledTaskTrigger -Daily -At '05:20'
$login=New-ScheduledTaskTrigger -AtLogOn -User $user
$login.Delay='PT1M'
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 15) -ExecutionTimeLimit (New-TimeSpan -Minutes 45)
$description='Deaf Navi encrypted backup pull to the private PC vault and My Drive.'
$existing=Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
if($existing -and ($existing.Description -ne $description -or $existing.Actions[0].Execute -ne $python)){throw 'An unrelated scheduled task has this name'}
Register-ScheduledTask -TaskName $name -Action $action -Principal $principal -Trigger @($daily,$login) -Settings $settings -Description $description -Force | Out-Null
Start-ScheduledTask -TaskName $name
Write-Output 'Scheduled transfer registered and started'
