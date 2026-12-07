param([Parameter(Mandatory)][string]$PrivateRoot)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Windows required' }
$expected = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'DeafNavi/OffsiteVault'
if ([IO.Path]::GetFullPath($PrivateRoot) -ne [IO.Path]::GetFullPath($expected)) { throw 'Unexpected private location' }
if (-not (Test-Path -LiteralPath $PrivateRoot)) { New-Item -ItemType Directory -Path $PrivateRoot -Force | Out-Null }
if ((Get-Item -LiteralPath $PrivateRoot).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)) { throw 'Private directory must be local' }
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
$system = [Security.Principal.SecurityIdentifier]::new('S-1-5-18')
$acl = [Security.AccessControl.DirectorySecurity]::new()
$acl.SetOwner($sid)
$acl.SetAccessRuleProtection($true,$false)
foreach ($identity in @($sid,$system)) {
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($identity,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
}
Set-Acl -LiteralPath $PrivateRoot -AclObject $acl
foreach($sub in @('keys','store','receipts','bin','temp')) {
    $p=Join-Path $PrivateRoot $sub
    if(-not (Test-Path -LiteralPath $p)) { New-Item -ItemType Directory -Path $p | Out-Null }
    if ((Get-Item -LiteralPath $p).Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)) {throw 'Unexpected link'}
}
$keys=Join-Path $PrivateRoot 'keys'
$private=Join-Path $keys 'recipient.dpapi'
$public=Join-Path $keys 'recipient.pem'
if ((Test-Path $private) -ne (Test-Path $public)) {throw 'Incomplete recipient pair; preserve existing files'}
if (-not (Test-Path $private)) {
    $rsa=[Security.Cryptography.RSA]::Create(3072)
    try {
        $req=[Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=Deaf Navi offsite recovery',$rsa,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
        $cert=$req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddDays(-1),[DateTimeOffset]::UtcNow.AddYears(20))
        $raw=$rsa.ExportPkcs8PrivateKey()
        try {
            $protected=[Security.Cryptography.ProtectedData]::Protect($raw,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
            [IO.File]::WriteAllBytes($private,$protected)
            [IO.File]::WriteAllText($public,$cert.ExportCertificatePem(),[Text.Encoding]::ASCII)
        } finally { [Array]::Clear($raw,0,$raw.Length); $cert.Dispose() }
    } finally { $rsa.Dispose() }
}
$sshKey=Join-Path $keys 'transfer'
if (-not (Test-Path $sshKey)) {
    & "$env:WINDIR/System32/OpenSSH/ssh-keygen.exe" -q -t ed25519 -N '' -C 'deafnavi-offsite-readonly' -f $sshKey
    if($LASTEXITCODE -ne 0){throw 'Failed to create read-only transfer key'}
}
if (-not (Test-Path "$sshKey.pub")) {throw 'Missing transfer public key'}
Write-Output 'Private directory and local identities ready'
