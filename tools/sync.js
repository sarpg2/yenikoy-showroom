// Panelden stok listesini çekip şifreli data.enc.js'i günceller. GitHub Actions'ta çalışır (Claude/token harcamaz).
// Gerekli ortam değişkenleri: PANEL_USER, PANEL_PASS, YK_PAROLA   (hepsi GitHub Secrets'ta)
// Kullanım: node tools/sync.js [--full]   (--full: tüm araçların teknik detayını yeniden çek)
const fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');
const P = require('./parse.js');
const oturum = require('./oturum.js');
const { fetchPublic } = require('./public.js');

const BASE = process.env.PANEL_BASE || 'https://panel.yenikoymotors.com';
const OFFLINE = process.argv.indexOf('--rows') >= 0 ? process.argv[process.argv.indexOf('--rows') + 1] : null; // tarayıcıdan alınmış satırlar (giriş yok)
const { PANEL_USER, PANEL_PASS } = process.env;
const YK_PAROLA = process.env.YK_PAROLA || (fs.existsSync(path.join(__dirname, '.parola')) ? fs.readFileSync(path.join(__dirname, '.parola'), 'utf8').trim() : '');
const FULL = process.argv.includes('--full');
const LIGHT = !FULL; // hafif eşitleme (varsayılan): yalnız araç listesi sayfaları, ~22 istek. Detay/dosya/danışman çekilmez (--full ile çekilir)
const root = path.join(__dirname, '..');
const encFile = process.env.ENC_FILE || path.join(root, 'data.enc.js');
if ((!OFFLINE && (!PANEL_USER || !PANEL_PASS)) || !YK_PAROLA) { console.error('PANEL_USER / PANEL_PASS / YK_PAROLA eksik'); process.exit(1); }

// ---------- şifreleme ----------
let alt; // ikinci parola kaydı: yeniden şifrelerken aynen korunur
function decryptFile() {
  if (!fs.existsSync(encFile)) return null;
  const w = {}; vm.runInNewContext(fs.readFileSync(encFile, 'utf8'), { window: w });
  const e = w.ENC; alt = e.alt;
  const key = crypto.pbkdf2Sync(YK_PAROLA, Buffer.from(e.salt, 'base64'), e.iter, 32, 'sha256');
  const buf = Buffer.from(e.ct, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(e.iv, 'base64'));
  d.setAuthTag(buf.subarray(buf.length - 16));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(0, buf.length - 16)), d.final()]).toString('utf8'));
}
function encryptFile(payload) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), iter = 300000;
  const key = crypto.pbkdf2Sync(YK_PAROLA, salt, iter, 32, 'sha256');
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(payload), 'utf8'), c.final(), c.getAuthTag()]);
  fs.writeFileSync(encFile, 'window.ENC=' + JSON.stringify({ iter, salt: salt.toString('base64'), iv: iv.toString('base64'), ct: ct.toString('base64'), alt }) + ';\n');
}

