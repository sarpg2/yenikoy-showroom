// Her araç için Sketchfab'ta (herkese açık arama, anahtar gerekmez) en yakın gömülebilir 3D modeli bulur → sf.json
// Kullanım: node tools/sketchfab.js [--all] [--redo]   (varsayılan: sadece showroom araçları; --redo: var olanları da yeniden ara)
// sf.json: { [panelId]: { u: uid, n: model adı, a: yazar, s: puan, q: aranan } }  — elle düzeltmek için "sf-elle.json" (aynı biçim, önceliklidir)
const fs = require('fs'), path = require('path'), crypto = require('crypto'), vm = require('vm');
const root = path.join(__dirname, '..');
const OUT = path.join(root, 'sf.json'), MAN = path.join(root, 'sf-elle.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sq = s => String(s || '').toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const toks = s => String(s || '').toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const NOISE = new Set(['amg', 'deluxe', 'dct', 'phev', 'hybrid', 'plus', 'edition', 'limited', 'coupe', 'cabrio', 'cabriolet', 'convertible', 'sport', 'luxury', 'premium', 'long', 'series', 'serisi', 'benz', 'grand', 'touring', 'the', 'and', 'dual', 'motor', 'awd', '4matic', 'iii', 'ii']);
const BAD = /interior|wheel|rim|engine|lego|toy|blueprint|sketch|low ?poly|steering|dashboard|cockpit|part|chassis|wreck|damaged|scan\b|diorama|keychain|paper|voxel|minecraft|roblox/i;

function decryptCars() {
  const pw = process.env.YK_PAROLA || fs.readFileSync(path.join(__dirname, '.parola'), 'utf8').trim();
  const w = {}; vm.runInNewContext(fs.readFileSync(path.join(root, process.env.ENC_FILE || '../yenikoy-showroom-yayin/data.enc.js'), 'utf8'), { window: w });
  const e = w.ENC, key = crypto.pbkdf2Sync(pw, Buffer.from(e.salt, 'base64'), e.iter, 32, 'sha256'), buf = Buffer.from(e.ct, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(e.iv, 'base64')); d.setAuthTag(buf.subarray(buf.length - 16));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(0, buf.length - 16)), d.final()]).toString('utf8')).CARS;
}
function pick(c, results) {
  const brand = toks(c.brand).filter(t => t !== 'benz' || c.brand.toLowerCase().indexOf('mercedes') < 0);
  const bsq = sq(c.brand);
  // model çekirdeği: ilk 2 anlamlı sözcük (donanım/motor yazıları aranmaz); tek harfli ilk sözcük atlanır, rakamlar korunur
  let mt = toks(c.model).filter(t => !NOISE.has(t) && !/^d{1,2}$/.test(t) || /^d{2}$/.test(t) && toks(c.model)[0] === t);
  if (mt.length && mt[0].length === 1) mt = mt.slice(1);
  mt = mt.slice(0, 2);
  let best = null;
  for (const r of results) {
    const text = [r.name, ...(r.tags || []).map(t => t.name)].join(' ');
    if (BAD.test(r.name)) continue;
    const hs = sq(text);
    if (!(hs.includes(bsq) || brand.every(b => hs.includes(b)))) continue;
    const need = mt.length ? mt : toks(c.model);
    const hit = need.filter(t => hs.includes(t)).length;
    if (need.length && hit / need.length < 0.99) continue; // çekirdek sözcüklerin hepsi geçmeli
    let s = 10 + hit * 3;
    if (new RegExp('\\b' + c.year + '\\b').test(text)) s += 3;
    else { const y = (text.match(/\b(19|20)\d\d\b/) || [])[0]; if (y && Math.abs(+y - c.year) > 6) s -= 2; }
    s += Math.min(4, Math.log10(1 + (r.likeCount || 0))) + Math.min(2, Math.log10(1 + (r.viewCount || 0)) / 3);
    if (r.staffpickedAt) s += 1;
    s -= Math.max(0, toks(r.name).length - (need.length + brand.length + 3)) * 0.4; // gereksiz uzun/özel adlar
    if (!best || s > best.s) best = { u: r.uid, n: r.name, a: (r.user && (r.user.displayName || r.user.username)) || '', s: +s.toFixed(1) };
  }
  return best;
}
async function search(q) {
  for (let i = 1; i <= 4; i++) {
    try {
      const r = await fetch('https://api.sketchfab.com/v3/search?type=models&embeddable=true&sort_by=-likeCount&count=24&q=' + encodeURIComponent(q), { headers: { 'User-Agent': 'showroom-sync' } });
      if (r.status === 429) { await sleep(5000 * i); continue; }
      if (r.ok) return (await r.json()).results || [];
    } catch (e) { /* tekrar */ }
    await sleep(1500 * i);
  }
  return [];
}
(async () => {
  const all = process.argv.includes('--all'), redo = process.argv.includes('--redo');
  const cars = decryptCars();
  const list = cars.filter(c => all || c.loc === 'İstanbul / Showroom' || /izmir showroom|yenikoy showroom/i.test((c.loc || '').replace(/İ/g, 'I').replace(/ı/g, 'i')));
  const out = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  let n = 0, found = 0;
  const seenQ = {}; // aynı marka+model için tek arama
  for (const c of list) {
    if (out[c.panelId] !== undefined && !redo) continue;
    const q = (c.brand + ' ' + c.model).replace(/\s+/g, ' ').trim();
    const key = q.toLowerCase();
    if (!(key in seenQ)) { seenQ[key] = await search(q); await sleep(700); }
    const m = pick(c, seenQ[key]);
    out[c.panelId] = m ? { ...m, q } : null;
    if (m) found++;
    n++;
    console.log((m ? 'OK  ' : '—   ') + c.year + ' ' + q + (m ? '  →  ' + m.n + ' (' + m.a + ', ' + m.s + ')' : ''));
    if (n % 10 === 0) fs.writeFileSync(OUT, JSON.stringify(out));
  }
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`\n${n} araç arandı, ${found} eşleşme. → sf.json`);
})();
