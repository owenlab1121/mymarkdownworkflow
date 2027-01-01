// 密碼鎖：擋住別人打開 app。只存雜湊，不存密碼；檔案本身沒有加密
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { promisify } = require('util');
const scrypt = promisify(crypto.scrypt), hash = async (s, salt) => (await scrypt(s.normalize('NFKC'), Buffer.from(salt, 'hex'), 32, { N: 32768, r: 8, p: 1, maxmem: 128 << 20 })).toString('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)), ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const code = () => Array.from({ length: 16 }, (_, i) => (i && i % 4 === 0 ? '-' : '') + ABC[crypto.randomInt(ABC.length)]).join(''), norm = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
module.exports = function (base) {
  const file = path.join(base, 'lock.json'), put = d => { fs.writeFileSync(file + '.tmp', JSON.stringify(d), { mode: 0o600 }); fs.renameSync(file + '.tmp', file); };
  const read = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return e.code === 'ENOENT' ? null : { broken: true }; } }; // 檔案壞掉時維持上鎖
  let busy = false;
  async function verify(s, kind = 'pw') { // 連錯 5 次後，每次要等更久
    const d = read(); if (!d) return {}; if (d.broken) return { error: '密碼設定檔已損壞，無法解鎖。請看說明文件的「忘記密碼」。' }; if (busy) return { error: '驗證中，請稍候。' };
    const left = Math.ceil(((d.until || 0) - Date.now()) / 1000); if (left > 0) return { error: `錯誤太多次，請等 ${Math.min(left, 300)} 秒再試。` }; busy = true;
    try { const k = d[kind], ok = k && same(await hash(kind === 'rc' ? norm(String(s)) : String(s), k.salt), k.hash); if (ok) { if (d.fails) put({ ...d, fails: 0, until: 0 }); return {}; }
      const fails = (d.fails || 0) + 1; put({ ...d, fails, until: fails >= 5 ? Date.now() + Math.min(300, 5 * 2 ** (fails - 5)) * 1000 : 0 }); return { error: kind === 'rc' ? '復原碼不正確。' : '密碼不正確。' }; } finally { busy = false; }
  }
  const make = async s => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: await hash(s, salt) }; };
  return { on: () => !!read(), idle: () => (read() || {}).idle || 0, verify,
    async set(pw, old) { if (typeof pw !== 'string' || pw.length < 4) return { error: '密碼至少要 4 個字。' }; const r = await verify(old || ''); if (r.error) return r; const rc = code(), idle = (read() || { idle: 10 }).idle; put({ pw: await make(pw), rc: await make(norm(rc)), idle }); return { code: rc }; },
    async remove(pw) { const r = await verify(pw); if (!r.error) fs.rmSync(file, { force: true }); return r; },
    async recover(c) { if (!read()) return {}; const r = await verify(c, 'rc'); if (!r.error) fs.rmSync(file, { force: true }); return r; },
    setIdle(n) { const d = read(); if (d && !d.broken) put({ ...d, idle: [0, 1, 5, 10, 30, 60].includes(n) ? n : 10 }); } };
};
