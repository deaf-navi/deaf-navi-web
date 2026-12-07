// Local synthetic accounts and virtual authenticators only. See dev-docs/admin-login-retention.md.
const assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
const {mkdtempSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {randomBytes}=require('node:crypto');
const path=require('node:path');
const {chromium}=require(process.env.DEAFNAVI_PLAYWRIGHT || 'playwright');

(async()=>{
    const root=path.resolve(__dirname,'..');
    const origin='http://localhost:5264';
    const env={...process.env,DEAFNAVI_DATA_DIR:mkdtempSync(path.join(tmpdir(),'dn-passkeys-')),
        DEAFNAVI_LOCAL_TEST:'1',DEAFNAVI_PASSKEY_TEST_ORIGIN:origin};
    const password=randomBytes(24).toString('hex');
    function php(args,input) {
        const r=spawnSync('php',args,{cwd:root,env,input,encoding:'utf8'});
        assert.equal(r.status,0,r.stderr);
        return r.stdout;
    }
    const hash=php(['test/directory-hash.php'],password);
    php(['server/cli.php','init'],JSON.stringify({username:'fixtureadmin',password_hash:hash}));
    php(['-r',"require 'server/core.php';db()->exec('UPDATE users SET must_change=0');"]);
    const server=spawn('php',['-S','127.0.0.1:5264','-t','docs','server/local-router.php'],{cwd:root,env,stdio:'ignore'});
    let browser;
    try {
        browser=await chromium.launch({channel:process.env.DEAFNAVI_CHROME_CHANNEL||'chrome',headless:true});
        async function device(){
            const ctx=await browser.newContext({viewport:{width:375,height:850}});
            const page=await ctx.newPage();
            const cdp=await ctx.newCDPSession(page);
            await cdp.send('WebAuthn.enable');
            const {authenticatorId}=await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{
                protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
            return {ctx,page,cdp,authenticatorId};
        }
        async function login(page){
            await page.goto(origin+'/admin/');
            await page.locator('[name=username]').fill('fixtureadmin');
            await page.locator('[name=password]').fill(password);
            await page.getByRole('button',{name:'ログイン',exact:true}).click();
            await page.waitForLoadState('domcontentloaded');
        }
        async function enroll(page,begin){
            await page.locator('[data-begin='+begin+']').click();
            await page.locator('[data-save-code]:visible').waitFor();
            const code=await page.locator('[data-code]').innerText();
            assert.equal(code.replaceAll('-','').length,40);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile width');
            await page.locator('[name=suffix]').fill(code.replaceAll('-','').slice(-6));
            await page.locator('[data-register]').click();
            await page.getByRole('heading',{name:'パスキー登録済み'}).waitFor({timeout:12000});
            return code;
        }
        const a=await device(), b=await device();
        await login(a.page);
        await login(b.page);
        await a.page.goto(origin+'/admin/?view=security');
        await a.page.locator('[name=current_password]').fill(password);
        const oldCode=await enroll(a.page,'enroll');
        const originalKeys=await a.cdp.send('WebAuthn.getCredentials',{authenticatorId:a.authenticatorId});
        assert.equal(originalKeys.credentials.length,1);
        // Both existing long-lived logins survive initial enrollment.
        await b.page.goto(origin+'/admin/?view=security');
        await b.page.getByRole('heading',{name:'パスキー登録済み'}).waitFor();
        await a.ctx.clearCookies();
        await login(a.page);
        await a.page.goto(origin+'/admin/?view=users');
        await a.page.getByRole('heading',{name:'パスキーで本人確認'}).waitFor();
        assert.equal(await a.page.locator('#create-user').count(),0);
        await a.page.locator('[data-begin=login]').click();
        await a.page.getByRole('heading',{name:'パスキー登録済み'}).waitFor();
        // Lost device: a new browser and a different authenticator.
        const replacement=await device();
        await login(replacement.page);
        await replacement.page.locator('details').filter({hasText:'登録した端末を紛失'}).locator('summary').click();
        await replacement.page.locator('[name=recovery]').fill(oldCode);
        // Leaving before the new device is verified must leave the original recovery code usable.
        await replacement.page.locator('[data-begin=recover]').click();
        await replacement.page.locator('[data-save-code]:visible').waitFor();
        await replacement.page.reload();
        await replacement.page.locator('details summary').click();
        await replacement.page.locator('[name=recovery]').fill(oldCode);
        const formatted=oldCode.toUpperCase().replace(/[0-9A-F]/g,ch=>String.fromCharCode(ch.charCodeAt(0)+0xfee0)).replaceAll('-','　－');
        await replacement.page.locator('[name=recovery]').fill(formatted);
        const nextCode=await enroll(replacement.page,'recover');
        const newKeys=await replacement.cdp.send('WebAuthn.getCredentials',{authenticatorId:replacement.authenticatorId});
        assert.equal(newKeys.credentials.length,1);
        assert.notEqual(newKeys.credentials[0].credentialId,originalKeys.credentials[0].credentialId);
        assert.equal(php(['-r',"require 'server/core.php';echo query('SELECT credential FROM admin_passkeys')->fetchColumn();"]),newKeys.credentials[0].credentialId);
        assert.notEqual(nextCode,oldCode);
        for(const page of [a.page,b.page]){
            await page.goto(origin+'/admin/');
            await page.getByRole('heading',{name:'管理画面にログイン'}).first().waitFor();
        }
        await login(a.page);
        await a.page.locator('details').filter({hasText:'登録した端末を紛失'}).locator('summary').click();
        await a.page.locator('[name=recovery]').fill(oldCode);
        await a.page.locator('[data-begin=recover]').click();
        await a.page.getByText('復旧コードを確認してください。',{exact:true}).waitFor();
        await replacement.ctx.clearCookies();
        await login(replacement.page);
        await replacement.page.locator('[data-begin=login]').click();
        await replacement.page.getByRole('heading',{name:'パスキー登録済み'}).waitFor();
        console.log('PASSKEY_BROWSER_OK: enrollment, existing sessions, fresh login, replacement, revoked sessions, consumed recovery code, new key login, mobile width');
    } finally {
        if (browser) await browser.close();
        server.kill();
    }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
