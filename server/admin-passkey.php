<?php
declare(strict_types=1);

// One current credential and one independent, high-entropy offline recovery secret per account.
function passkey_schema(): void {
    db()->exec('CREATE TABLE IF NOT EXISTS admin_passkeys (
        user_id INTEGER PRIMARY KEY REFERENCES users(id), credential TEXT NOT NULL UNIQUE,
        public_key TEXT NOT NULL, user_handle TEXT NOT NULL, counter INTEGER NOT NULL, recovery_hash TEXT NOT NULL, updated_at TEXT NOT NULL)');
}
function passkey_record(int $id): ?array {
    passkey_schema();
    return query('SELECT * FROM admin_passkeys WHERE user_id=?',[$id])->fetch() ?: null;
}
function admin_reauthenticate(array $user): void {
    rate_limit('admin_reauth',10,900);
    if (!password_verify(input($_POST,'current_password',256),$user['password_hash'])) fail('ご自身の現在のパスワードを確認してください。',403);
}
function admin_reauth_field(): string {
    return '<label>ご自身の現在のパスワード<input type="password" name="current_password" autocomplete="current-password" required></label>';
}
function admin_protected_change(array $actor,callable $write): void {
    db()->exec('BEGIN IMMEDIATE');
    try {
        $current=require_user(true);
        if ($current['id']!==$actor['id'] || $current['version']!==$actor['version'] || $current['must_change']) fail('ログインをやり直してください。',403);
        $write();
        db()->exec('COMMIT');
    } catch(Throwable $e) {db()->exec('ROLLBACK');throw $e;}
}
function admin_complete_login(array $user): void {
    session_regenerate_id(true);
    $_SESSION=['csrf'=>uid(),'user_id'=>$user['id'],'version'=>$user['version'],'issued'=>time(),'last_active'=>time()];
    admin_login_issue($user);
    audit('login');
}
function admin_after_password(array $user): void {
    admin_login_revoke();
    db()->exec('BEGIN IMMEDIATE');
    try {
        $fresh=query('SELECT * FROM users WHERE id=? AND version=? AND active=1',[$user['id'],$user['version']])->fetch();
        if (!$fresh) fail('ログインをやり直してください。',403);
        $key=passkey_record((int)$fresh['id']);
        if (!$key) {
            admin_complete_login($fresh);
        } else {
            session_regenerate_id(true);
            $_SESSION=['csrf'=>uid(),'passkey_login'=>['id'=>$fresh['id'],'version'=>$fresh['version'],
                'credential'=>$key['credential'],'until'=>time()+600]];
        }
        db()->exec('COMMIT');
    } catch(Throwable $e) {db()->exec('ROLLBACK');throw $e;}
}
function passkey_pending(): ?array {
    $login=$_SESSION['passkey_login']??null;
    if (!$login || time()>=$login['until']) return null;
    $u=query('SELECT * FROM users WHERE id=? AND active=1 AND version=?',[$login['id'],$login['version']])->fetch();
    if (!$u) return null;
    $key=passkey_record((int)$u['id']);
    return $key && hash_equals($key['credential'],$login['credential']) ? $u : null;
}
function passkey_page(bool $pending,bool $registered=false): string {
    $out='<section class="admin-panel dn-login" data-passkey>'.csrf();
    if ($pending) {
        $out.='<h2>パスキーで本人確認</h2><button type="button" data-begin="login">パスキーを使う</button>'
            .'<details><summary>登録した端末を紛失した場合</summary><p>保管した復旧コードで、新しい端末のパスキーを登録できます。完了すると以前のパスキー・復旧コード・全端末のログインは失効します。</p>'
            .'<label>保管した復旧コード<input name="recovery" autocomplete="off" spellcheck="false"></label><button type="button" data-begin="recover">新しい端末で復旧する</button></details>';
    } elseif ($registered) {
        $out.='<h2>パスキー登録済み</h2><p>現在ログイン中の端末は引き続き使えます。新しいログインでは、パスワードに続いて端末で本人確認します。端末を紛失した場合は新しい端末のログイン画面で復旧コードを使用してください。</p>';
    } else {
        $out.='<h2>パスキーを登録</h2><p>新しい端末でのログインを保護します。端末を紛失したときに備え、登録前に復旧コードを端末とは別の安全な場所に保管してください。</p>'
            .admin_reauth_field().'<button type="button" data-begin="enroll">復旧コードを用意する</button>';
    }
    if (!$registered) $out.='<div data-save-code hidden><p>この新しい復旧コードを保管してください。登録後には再表示できません。</p>'
        .'<p><code data-code></code></p><label>保存したコードの末尾6文字（ハイフンを除く）<input name="suffix" maxlength="6" autocomplete="off" spellcheck="false"></label>'
        .'<button type="button" data-register>保存してパスキーを登録</button></div><p role="status" data-feedback></p>'
        .'<noscript>パスキーを使用するにはJavaScriptを有効にしてください。</noscript><script src="/admin-passkey.js?v=1" defer></script>';
    return $out.'</section>';
}
function passkey_code_input(string $value): string {
    $wide=preg_split('//u','０１２３４５６７８９ＡＢＣＤＥＦａｂｃｄｅｆ',-1,PREG_SPLIT_NO_EMPTY);
    $ascii=strtr($value,array_combine($wide,str_split('0123456789ABCDEFabcdef')));
    return strtolower(preg_replace('/[\s\p{Pd}ー−]+/u','',$ascii) ?? '');
}
function passkey_b64(string $bytes): string {
    return rtrim(strtr(base64_encode($bytes),'+/','-_'),'=');
}
function passkey_bytes(string $name,int $max): string {
    $encoded=input($_POST,$name,$max);
    if ($encoded==='' || !preg_match('/^[A-Za-z0-9_-]+$/D',$encoded)) fail('端末からの応答を確認できません。');
    $b=base64_decode(strtr($encoded,'-_','+/'),true);
    if ($b===false || passkey_b64($b)!==$encoded) fail('端末からの応答を確認できません。');
    return $b;
}
function passkey_origin(): string {
    if (PHP_SAPI==='cli-server' && getenv('DEAFNAVI_LOCAL_TEST')==='1') {
        $origin=getenv('DEAFNAVI_PASSKEY_TEST_ORIGIN');
        if (is_string($origin) && preg_match('~^http://localhost:[0-9]{1,5}$~D',$origin)) return $origin;
    }
    return BASE;
}
function passkey_account(string $purpose): array {
    if ($purpose==='enroll') {
        $u=require_user();
        if ($u['must_change'] || passkey_record((int)$u['id'])) fail('登録状態を確認してやり直してください。',403);
        return $u;
    }
    return passkey_pending() ?? throw new DomainException('ログインをやり直してください。',403);
}
function passkey_request(): array {
    require_once __DIR__.'/third-party/passkeys-php/src/WebAuthn.php';
    $purpose=choice(input($_POST,'purpose',8),['enroll'=>1,'recover'=>1,'login'=>1]);
    $phase=choice(input($_POST,'phase',8),['begin'=>1,'finish'=>1]);
    $u=passkey_account($purpose);
    $origin=passkey_origin();
    $webauthn=new \ReportUri\Passkeys\WebAuthn('Deaf Navi',(string)parse_url($origin,PHP_URL_HOST),true);
    $key=passkey_record((int)$u['id']);
    if ($phase==='begin') {
        unset($_SESSION['passkey_challenge']);
        $state=['purpose'=>$purpose,'id'=>$u['id'],'version'=>$u['version'],'until'=>time()+300];
        $extra=[];
        if ($purpose==='login') {
            $opts=$webauthn->getGetArgs([base64_decode($key['credential'])],120,true,true,true,true,true,'required');
        } else {
            if ($purpose==='enroll') admin_reauthenticate($u);
            else {
                rate_limit('passkey_recovery',8,900);
                $entered=passkey_code_input(input($_POST,'recovery',256));
                if (!hash_equals($key['recovery_hash'],hash('sha256',$entered))) fail('復旧コードを確認してください。',403);
                $state['previous']=$key['recovery_hash'];
            }
            $code=bin2hex(random_bytes(20));
            $state['recovery_hash']=hash('sha256',$code);
            $state['suffix_hash']=hash('sha256',substr($code,-6));
            $extra['code']=implode('-',str_split($code,5));
            $handle=random_bytes(32);
            $state['handle']=passkey_b64($handle);
            $opts=$webauthn->getCreateArgs($handle,$u['username'],$u['username'],120,'preferred','required');
        }
        $state['challenge']=base64_encode($webauthn->getChallenge()->getBinaryString());
        $_SESSION['passkey_challenge']=$state;
        return ['publicKey'=>$opts->publicKey]+$extra;
    }
    $s=$_SESSION['passkey_challenge']??[];
    unset($_SESSION['passkey_challenge']);
    if (($s['purpose']??null)!==$purpose || $s['id']!==$u['id'] || $s['version']!==$u['version'] || $s['until']<=time()) fail('本人確認の期限が切れました。最初からやり直してください。',403);
    $client=passkey_bytes('client',8192);
    $clientInfo=json_decode($client,true);
    if (($clientInfo['origin']??null)!==$origin || ($clientInfo['crossOrigin']??false)!==false || (isset($clientInfo['topOrigin']) && $clientInfo['topOrigin']!==$origin)) fail('本人確認のサイトが一致しません。',403);
    $challenge=base64_decode($s['challenge']);
    $id=base64_encode(passkey_bytes('credential',2048));
    if ($purpose==='login') {
        if (!hash_equals($key['credential'],$id)) fail('登録済みのパスキーを使用してください。',403);
        $handle=input($_POST,'handle',150);
        if ($handle!=='' && !hash_equals($key['user_handle'],$handle)) fail('アカウントが一致しません。',403);
        $webauthn->processGet($client,passkey_bytes('auth',8192),passkey_bytes('signature',2048),
            $key['public_key'],$challenge,(int)$key['counter'],true,true);
    } else {
        $suffix=passkey_code_input(input($_POST,'suffix',32));
        if (!hash_equals($s['suffix_hash'],hash('sha256',$suffix))) fail('保存した復旧コードの末尾6文字を確認し、やり直してください。');
        $new=$webauthn->processCreate($client,passkey_bytes('attestation',48000),$challenge,true,true);
        if (!hash_equals($id,base64_encode($new->credentialId))) fail('登録するパスキーを確認できません。',403);
    }
    db()->exec('BEGIN IMMEDIATE');
    try {
        $fresh=query('SELECT * FROM users WHERE id=? AND version=? AND active=1',[$u['id'],$u['version']])->fetch();
        if (!$fresh) fail('ログインをやり直してください。',403);
        if ($purpose==='login') {
            $updated=query('UPDATE admin_passkeys SET counter=? WHERE user_id=? AND credential=? AND counter=?',
                [$webauthn->getSignatureCounter()??0,$u['id'],$id,$key['counter']]);
            if ($updated->rowCount()!==1) fail('もう一度ログインしてください。',403);
            admin_complete_login($fresh);
        } else {
            if ($purpose==='recover') {
                $old=query('DELETE FROM admin_passkeys WHERE user_id=? AND credential=? AND recovery_hash=?',[$u['id'],$key['credential'],$s['previous']]);
                if ($old->rowCount()!==1) fail('復旧情報が更新されています。',403);
            } else {
                $actor=require_user();
                if ($actor['id']!==$u['id'] || $actor['version']!==$u['version'] || $actor['must_change'] || passkey_record((int)$u['id'])) fail('登録情報が更新されています。',409);
            }
            query('INSERT INTO admin_passkeys(user_id,credential,public_key,user_handle,counter,recovery_hash,updated_at) VALUES(?,?,?,?,?,?,?)',
                [$u['id'],$id,$new->credentialPublicKey,$s['handle'],$new->signatureCounter??0,$s['recovery_hash'],now()]);
            if ($purpose==='recover') {
                query('UPDATE users SET version=version+1 WHERE id=?',[$u['id']]);
                query('DELETE FROM admin_login_sessions WHERE user_id=?',[$u['id']]);
                $fresh['version']++;
                admin_complete_login($fresh);
            }
            audit($purpose==='recover'?'passkey_recovered':'passkey_registered');
        }
        db()->exec('COMMIT');
    } catch(Throwable $e) {db()->exec('ROLLBACK');throw $e;}
    return ['done'=>true];
}
function passkey_json(): never {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    try {echo json(passkey_request());}
    catch (DomainException $e) {http_response_code($e->getCode()?:400);echo json(['error'=>$e->getMessage()]);}
    catch (\ReportUri\Passkeys\WebAuthnException $e) {http_response_code(403);echo json(['error'=>'端末での本人確認が完了しませんでした。最初からやり直してください。']);}
    exit;
}