// ---------- panel oturumu ----------
let cookie = '', girildi = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function req(url, opt = {}, tries = 4) {
  for (let i = 1; i <= tries; i++) {
    try {
      const r = await fetch(BASE + url, { redirect: 'manual', ...opt, headers: { Cookie: cookie, 'User-Agent': 'Mozilla/5.0 showroom-sync', ...(opt.headers || {}) } });
      const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
      if (sc.length && !girildi) sc.forEach(c => { const p = c.split(';').map(x => x.trim()); console.log('::notice::oturum çerezi ' + p[0].split('=')[0] + ' | ' + (p.slice(1).filter(x => /^(expires|max-age)=/i.test(x)).join(' ') || 'bitiş tarihi yok (sunucu belirliyor)')); });
      if (sc.length) { const jar = Object.fromEntries(cookie.split('; ').filter(Boolean).map(x => x.split(/=(.*)/s).slice(0, 2))); sc.forEach(c => { const [kv] = c.split(';'); const [k, v] = kv.split(/=(.*)/s); jar[k] = v; }); cookie = Object.entries(jar).map(([k, v]) => k + '=' + v).join('; '); }
      return r;
    } catch (e) { if (i === tries) throw e; await sleep(1500 * i); }
  }
}
const html = async url => { const r = await req(url); if (r.status >= 300 && r.status < 400) throw new Error('Oturum düştü: ' + url); const { JSDOM } = require('jsdom'); return new JSDOM(await r.text()).window.document; };
// kayıtlı oturum geçerliyse giriş yapılmaz; değilse BİR KEZ girilir. Çıkış yapılmaz.
async function login() {
  const alive = async () => { const t = await (await req('/admin/arac-islemleri')).text(); return !/Kurumsal Giriş/.test(t) && /Stok Listesi/.test(t); };
  process.on('exit', () => { if (girildi) oturum.save(cookie, PANEL_PASS); });
  cookie = oturum.load(PANEL_PASS);
  if (cookie && await alive()) { girildi = true; console.log('::notice::Kayıtlı panel oturumu kullanıldı, yeniden giriş yapılmadı'); return; }
  cookie = '';
  console.log('::notice::Panele yeniden giriş yapılıyor');
  await req('/admin/giris');
  const body = new URLSearchParams({ username: PANEL_USER, password: PANEL_PASS, remember: 'true' });
  const r = await req('/AdminKullanici/Giris', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  await r.arrayBuffer();
  if (!await alive()) throw new Error('Panel girişi başarısız (kullanıcı adı/şifre ya da panel değişti)');
  girildi = true;
  oturum.save(cookie, PANEL_PASS);
}

// ---------- normalize ----------
const BRAND = { 'mercedes - benz': 'Mercedes-Benz', 'rolls royce': 'Rolls-Royce', 'land rover': 'Land Rover', 'aston martin': 'Aston Martin', 'alfa romeo': 'Alfa Romeo' };
const pretty = s => String(s || '').split(' ').map(w => (/\d/.test(w) || w.length <= 3 || w !== w.toLocaleUpperCase('tr') ? w : w[0] + w.slice(1).toLocaleLowerCase('tr'))).join(' ').trim();
const brandOf = b => BRAND[String(b).toLowerCase()] || pretty(b);
const num = s => { const n = parseFloat(String(s).replace(',', '.')); return isNaN(n) ? null : n; };
const ccOf = s => { let n = num(String(s).replace(/[^\d.,]/g, '')); if (n == null) return null; if (n < 100) n *= 1000; return n === 999 ? null : Math.round(n); };

// Panelde boş kalan alanları herkese açık yenikoymotors.com sayfasından tamamla (panel değeri varsa ona dokunma)
function applyPub(c, s) {
  if (!s) return;
  const n = v => { const x = parseFloat(String(v || '').replace(/[^0-9.,]/g, '').replace(',', '.')); return isNaN(x) ? null : x; };
  if (!c.cc) { const cc = ccOf(s['Motor Hacmi']); if (cc) c.cc = cc; }
  if (!c.hp) { const hp = n(s['Motor Gücü']); if (hp) c.hp = hp; }
  if (!c.torque) { const t = n(s['Tork']); if (t) c.torque = t; }
  if (!c.top) { const h = s['Hızlanma'] || ''; if (/km/i.test(h)) { const t = n(h); if (t && t !== 999) c.top = t; } }
  if (!c.fuel && s['Yakıt']) c.fuel = s['Yakıt'];
  if (!c.gearbox && s['Vites']) c.gearbox = s['Vites'];
  if (!c.drive && s['Çekiş']) { const d = s['Çekiş']; c.drive = /arkadan|rwd/i.test(d) ? 'Arkadan itiş (RWD)' : /önden|fwd/i.test(d) ? 'Önden çekiş (FWD)' : /4x4|4wd|awd/i.test(d) ? '4x4 (AWD)' : d; }
  if (!c.range) { const r = n(s['Menzil (WLTP)']); if (r) c.range = r; }
  if (!c.body && s['Gövde Tipi']) c.body = s['Gövde Tipi'];
  if (!c.interior && s['İç Renk']) c.interior = pretty(s['İç Renk']);
  if (!c.engine && c.fuel === 'Elektrik') c.engine = 'Elektrik';
  else if (!c.engine && c.cc) c.engine = (c.cc / 1000).toFixed(1) + 'L' + (/hybrid/i.test(c.fuel) ? ' · hybrid' : '');
}

function build(row, det, prev, pub) {
  const cond = (row.durumRenk.split(' / ')[0] || '').trim();
  const color = (det && det.dis) || row.durumRenk.split(' / ').slice(1).join(' / ');
  const fiyat = row.fiyat, cc = det ? ccOf(det.cc) : prev && prev.cc, hp = det ? num(det.hp) : prev && prev.hp;
  const top = det ? num(det.mhiz) : prev && prev.top, d = det || {};
  const drive = det ? (/arkadan/i.test(d.cekis) ? 'Arkadan itiş (RWD)' : /4wd|awd/i.test(d.cekis) ? '4x4 (AWD)' : /seçin/i.test(d.cekis) ? '' : d.cekis) : prev && prev.drive;
  const fuel = det ? d.yakit : prev && prev.fuel;
  const c = {
    id: 'p' + row.id, panelId: row.id, no: row.no,
    brand: brandOf(row.marka), model: pretty(row.modelFull), extra: '',
    year: row.yil, color: pretty(color), interior: det ? pretty(d.ic) : (prev && prev.interior) || '',
    status: row.stok.toLocaleUpperCase('tr'), cond, loc: row.loc, entry: row.giris,
    km: (row.km ? row.km.toLocaleString('tr-TR') : '0') + ' KM', origin: row.ith,
    priceNum: fiyat, cur: row.pb, fuel: fuel || '',
    engine: det ? (fuel === 'Elektrik' ? 'Elektrik' : cc ? (cc / 1000).toFixed(1) + 'L' + (/hybrid/i.test(fuel) ? ' · hybrid' : '') : '') : (prev && prev.engine) || '',
    cc: cc || null, hp: hp || null, torque: det ? num(d.tork) || null : prev && prev.torque,
    accel: det ? (num(d.hiz) ? String(num(d.hiz)).replace('.', ',') + ' sn' : '') : (prev && prev.accel) || '',
    top: top && top !== 999 ? top : null, drive: drive || '',
    gearbox: det ? (d.vites === 'Otomatik' ? 'Otomatik' : d.vites) : (prev && prev.gearbox) || '',
    range: det ? num(d.menzil) || null : prev && prev.range,
    cutout: null, photo: row.img || null, detAt: det ? today : prev && prev.detAt || null,
  };
  if (prev) { // elle düzenlenmiş görünüm alanları korunur
    if (prev.curated) { c.curated = true; for (const k of ['brand', 'model', 'extra', 'engine', 'gearbox']) c[k] = prev[k]; }
    c.cutout = prev.cutout || null;
    if (prev.photo && prev.photo.startsWith('photo/')) c.photo = prev.photo;
  }
  applyPub(c, pub);
  const ilanNo = row.sah !== undefined ? row.sah : (prev && prev.sahNo) || '';
  if (ilanNo.length >= 8) { c.sahNo = ilanNo; c.sah = 'https://www.sahibinden.com/kelime-ile-arama?query_text=' + ilanNo; } // panelin kendi açtığı adres
  const web = (pub && pub.__url) || (prev && prev.web); if (web) c.web = web; // aracın sitedeki sayfası (müşteriye gönderilir)
  c.photos = (pub && pub.__imgs) || (prev && prev.photos) || null; // sitedeki tüm fotoğraflar
  { // elle eklenen yerel fotoğraflar: photo/<panelId>.jpg kapak, photo/<panelId>-2.jpg, -3.jpg ... galeri
    const pd = path.join(root, 'photo'), id = c.panelId || String(c.id).replace(/^p/, '');
    if (fs.existsSync(path.join(pd, id + '.jpg'))) c.photo = 'photo/' + id + '.jpg';
    const ex = fs.existsSync(pd) ? fs.readdirSync(pd).filter(f => f.startsWith(id + '-') && /\.jpg$/.test(f)).sort().map(f => 'photo/' + f) : [];
    if (ex.length) c.photos = [...ex, ...(c.photos || []).filter(f => !f.startsWith('photo/'))];
  }
  const notes = [];
  if (!fiyat) notes.push('Panelde fiyat girilmemiş (0 TL).');
  if (det && (num(d.cc) === 999 || num(d.mhiz) === 999)) notes.push('Panelde motor hacmi / azami hız hatalı girilmiş (999), gösterilmedi.');
  if (!c.hp) notes.push('Panelde motor gücü boş.');
  c.note = notes.join(' ');
  return c;
}

const today = new Date().toISOString().slice(0, 10);

// ---------- araç dosyaları ----------
// Panelin "Yüklü Dosyalar" listesi. Eşitleme deposundaki açık anahtarla kilitlenir:
// showroom parolası yetmez, listeyi yalnız onaylı kullanıcı hesabı açabilir.
const STORE = 'https://script.google.com/macros/s/AKfycbx4Kq3uvpS1odeSizqxONxpGj5utarDa9sVH8yWFNThBIZGgX-wsBJk0nPbQ1WLpGjs/exec';
function parseFiles(doc) {
  return [...doc.querySelectorAll('table tbody tr')].map(tr => {
    const a = tr.querySelector('a[href^="/pdf/"]');
    const text = i => (tr.children[i] ? tr.children[i].textContent.replace(/\s+/g, ' ').trim() : '');
    return a ? [text(1), text(2), a.getAttribute('href')] : null;
  }).filter(Boolean);
}
async function fileBox(rows, prev) {
  const pub = (await (await fetch(STORE + '?fpub=1')).json()).pub;
  if (!pub) { console.log('Dosya anahtarı henüz yok (yönetici uygulamayı bir kez açmalı)'); return prev; }
  const map = {}; let failed = 0;
  await pool(rows.map(r => r.id), 1, async id => {
    if (failed > 5) return; // oturum düştüyse paneli boşuna yorma
    const url = '/admin/arac-islemleri/dosyalist?aracid=' + id + '&embed=1';
    try { const f = parseFiles(await html(url).catch(() => html(url))); if (f.length) map[id] = f; } catch { failed++; }
    await sleep(600); // panele nazik ol: istekler arası bekle
  });
  if (failed > 5) { console.log(failed + ' araçta dosya listesi alınamadı, eski liste korunuyor'); return prev; }
  console.log(Object.keys(map).length + ' araçta yüklü dosya');
  return lock(map, pub, prev);
}
function lock(map, pub, prev) {
  const plain = JSON.stringify(Object.fromEntries(Object.keys(map).sort().map(k => [k, map[k]])));
  const h = crypto.createHash('sha256').update(pub + plain).digest('hex');
  if (prev && prev.h === h) return prev;
  const key = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final(), c.getAuthTag()]);
  const rsa = crypto.createPublicKey({ key: Buffer.from(pub, 'base64'), format: 'der', type: 'spki' });
  const k = crypto.publicEncrypt({ key: rsa, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, key);
  return { h, k: k.toString('base64'), iv: iv.toString('base64'), ct: ct.toString('base64') };
}
// plakalar: showroom parolası yetmez, onaylı hesap gerekir
async function plateBox(rows, prev) {
  const map = Object.fromEntries(rows.filter(r => r.plaka).map(r => [r.id, r.plaka]));
  console.log(Object.keys(map).length + ' araçta plaka');
  if (!Object.keys(map).length) return prev;
  const pub = (await (await fetch(STORE + '?fpub=1')).json()).pub;
  return pub ? lock(map, pub, prev) : prev;
}
// şasi numaraları da plaka gibi yalnız onaylı hesapların açabileceği kutuda durur
async function vinBox(rows, prev) {
  const map = Object.fromEntries(rows.filter(r => r.sasi).map(r => [r.id, r.sasi]));
  console.log('::notice::' + Object.keys(map).length + ' araçta şasi no');
  if (!Object.keys(map).length) return prev;
  const pub = (await (await fetch(STORE + '?fpub=1')).json()).pub;
  return pub ? lock(map, pub, prev) : prev;
}
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const it = items[i++]; await fn(it); } })); }

