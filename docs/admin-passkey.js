'use strict';
for (const panel of document.querySelectorAll('[data-passkey]')) {
    const feedback=panel.querySelector('[data-feedback]');
    const save=panel.querySelector('[data-save-code]');
    let registration=null;
    let busy=false;
    const field=name=>panel.querySelector('[name="'+name+'"]');
    const bytes=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const encode=value=>btoa(Array.from(new Uint8Array(value),n=>String.fromCharCode(n)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    async function request(data) {
        const response=await fetch('/admin/'+location.search,{method:'POST',credentials:'same-origin',
            body:new URLSearchParams({action:'passkey',csrf:field('csrf').value,...data})});
        if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('画面を再読み込みして、もう一度操作してください。');
        const result=await response.json();
        if (!response.ok) throw new Error(result.error||'本人確認に失敗しました。');
        return result;
    }
    function options(data) {
        data.challenge=bytes(data.challenge);
        if (data.user) data.user.id=bytes(data.user.id);
        for (const item of [...(data.allowCredentials||[]),...(data.excludeCredentials||[])]) item.id=bytes(item.id);
        return {publicKey:data};
    }
    function reset() {
        registration=null;
        save.hidden=true;
        panel.querySelector('[data-code]').textContent='';
        field('suffix').value='';
    }
    panel.addEventListener('click',async event=>{
        const button=event.target.closest('[data-begin],[data-register]');
        if (!button || busy) return;
        busy=true;
        try {
            if (!window.PublicKeyCredential) throw new Error('このブラウザーはパスキーに対応していません。対応ブラウザーで開いてください。');
            feedback.textContent='';
            if (button.hasAttribute('data-register')) {
                if (!registration) return;
                const suffix=field('suffix').value.normalize('NFKC').replace(/[\s\p{Pd}ー−]/gu,'').toLowerCase();
                if (suffix!==registration.suffix) { feedback.textContent='保存したコードの末尾6文字を入力してください。';field('suffix').focus();return;}
                const item=await navigator.credentials.create(registration.options);
                await request({phase:'finish',purpose:registration.purpose,suffix,credential:encode(item.rawId),
                    client:encode(item.response.clientDataJSON),attestation:encode(item.response.attestationObject)});
            } else {
                reset();
                const purpose=button.dataset.begin;
                const values={phase:'begin',purpose};
                if (purpose==='enroll') values.current_password=field('current_password').value;
                if (purpose==='recover') values.recovery=field('recovery').value;
                const result=await request(values);
                if (purpose!=='login') {
                    if (purpose==='enroll') field('current_password').value=''; else field('recovery').value='';
                    registration={purpose,options:options(result.publicKey),suffix:result.code.replace(/-/g,'').slice(-6)};
                    panel.querySelector('[data-code]').textContent=result.code;
                    save.hidden=false;field('suffix').focus();
                    return;
                }
                const item=await navigator.credentials.get(options(result.publicKey));
                await request({phase:'finish',purpose,credential:encode(item.rawId),client:encode(item.response.clientDataJSON),
                    auth:encode(item.response.authenticatorData),signature:encode(item.response.signature),
                    handle:item.response.userHandle?encode(item.response.userHandle):''});
            }
            reset();
            const next=new URL(location.href);
            next.searchParams.set('view','security');
            location.replace(next);
        } catch (e) {
            feedback.textContent=e.name==='NotAllowedError'?'端末での確認がキャンセルされたか、時間切れになりました。もう一度お試しください。':e.message;
        } finally {busy=false;}
    });
}
