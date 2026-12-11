// Panelin arşiv listesini çekip arsiv.json'a yazar (GitHub Actions, gecede bir; Claude/token harcamaz).
// Gerekli: PANEL_USER, PANEL_PASS. Dosya, eşitleme deposundaki açık anahtarla kilitlenir:
// arşivi yalnız onaylı kullanıcı hesabı açabilir. Şase ve kişi bilgisi alınmaz.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const P = require('./parse.js');
const oturum = require('./oturum.js');
const BASE = process.env.PANEL_BASE || 'https://panel.yenikoymotors.com';
const STORE = 'https://script.google.com/macros/s/AKfycbx4Kq3uvpS1odeSizqxONxpGj5utarDa9sVH8yWFNThBIZGgX-wsBJk0nPbQ1WLpGjs/exec';
const out = path.join(__dirname, '..', 'arsiv.json');
const YIL = 2; // arşivin kaç yılı alınır
const { PANEL_USER, PANEL_PASS } = process.env;
if (!PANEL_USER || !PANEL_PASS) { console.error('PANEL_USER / PANEL_PASS eksik'); process.exit(1); }

let cookie = '', girildi = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function req(url, opt = {}, tries = 4) {
  for (let i = 1; i <= tries; i++) {
    try {
      const r = await fetch(BASE + url, { redirect: 'manual', ...opt, headers: { Cookie: cookie, 'User-Agent': 'Mozilla/5.0 showroom-sync', ...(opt.headers || {}) } });
      const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
      if (sc.length) { const jar = Object.fromEntries(cookie.split('; ').filter(Boolean).map(x => x.split(/=(.*)/s).slice(0, 2))); sc.forEach(c => { const [kv] = c.split(';'); const [k, v] = kv.split(/=(.*)/s); jar[k] = v; }); cookie = Object.entries(jar).map(([k, v]) => k + '=' + v).join('; '); }
      return r;
    } catch (e) { if (i === tries) throw e; await sleep(1500 * i); }
  }
}
const html = async url => {
  const r = await req(url);
  if (r.status !== 200) throw new Error(r.status + ' ' + url);
  const { JSDOM } = require('jsdom'); const dom = new JSDOM(await r.text()); return dom.window.document;
};
// kayıtlı oturum geçerliyse giriş yapılmaz; değilse BİR KEZ girilir. Çıkış yapılmaz.
async function login() {
  const alive = async () => { const t = await (await req('/admin/arac-islemleri')).text(); return !/Kurumsal Giriş/.test(t) && /Stok Listesi/.test(t); };
  process.on('exit', () => { if (girildi) oturum.save(cookie, PANEL_PASS); });
  cookie = oturum.load(PANEL_PASS);
  if (cookie && await alive()) { girildi = true; console.log('Kayıtlı panel oturumu kullanıldı'); return; }
  cookie = '';
  console.log('Panele yeniden giriş yapılıyor');
  await req('/admin/giris');
  const body = new URLSearchParams({ username: PANEL_USER, password: PANEL_PASS, remember: 'true' });
  await (await req('/AdminKullanici/Giris', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).arrayBuffer();
  if (!await alive()) throw new Error('Panel girişi başarısız');
  girildi = true;
  oturum.save(cookie, PANEL_PASS);
}

const BRAND = { 'mercedes - benz': 'Mercedes-Benz', 'rolls royce': 'Rolls-Royce', 'land rover': 'Land Rover', 'aston martin': 'Aston Martin', 'alfa romeo': 'Alfa Romeo' };
const pretty = s => String(s || '').split(' ').map(w => (/\d/.test(w) || w.length <= 3 || w !== w.toLocaleUpperCase('tr') ? w : w[0] + w.slice(1).toLocaleLowerCase('tr'))).join(' ').trim();
const IMG = 'https://yenikoymotors.com/img/araclar/';
// sıra: no, yıl, marka, model, renk, km, fiyat, euro mu, konsinye mi, giriş tarihi, küçük resim, 0 km mi, plaka
const compact = r => [r.no, r.yil, BRAND[r.marka.toLowerCase()] || pretty(r.marka), pretty(r.modelFull.replace(/^diğer model\s*/i, '')),
  pretty(r.durumRenk.split(' / ').slice(1).join(' / ')), r.km, r.fiyat >= 100000 ? r.fiyat : 0, r.pb === 'EUR' ? 1 : 0,
  /kons/i.test(r.stok) ? 1 : 0, r.giris, r.img.startsWith(IMG) ? r.img.slice(IMG.length) : '', /^(0 KM|SIFIR)/.test(r.durumRenk) ? 1 : 0, r.plaka || ''];


(async () => {
  const pub = (await (await fetch(STORE + '?fpub=1')).json()).pub;
  if (!pub) throw new Error('Dosya anahtarı yok (yönetici uygulamayı bir kez açmalı)');
  await login();
  const first = await html('/admin/arac-islemleri/arsiv?durumid=2');
  // yalnız son 2 yıl (giriş tarihine göre). Liste yeniden eskiye sıralı: üst üste 2 sayfa tamamen eskiyse durulur.
  const cut = new Date(); cut.setFullYear(cut.getFullYear() - YIL);
  const since = cut.toISOString().slice(0, 10).split('-').join('');
  const fresh = r => !!r.giris && r.giris.split('.').reverse().join('') >= since;
  const pages = P.lastPage(first), byPage = { 1: P.parseList(first) };
  console.log(pages + ' arşiv sayfası, ' + since + ' sonrası alınacak');
  let failed = 0, old = 0;
  const get = async p => {
    const url = '/admin/arac-islemleri?Page=' + p + '&islem=arsiv&durumid=2';
    for (let t = 1; t <= 3; t++) {
      try { const rows = P.parseList(await html(url)); if (!rows.length) throw new Error('boş sayfa'); byPage[p] = rows; return; }
      catch (e) { if (t === 3) { failed++; console.log('sayfa alınamadı', p, e.message); } else await sleep(3000 * t); }
    }
  };
  for (let p = 2; p <= pages && old < 2 && failed <= 3; p += 2) { // panel yavaş: aynı anda 2 sayfa
    const batch = [p, p + 1].filter(n => n <= pages);
    await Promise.all(batch.map(get));
    for (const n of batch) if (byPage[n]) old = byPage[n].some(fresh) ? 0 : old + 1;
  }
  if (failed > 3) throw new Error(failed + ' sayfa alınamadı, eski arşiv korunuyor');
  console.log(Object.keys(byPage).length + ' sayfa okundu');
  const seen = new Set();
  const rows = Object.keys(byPage).sort((a, b) => a - b).flatMap(p => byPage[p]).filter(r => fresh(r) && !seen.has(r.id) && seen.add(r.id));
  const list = rows.map(compact);
  const good = list.filter(x => x[1] > 1900 && x[2]).length;
  console.log(`${list.length} arşiv aracı, ${good} tanesinde yıl ve marka var`);
  if (list.length < 100 || good < list.length * 0.9) throw new Error('Arşiv beklenenden farklı, yazılmadı');

  const plain = JSON.stringify(list);
  const h = crypto.createHash('sha256').update(pub + plain).digest('hex');
  try { if (JSON.parse(fs.readFileSync(out, 'utf8')).h === h) { console.log('Arşiv değişmemiş.'); return; } } catch {}
  const key = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(zlib.gzipSync(plain)), c.final(), c.getAuthTag()]);
  const rsa = crypto.createPublicKey({ key: Buffer.from(pub, 'base64'), format: 'der', type: 'spki' });
  const k = crypto.publicEncrypt({ key: rsa, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, key);
  fs.writeFileSync(out, JSON.stringify({ h, z: 1, date: new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10), k: k.toString('base64'), iv: iv.toString('base64'), ct: ct.toString('base64') }));
  console.log('arsiv.json yazıldı, ' + Math.round(ct.length / 1024) + ' KB');
})().catch(e => { console.log('::error::' + String(e.message).split(String.fromCharCode(10)).join(' ')); console.error('HATA:', e.message); process.exit(1); });