(async () => {
  const prevData = decryptFile();
  if (!prevData) throw new Error('Mevcut data.enc.js okunamadı (parola yanlış mı?)');
  const prevBy = Object.fromEntries(prevData.CARS.map(c => [c.panelId, c]));
  let rows, pages = 0, repList = [];
  if (OFFLINE) rows = JSON.parse(fs.readFileSync(OFFLINE, 'utf8'));
  else {
    await login();
    console.log('Panel girişi tamam');
    const first = await html('/admin/arac-islemleri');
    pages = P.lastPage(first); rows = P.parseList(first); repList = LIGHT ? [] : P.parseReps(first);
    for (let p = 2; p <= pages; p++) { rows = rows.concat(P.parseList(await html('/admin/arac-islemleri?Page=' + p))); await sleep(5000); }
  }
  const seen = new Set(); rows = rows.filter(r => !seen.has(r.id) && seen.add(r.id));
  console.log(`${rows.length} araç listede (${pages} sayfa)`);
  if (rows.length < 50) throw new Error('Liste beklenenden kısa, güncelleme iptal');

  // teknik detay: yeni araçlar + (--full ise hepsi) + en eski 40 kayıt
  const MAX = +process.env.MAX_DETAILS || (LIGHT ? 3 : 25); // panel yavaş (~10 sn/sayfa): her çalışmada en fazla bu kadar detay çek, kalanı sonraki akşamlara
  const prio = r => (r.loc === 'İstanbul / Showroom' ? 0 : 1);
  const cand = rows.filter(r => FULL || !prevBy[r.id] || (!prevBy[r.id].detAt && !prevBy[r.id].curated) || (prevBy[r.id].curated && !prevBy[r.id].detAt));
  cand.sort((a, b) => prio(a) - prio(b) || (b.giris.split('.').reverse().join('') > a.giris.split('.').reverse().join('') ? 1 : -1));
  const need = new Set(cand.slice(0, MAX).map(r => r.id));
  const dets = {};
  if (!OFFLINE) await pool([...need], 1, async id => { try { dets[id] = P.parseEdit(await html('/admin/arac-islemleri/islem?aracid=' + id)); } catch (e) { console.log('detay alınamadı', id, e.message); } });
  console.log(`${Object.keys(dets).length} aracın detayı çekildi`);

  let pubAll = {}; try { if (!LIGHT) pubAll = await fetchPublic(); } catch (e) { console.log('Açık site okunamadı:', e.message); }
  console.log('::notice::Açık siteden ' + Object.keys(pubAll).length + ' araç sayfası okundu');
  const CARS = rows.map(r => build(r, dets[r.id], prevBy[r.id], pubAll[r.id]));
  const added = CARS.filter(c => !prevBy[c.panelId]).length, removed = prevData.CARS.filter(c => !seen.has(c.panelId)).length;
// danışman: listeyi her yetkili irtibata göre süzerek hangi aracın kimde olduğunu bul
  let reps = null;
  if (repList.length) try {
    const found = {};
    for (const r of repList) for (let p = 1; p <= 20; p++) {
      const ids = P.parseList(await html('/admin/arac-islemleri?Page=' + p + '&yetkiliid=' + r.v)).map(x => x.id);
      const fresh = ids.filter(id => found[id] === undefined);
      fresh.forEach(id => { found[id] = r.name; });
      if (ids.length < 50 || !fresh.length) break;
    }
    if (Object.keys(found).length) reps = found;
  } catch (e) { console.log('Danışman bilgisi alınamadı:', e.message); }
  CARS.forEach(c => { const d = reps ? reps[c.panelId] : prevBy[c.panelId] && prevBy[c.panelId].dan; if (d) c.dan = d; });
  console.log(CARS.filter(c => c.dan).length + ' araçta danışman');
  console.log(CARS.filter(c => c.sah).length + ' araçta sahibinden linki');
  let FILES = prevData.FILES;
  if (!OFFLINE && !LIGHT) try { FILES = await fileBox(rows, prevData.FILES); } catch (e) { console.log('Dosya listesi alınamadı:', e.message); }
  let PLATES = prevData.PLATES;
  if (!OFFLINE) try { PLATES = await plateBox(rows, prevData.PLATES); } catch (e) { console.log('Plakalar alınamadı:', e.message); }
  let VINS = prevData.VINS;
  if (!OFFLINE) try { VINS = await vinBox(rows, prevData.VINS); } catch (e) { console.log('Şasi numaraları alınamadı:', e.message); }
  const next = { CARS, ZONES: prevData.ZONES, DATA_DATE: prevData.DATA_DATE, FILES, PLATES, VINS };
  const strip = p => JSON.stringify({ ...p, DATA_DATE: 0, CARS: p.CARS.map(c => ({ ...c, detAt: 0 })) });
  if (strip(next) === strip(prevData)) { console.log('Değişiklik yok.'); return; }
  next.DATA_DATE = today;
  encryptFile(next);
  console.log(`Güncellendi: ${CARS.length} araç (+${added} / -${removed})`);
})().catch(e => { console.log('::error::' + String(e.message).split(String.fromCharCode(10)).join(' ')); console.error('HATA:', e.message); process.exit(1); });
