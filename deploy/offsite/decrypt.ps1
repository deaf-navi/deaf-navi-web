param([Parameter(Mandatory)][string]$Cipher,[Parameter(Mandatory)][string]$OutputZip,[Parameter(Mandatory)][string]$Root)
$ErrorActionPreference='Stop'
$raw=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes((Join-Path $Root 'keys/recipient.dpapi')),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
$rsa=[Security.Cryptography.RSA]::Create()
$envelope=Join-Path (Join-Path $Root 'temp') ([IO.Path]::GetRandomFileName())
try {
    $read=0
    $rsa.ImportPkcs8PrivateKey($raw,[ref]$read)
    $pass=[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
    $pbe=[Security.Cryptography.PbeParameters]::new([Security.Cryptography.PbeEncryptionAlgorithm]::Aes256Cbc,[Security.Cryptography.HashAlgorithmName]::SHA256,200000)
    [IO.File]::WriteAllText($envelope,$rsa.ExportEncryptedPkcs8PrivateKeyPem($pass,$pbe),[Text.Encoding]::ASCII)
    $start=[Diagnostics.ProcessStartInfo]::new()
    $start.FileName=Join-Path $env:ProgramFiles 'Git/mingw64/bin/openssl.exe'
    $start.UseShellExecute=$false
    $start.CreateNoWindow=$true
    $start.RedirectStandardInput=$true
    foreach ($arg in @('cms','-decrypt','-binary','-stream','-inform','DER','-in',$Cipher,'-inkey',$envelope,'-passin','stdin','-recip',(Join-Path $Root 'keys/recipient.pem'),'-out',$OutputZip)) { $start.ArgumentList.Add($arg) }
    $p=[Diagnostics.Process]::Start($start)
    try {
        $p.StandardInput.WriteLine($pass)
        $p.StandardInput.Close()
        $p.WaitForExit()
        if($p.ExitCode -ne 0) {throw 'Ciphertext verification failed'}
    } finally {$p.Dispose()}
} finally {
    $rsa.Dispose()
    [Array]::Clear($raw,0,$raw.Length)
    if([IO.File]::Exists($envelope)){[IO.File]::Delete($envelope)}
}
