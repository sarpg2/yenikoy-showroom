// Herkese açık yenikoymotors.com'dan araç özelliklerini çeker (giriş gerekmez). Çıktı: { [panelId]: {etiket: değer} }
// Kullanım: node tools/public.js [çıktı.json]   — sync.js bunu da çağırır (require edilince fetchPublic döner)
const fs = require('fs');
const SITE = 'https://yenikoymotors.com';
const UA = { 'User-Agent': 'Mozilla/5.0 showroom-sync' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 3) {
  for (let i = 1; i <= tries; i++) {
    try { const r = await fetch(SITE + url, { headers: UA }); if (r.ok) return await r.text(); } catch (e) { /* tekrar dene */ }
    await sleep(800 * i);
  }
  return '';
}
const dec = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const it = items[i++]; await fn(it); } })); }

function parseSpecs(h) {
  const o = {};
  for (const m of h.matchAll(/<li>\s*<div>([^<]*)<\/div>\s*<div>([^<]*)<\/div>\s*<\/li>/g)) { const k = dec(m[1]), v = dec(m[2]); if (k && v && !(k in o)) o[k] = v; }
  return o;
}
// sayfadaki araç galerisi: img/araclar/<id>/k/<dosya> (sadece bu aracın, tekrarsız, sayfadaki sırayla)
function parseImgs(h, id) {
  const re = new RegExp('img/+araclar/' + id + '/k/([A-Za-z0-9_%.-]+?[.](?:jpe?g|png|webp))', 'gi');
  return [...new Set([...h.matchAll(re)].map(m => m[1]))];
}
async function fetchPublic(log = console.log) {
  const urls = {}; // id -> yol
  for (let p = 1; p <= 80; p++) {
    const h = await get('/Arac?Page=' + p); let n = 0;
    for (const m of h.matchAll(/href="(\/[a-z0-9-]+\/[a-z0-9-]+\/(\d{4,6}))"/g)) if (!urls[m[2]]) { urls[m[2]] = m[1]; n++; }
    if (!n) break;
  }
  log(`Açık sitede ${Object.keys(urls).length} araç sayfası bulundu`);
  const out = {};
  await pool(Object.entries(urls), 6, async ([id, u]) => { const h = await get(u), sp = parseSpecs(h), imgs = parseImgs(h, id); if (imgs.length) { sp.__imgs = imgs; sp.__url = SITE + u; } if (Object.keys(sp).length) out[id] = sp; });
  log(`${Object.keys(out).length} aracın özellikleri okundu`);
  return out;
}
module.exports = { fetchPublic, parseSpecs, parseImgs };
if (require.main === module) fetchPublic().then(o => { const f = process.argv[2] || 'public.json'; fs.writeFileSync(f, JSON.stringify(o)); const labels = {}; Object.values(o).forEach(s => Object.keys(s).forEach(k => labels[k] = (labels[k] || 0) + 1)); console.log(labels); });
