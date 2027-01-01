const $ = id => document.getElementById(id); let rc = false;
api.lockLook().then(l => { const s = document.documentElement.style; if (l) for (const k in l) s.setProperty('--' + k, l[k]); });
$('alt').onclick = () => { rc = !rc; $('lab').textContent = rc ? '請輸入設定密碼時拿到的復原碼，密碼鎖會一併移除' : '請輸入密碼'; $('pw').type = rc ? 'text' : 'password'; $('pw').value = ''; $('err').textContent = ''; $('alt').textContent = rc ? '改用密碼' : '忘記密碼'; $('pw').focus(); };
$('f').onsubmit = async e => { e.preventDefault(); const v = $('pw').value; if (!v || $('ok').disabled) return; $('ok').disabled = true; const r = await api.unlock(v, rc); $('ok').disabled = false; if (r.error) { $('err').textContent = r.error; $('pw').value = ''; $('pw').focus(); } };
