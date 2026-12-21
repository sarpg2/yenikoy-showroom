(() => {
const BUILD = '12-21 18:14';
// Eski önbellekteki sürüm açıksa: yeni sürüm var mı diye bak, varsa önbelleği temizleyip bir kez yenile
if (location.protocol.startsWith('http') && true) {
  fetch('version.txt?' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(v => {
    v = v.trim(); if (!v || v === BUILD || sessionStorage.getItem('yk-rl') === v) return;
    sessionStorage.setItem('yk-rl', v);
    Promise.all([navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.map(r => r.unregister()))) : 0, window.caches ? caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))) : 0]).finally(() => location.reload());
  }).catch(() => {});
}
const $ = (s, r = document) => r.querySelector(s);
const byId = Object.fromEntries(CARS.map(c => [c.id, c]));
CARS.forEach(c => {
  const s = window.specFor && window.specFor(c); if (!s) return;
  c.spec = s;
  if (s.hp) c.hp = s.hp;
  if (s.nm) c.torque = s.nm;
  if (s.z) c.accel = String(s.z).replace('.', ',') + ' sn';
  if (s.v) c.top = s.v;
  if (s.sanz) c.gearbox = s.sanz;
  if (s.cek) c.drive = s.cek;
});
// panel adları BÜYÜK harfle tutuyor; küçültürken yabancı kelimelerde i yerine ı çıkıyor ("Audı"). Gerçek Türkçe kelimeler kalır.
const TR_I = new Set(['kırmızı', 'sarı', 'zırhlı', 'yarı', 'siyahı', 'aracı', 'kırık', 'altın', 'kızıl', 'fıstık']);
const fixI = s => typeof s !== 'string' ? s : s.replace(/[A-Za-zÇĞİÖŞÜçğıöşüÂâ]+/g, w =>
  !w.includes('ı') || /[çğöşü]/i.test(w) || TR_I.has(w.toLocaleLowerCase('tr')) ? w : w.replace(/ı/g, 'i').replace(/^İns/, 'Ins'));
CARS.forEach(c => ['brand', 'model', 'extra', 'color', 'interior'].forEach(k => { if (c[k]) c[k] = fixI(c[k]); }));
CARS.forEach(c => { if (c.brand === 'Mg') c.brand = 'MG'; if (c.brand === 'KIA') c.brand = 'Kia'; });
// Aston Martin bölgesi 4 slot: 3 üstte, 4.sü DBX S'in altında (sol alt)
ZONES.forEach(z => { if (z.id === 'orta' && z.slots.length === 21) z.slots.splice(7, 1); }); // orta sıranın en solu yok
ZONES.forEach(z => { if (z.id === 'sag') while (z.slots.length < 4) z.slots.push(null); });
const LS = 'yk-showroom-v1';
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(LS + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch {} }
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const fmt = n => n.toLocaleString('tr-TR');
const money = c => c.priceNum ? fmt(c.priceNum) + ' ' + (c.cur === 'EUR' ? '€' : c.cur || 'TL') : 'Fiyat yok';
const hoverPrice = c => c.priceNum >= 100000 ? money(c) : 'Fiyat yok'; // panelde 1.000 TL gibi yer tutucular var
// marka logoları: açık logo seti (github.com/filippofilip95/car-logos-dataset), yüklenemezse kutu gizlenir
// Marka logosu: boş kenarlar kırpılır, alttaki marka yazısı atılır, koyu logolar beyaza çevrilir (küçük boyutta net dursun)
const LOGOS = {};
const LOGO_WHITE = ['audi', 'citroen', 'cupra', 'maserati', 'nissan', 'opel', 'renault', 'smart', 'toyota', 'volvo', 'volkswagen', 'kia', 'skoda', 'jeep'];
// Kartın sahibinden tuşu: aracın kendi ilanı açılır; ilanı olmayan araçta tuş gridir.
// Panelden henüz hiç link gelmediyse marka + model araması açılır (herkesi "ilanda değil" göstermemek için).
function setSah(c) {
  const v = $('#ovVin'); // plaka ve şasi: yalnız onaylı hesapta yüklenir; dokununca kopyalanır
  const parts = [c.plate && ['Plaka', plateShow(c.plate), c.plate], c.sasi && [c.sasi.length < 8 ? 'Şasi (son haneler)' : 'Şasi', c.sasi, c.sasi]].filter(Boolean);
  v.hidden = !parts.length;
  v.innerHTML = parts.map(([l, shown, raw]) => `<button type="button" data-copy="${esc(raw)}"><small>${l}</small><b>${esc(shown)}</b></button>`).join('');
  v.onclick = e => {
    const t = e.target.closest('[data-copy]'); if (!t || !navigator.clipboard) return;
    navigator.clipboard.writeText(t.dataset.copy).then(() => { const s = t.querySelector('small'), o = s.textContent; s.textContent = 'Kopyalandı'; setTimeout(() => { s.textContent = o; }, 1200); }).catch(() => {});
  };
  const d = $('#ovDan'); // paneldeki yetkili irtibat
  d.hidden = !c.dan;
  d.textContent = c.dan ? 'Danışman: ' + (/yetkili/i.test(c.dan) ? 'Yeniköy Motors' : c.dan) : '';
  const b = $('#ovSah'), haveLinks = CARS.some(x => x.sah), off = haveLinks && !c.sah;
  b.classList.toggle('off', off);
  b.textContent = off ? 'Sahibinden’de ilan yok' : 'Sahibinden ilanı ↗';
  if (off) { b.removeAttribute('href'); b.setAttribute('aria-disabled', 'true'); }
  else { b.href = c.sah || sahURL(c); b.removeAttribute('aria-disabled'); }
}
function logoSlug(c) {
  const k = String(c.brand || '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
  return k === 'ds-automobiles' ? 'ds' : k;
}
function logoHTML(c) {
  const k = logoSlug(c); if (!k) return '';
  const url = k === 'morgan' ? 'https://yenikoymotors.com/img/logo/morgan.svg' : 'https://cdn.jsdelivr.net/gh/filippofilip95/car-logos-dataset@master/logos/thumb/' + k + '.png';
  const raw = k !== 'morgan' && !LOGOS[k];
  return `<span class="blogo b-${k}"><img src="${LOGOS[k] || url}" alt="${c.brand}" draggable="false"${raw ? ` crossorigin="anonymous" data-k="${k}" onload="ykLogo(this)"` : ''} onerror="this.parentNode.style.display='none'"></span>`;
}
window.ykLogo = img => {
  const k = img.dataset.k; if (!k) return;
  delete img.dataset.k;
  if (LOGOS[k]) { img.src = LOGOS[k]; return; }
  try {
    const W = img.naturalWidth, H = img.naturalHeight, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const x = cv.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, W, H).data;
    const filled = y => { for (let i = 0; i < W; i++) if (d[(y * W + i) * 4 + 3] > 40) return true; return false; };
    let top = 0; while (top < H - 1 && !filled(top)) top++;
    let bot = H - 1; while (bot > top && !filled(bot)) bot--;
    // amblemin altında boşlukla ayrılmış yazı varsa yalnız amblem alınır
    for (let y = top + 1; y < bot; y++) if (!filled(y) && y - top >= (bot - top) * 0.5) { bot = y - 1; break; }
    let l = W, r = 0;
    for (let y = top; y <= bot; y++) for (let i = 0; i < W; i++) if (d[(y * W + i) * 4 + 3] > 40) { if (i < l) l = i; if (i > r) r = i; }
    const w = r - l + 1, h = bot - top + 1, s = Math.min(1, 128 / h, 220 / w);
    const out = document.createElement('canvas'); out.width = Math.round(w * s); out.height = Math.round(h * s);
    const o = out.getContext('2d'); o.imageSmoothingQuality = 'high';
    o.drawImage(cv, l, top, w, h, 0, 0, out.width, out.height);
    if (LOGO_WHITE.includes(k)) { o.globalCompositeOperation = 'source-in'; o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height); }
    LOGOS[k] = out.toDataURL();
    img.src = LOGOS[k];
  } catch (e) { /* işlenemezse logo olduğu gibi kalır */ }
};
// sahibinden araması: marka + modelin ilk iki kelimesi (tam model adı sonuç vermeyecek kadar uzun oluyor)
const sahURL = c => {
  const words = [...new Set(String(c.model || '').split(' ').filter(w => w && w !== '-'))].slice(0, 2);
  const q = encodeURIComponent([c.brand, ...words].join(' '));
  return `https://www.sahibinden.com/kelime-ile-arama?query_text_mf=${q}&query_text=${q}`;
};
const kStatus = c => c.status === 'KONSİNYE';
const title = c => `${c.brand} ${c.model}`;
const isShow = c => c.loc === 'İstanbul / Showroom';
const isIzm = c => /izmir showroom|yenikoy showroom/i.test((c.loc || '').replace(/İ/g, 'I').replace(/ı/g, 'i'));
const cutoutSrc = c => c.cutout ? `img/${c.cutout}.png` : '';
const photoOf = c => c.photo || cutoutSrc(c);
const photosOf = c => [...new Set([c.photo, ...(c.photos || []).map(f => f.startsWith('photo/') ? f : `https://yenikoymotors.com/img/araclar/${c.panelId}/k/${f}`)].filter(Boolean))]
  // kapak fotoğrafı farklı yazımla (// gibi) listede ikinci kez çıkmasın
  .filter((u, i, a) => a.findIndex(x => x.replace(/img[/]+/, 'img/') === u.replace(/img[/]+/, 'img/')) === i);
const imgTag = (src, cls = '') => src ? `<img ${cls ? `class="${cls}" ` : ''}src="${esc(src)}" alt="" loading="lazy" draggable="false" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'nophoto',textContent:'Foto yok'}))">` : '<span class="nophoto">Foto yok</span>';

// ---------- üstten siluet (PDF'teki gibi): gövde tipine göre çizim, panelde yazan renge boyalı ----------
const SILK = {
  coupe:  { y0: 8, y1: 212, hf: 37, hm: 43, hr: 41, cs: 88, ce: 148, gw: 29 },
  sedan:  { y0: 6, y1: 214, hf: 39, hm: 43, hr: 41, cs: 80, ce: 160, gw: 33 },
  suv:    { y0: 6, y1: 214, hf: 43, hm: 47, hr: 46, cs: 74, ce: 172, gw: 38, rails: 1 },
  cabrio: { y0: 8, y1: 212, hf: 37, hm: 43, hr: 41, cs: 84, ce: 150, gw: 31, open: 1 }
};
function silSym(k, p) {
  const { y0, y1, hf, hm, hr, cs, ce, gw } = p, L = y1 - y0, X = (d) => 50 + d, M = (d) => 50 - d;
  const half = `M50 ${y0} C${X(hf * .55)} ${y0} ${X(hf * .95)} ${y0 + 10} ${X(hf)} ${y0 + 32} C${X(hf + 1)} ${y0 + 55} ${X(hm)} ${y0 + 75} ${X(hm)} ${y0 + 95} L${X(hm)} ${y1 - 70} C${X(hm)} ${y1 - 45} ${X(hr)} ${y1 - 25} ${X(hr - 6)} ${y1 - 12} C${X(hr - 12)} ${y1 - 3} ${X(20)} ${y1} 50 ${y1}Z`;
  const both = (d, a = '') => `<path d="${d}" ${a}/><path d="${d}" transform="translate(100 0) scale(-1 1)" ${a}/>`;
  const wy = [y0 + L * .2, y0 + L * .74];
  let s = `<symbol id="sil-${k}" viewBox="0 0 100 220">`;
  wy.forEach(y => { s += `<rect x="${M(hm + 4)}" y="${y}" width="9" height="32" rx="3.5" fill="#0a0a0b"/><rect x="${X(hm - 5)}" y="${y}" width="9" height="32" rx="3.5" fill="#0a0a0b"/>`; });
  s += both(half, 'fill="var(--car)" stroke="rgba(0,0,0,.55)" stroke-width="1.2"');
  s += `<rect x="48.8" y="${y0 + 2}" width="2.4" height="${L - 4}" fill="var(--car)"/>`;
  s += both(half, 'fill="url(#silSheen)"') + both(half, 'fill="url(#silSheenV)"');
  wy.forEach(y => { s += both(`M${X(hm - 11)} ${y - 2} Q${X(hm - 1)} ${y + 16} ${X(hm - 11)} ${y + 34} L${X(hm + 1)} ${y + 34} L${X(hm + 1)} ${y - 2}Z`, 'fill="#000" opacity=".3"'); });
  s += both(`M${X(hm - 1)} ${cs + 8} L${X(gw + 2)} ${cs + 8} M${X(hm - 1)} ${ce - 6} L${X(gw + 2)} ${ce - 6}`, 'stroke="rgba(0,0,0,.32)" stroke-width=".9" fill="none"');
  s += `<path d="M${X(12)} ${y0 + 16} L${X(hf * .62)} ${cs - 6} M${M(12)} ${y0 + 16} L${M(hf * .62)} ${cs - 6}" stroke="rgba(0,0,0,.2)" stroke-width="1.2" fill="none"/>`;
  s += `<rect x="38" y="${y0 + 1}" width="24" height="5" rx="2.5" fill="#0a0a0b" opacity=".75"/>`;
  s += both(`M${X(hf * .5)} ${y0 + 13} L${X(hf * .93)} ${y0 + 25} L${X(hf * .9)} ${y0 + 30} L${X(hf * .45)} ${y0 + 19}Z`, 'fill="#e3e8ee" opacity=".85"');
  s += both(`M${X(hr * .45)} ${y1 - 4} L${X(hr * .83)} ${y1 - 10}`, 'stroke="#c4121c" stroke-width="2.4" stroke-linecap="round" fill="none"');
  if (p.open) {
    s += `<path d="M${M(gw * .85)} ${cs - 14} L${X(gw * .85)} ${cs - 14} L${X(gw)} ${cs + 2} L${M(gw)} ${cs + 2}Z" fill="url(#silGlass)"/>`;
    s += `<rect x="${M(gw * .9)}" y="${cs + 2}" width="${gw * 1.8}" height="${ce - cs + 6}" rx="6" fill="#2a1d16"/>`;
    [-1, 1].forEach(d => { const x = d < 0 ? M(gw * .78) : X(gw * .05); s += `<rect x="${x}" y="${cs + 12}" width="${gw * .73}" height="${(ce - cs) * .55}" rx="6" fill="#7a5238"/><rect x="${x + 3}" y="${cs + 6}" width="${gw * .73 - 6}" height="7" rx="3" fill="#8d6244"/>`; });
    s += `<rect x="${M(hm - 5)}" y="${ce + 8}" width="${(hm - 5) * 2}" height="${y1 - ce - 30}" rx="10" fill="var(--car)" stroke="rgba(0,0,0,.35)" stroke-width="1"/><rect x="${M(hm - 5)}" y="${ce + 8}" width="${(hm - 5) * 2}" height="${y1 - ce - 30}" rx="10" fill="url(#silSheen)"/>`;
  } else {
    s += both(`M${X(gw * .82)} ${cs - 16} L${X(gw)} ${cs + 4} L${X(gw)} ${ce - 8} L${X(gw * .8)} ${ce + 14} L50 ${ce + 14} L50 ${cs - 16}Z`, 'fill="url(#silGlass)"');
    s += `<rect x="${M(gw * .76)}" y="${cs + 9}" width="${gw * 1.52}" height="${ce - cs - 12}" rx="7" fill="var(--car)" stroke="rgba(0,0,0,.4)" stroke-width="1"/>`;
    s += `<rect x="${M(gw * .76)}" y="${cs + 9}" width="${gw * 1.52}" height="${ce - cs - 12}" rx="7" fill="url(#silSheen)"/>`;
    if (p.rails) s += `<path d="M${X(gw * .7)} ${cs + 14} L${X(gw * .7)} ${ce - 8} M${M(gw * .7)} ${cs + 14} L${M(gw * .7)} ${ce - 8}" stroke="rgba(0,0,0,.5)" stroke-width="2" fill="none"/><rect x="${M(gw * .4)}" y="${cs + 22}" width="${gw * .8}" height="${(ce - cs) * .42}" rx="4" fill="#0d1117" opacity=".55"/>`;
  }
  s += both(`M${X(hm - 2)} ${cs - 2} q7 -2 8 3 q-1 4 -8 3Z`, 'fill="var(--car)" stroke="rgba(0,0,0,.5)" stroke-width="1"');
  return s + '</symbol>';
}
function silMoto() {
  return `<symbol id="sil-moto" viewBox="0 0 100 220"><rect x="45" y="18" width="10" height="46" rx="5" fill="#0a0a0b"/><rect x="45" y="150" width="10" height="52" rx="5" fill="#0a0a0b"/>
  <path d="M30 70 L70 70 M50 64 L50 150" stroke="#222" stroke-width="3" fill="none"/><path d="M22 66 L78 66" stroke="#111" stroke-width="5" stroke-linecap="round"/>
  <ellipse cx="50" cy="96" rx="17" ry="26" fill="var(--car)" stroke="rgba(0,0,0,.5)"/><rect x="40" y="118" width="20" height="36" rx="9" fill="#17181b"/><ellipse cx="50" cy="96" rx="17" ry="26" fill="url(#silSheen)"/></symbol>`;
}
function ensureSil() {
  if (document.getElementById('silDefs')) return;
  const d = document.createElement('div');
  d.innerHTML = `<svg id="silDefs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="silGlass" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2a3544"/><stop offset=".5" stop-color="#0b0f15"/><stop offset="1" stop-color="#1b222d"/></linearGradient><linearGradient id="silSheenV" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".35" stop-color="#fff" stop-opacity=".03"/><stop offset=".7" stop-color="#000" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient><linearGradient id="silSheen" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>${Object.entries(SILK).map(([k, p]) => silSym(k, p)).join('')}${silMoto()}</defs></svg>`;
  document.body.appendChild(d.firstChild);
}
function silKind(c) {
  if (c.kind) return c.kind; // müşteri aracı: kasa tipi seçilerek verilir
  const n = ((c.brand || '') + ' ' + (c.model || '')).toLowerCase(), b = (c.body || '').toLowerCase();
  if (/motosiklet/.test(b) || /\bce ?04\b|scooter|motorrad|moto\b/.test(n)) return 'moto';
  if (/cabrio|volante|roadster|spider|spyder|plus four|plus 4|\bsl ?\d|convertible|targa|speedster|\bz4\b|mx-5|traktör/.test(n)) return 'cabrio';
  if (/suv/.test(b) || /dbx|urus|cullinan|purosangue|cayenne|range rover|\bg ?\d{3}\b|g-class|bentayga|e-hs9|\bx[1-7]\b|\bq[2-8]\b|\bgl[abces]\b|macan|defender|discovery|kodiaq|xc ?\d{2}|t-roc|kuga|puma|tiguan|cross turismo|touareg|\bq\d\b|\bgls\b/.test(n)) return 'suv';
  if (/spor/.test(b) || /vantage|\bdb ?\d|dbs|vanquish|rapide|huracan|huracán|488|cilindri|roma\b|\b911\b|gt3|sls|mustang|challenger|spectre|granturismo|supersport|f-type|amg gt|corvette|\bgt\b|lotus|emira|artura|f8|sf90|296/.test(n)) return 'coupe';
  return 'sedan';
}
// renk: metindeki İLK geçen renk adı kazanır (örn. "BEYAZ (SİYAH TAVAN)" → beyaz, "GRİ / BEYAZ" → gri)
const SILCOL = [
  ['#16171a', ['siyah', 'black', 'nero', 'onyx', 'obsidyen', 'obsidian', 'noir', 'beluga', 'jet ']],
  ['#ecedee', ['beyaz', 'white', 'bianco', 'inci', 'ivory', 'sedefli', 'pearl']],
  ['#5a1822', ['bordo', 'burgundy', 'maroon', 'wine']],
  ['#b3202a', ['kırmızı', 'kirmizi', 'red', 'rosso', 'rouge', 'ruby', 'scarlet', 'corsa', 'supernova']],
  ['#16254a', ['lacivert', 'navy', 'midnight', 'maritime']],
  ['#24479a', ['mavi', 'blue', 'blu', 'bleu', 'azzurro', 'iguazu']],
  ['#1f5240', ['yeşil', 'yesil', 'green', 'verde', 'mantis', 'emerald', 'malachite', 'minotaur', 'lime']],
  ['#4d5158', ['füme', 'antrasit', 'anthracite', 'grafit', 'graphite', 'gunmetal', 'magnetic grey', 'titan', 'zinc', 'storm', 'tempest', 'charcoal', 'tungsten', 'xenon', 'apex', 'cambrian', 'regal']],
  ['#b5b9be', ['gümüş', 'gumus', 'silver', 'argento', 'platin', 'aluminite', 'skye', 'quantum']],
  ['#85898f', ['gri', 'grey', 'gray', 'grigio', 'nardo', 'cement', 'aragonit', 'china', 'charante', 'alpine', 'brooklyn']],
  ['#cfae52', ['sarı', 'sari', 'yellow', 'giallo', 'gold', 'altın', 'altin', 'champagne', 'şampanya']],
  ['#d8701c', ['turuncu', 'orange', 'arancio', 'flame', 'magma', 'lava']],
  ['#6b4a33', ['kahve', 'brown', 'bronz', 'cognac', 'chestnut', 'copper', 'bakır', 'magneto']],
  ['#cdbfa0', ['bej', 'krem', 'cream', 'beige', 'sand', 'kum', 'stone']],
  ['#8a6a98', ['mor', 'purple', 'violet', 'lila', 'lilac', 'pembe', 'pink', 'rose', 'mauve', 'amethyst']]
];
function silColor(c) {
  const t = (c.color || '').replace(/İ/g, 'i').replace(/I/g, 'i').toLowerCase().replace(/ı/g, 'i').replace(/şase.*$/i, '').replace(/[()]/g, ' ');
  let best = null, pos = 1e9;
  for (const [hx, names] of SILCOL) for (const n of names) { const k = t.indexOf(n.replace(/ı/g, 'i')); if (k >= 0 && k < pos) { pos = k; best = hx; } }
  return best || '#7b8088';
}
function silHTML(c) { ensureSil(); return `<div class="pic sil" style="--car:${silColor(c)}"><svg viewBox="${silKind(c) === 'moto' ? '24 10 52 200' : '6 4 88 212'}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(c.brand + ' ' + c.model)}"><use href="#sil-${silKind(c)}"/></svg></div>`; }

// ön ve orta sıraya sonradan yer eklenebilir: ek yerler 20'den sonra durur (ön: 20-21, orta: 22-24), sıra en çok 9 araç alır
ZONES.forEach(z => { if (z.id === 'orta') while (z.slots.length < 25) z.slots.push(null); });
const EXTRA = [{ from: 20, max: 2 }, { from: 22, max: 3 }];
let hx = store.get('hx1', [0, 0]); // eklenen boş yer sayısı: [ön, orta]
function extraCount(slots, ri) {
  const e = EXTRA[ri]; let n = Math.min(e.max, +hx[ri] || 0);
  for (let i = 0; i < e.max; i++) if (slots[e.from + i]) n = Math.max(n, i + 1);
  return n;
}
const slotShown = (z, i) => z.id !== 'orta' || i < 20 || EXTRA.some((e, ri) => i >= e.from && i < e.from + extraCount(z.slots, ri));
// ---------- plan: 3 bölge, her bölgede sabit sayıda slot ----------
let layout = loadLayout();
function loadLayout() {
  const saved = store.get('layout3', null);
  const valid = new Set(CARS.map(c => c.id)), used = new Set();
  return ZONES.map((z, zi) => {
    let src = saved && saved[zi] ? saved[zi].slots : z.slots;
    if (z.id === 'orta' && src.length === 21) { src = src.slice(); src.splice(7, 1); }
    const slots = z.slots.map((_, i) => { const id = src[i]; if (id && valid.has(id) && !used.has(id)) { used.add(id); return id; } return null; });
    return { id: z.id, slots };
  });
}
const saveLayout = () => store.set('layout3', layout);
// her slotun açısı (derece): showroomda araçlar yamuk durur; açı araca değil yere bağlı
let rots = store.get('rot1', {});
// Showroom zemini (orta bölge, Sarp'ın PDF'ine göre): ön sıra 7, orta sıra 6 (en sol yok), arka sıra 7 (2 masa arasında). [x%, y%, varsayılan açı°]
const HALL = [[9, 20, 0], [23, 20, 0], [37, 20, 0], [51, 20, 0], [65, 20, 0], [79, 20, 0], [93, 20, 0],
  [12, 50, 0], [25.5, 50, 0], [38.5, 50, 0], [52, 50, 0], [66, 50, 0], [80, 50, 0],
  [6.3, 80, 0], [16.8, 80, 0], [39.5, 80, 0], [50, 80, 0], [72.7, 80, 0], [83.2, 80, 0], [93.7, 80, 0]];
const DESK_DEF = [[28.2, 80, 0], [61.4, 80, 0]]; // resepsiyon masaları: [x%, y%, açı] — sürükleyerek taşınır
let deskRot = store.get('deskrot3', []);
const desks = DESK_DEF.map((d, i) => [d[0], d[1], +deskRot[i] || 0]); // açı kayıtlı
let deskOrd = store.get('deskord', [0, 1]); // hangi masa hangi yerde
const swapDesks = () => { deskOrd = [deskOrd[1], deskOrd[0]]; store.set('deskord', deskOrd); renderPlan(); };
// Showroom'daki çalışma masası, kuş bakışı: sade meşe masa, önünde karşılıklı iki berjer ve ortada sehpa
const deskSVG = (i) => {
  // 1. masada laptop, 2. masada beyaz all-in-one (2. masada ayrıca sağda bir laptop)
  const pc = i === 0
    ? '<rect x="49" y="29" width="22" height="15" rx="1.5" fill="#7d8189"/><rect x="49" y="42" width="22" height="4" rx="1" fill="#26282d"/>'
    : '<g fill="#f2f3f5" stroke="#a9adb4" stroke-width=".7"><rect x="28" y="20" width="21" height="8" rx="1.5"/><rect x="52" y="21" width="4.5" height="6.5" rx="2.2"/><rect x="34" y="40" width="13" height="9" rx="1.5"/><rect x="25" y="37" width="31" height="6" rx="1.5"/></g><path d="M27 37.8h27" stroke="#4a4e55" stroke-width="1.2"/><rect x="70" y="21" width="22" height="15" rx="1.5" fill="#7d8189"/><rect x="70" y="34" width="22" height="4" rx="1" fill="#26282d"/>';
  const berjer = (x, r) => `<g transform="translate(${x} 87) rotate(${r}) scale(.84)">
    <path d="M-25 8C-27 -17 -15 -27 0 -27S27 -17 25 8L22 21Q19 25 15 21L16 2C15 -9 9 -14 0 -14S-15 -9 -16 2L-15 21Q-19 25 -22 21Z" fill="#b9834f" stroke="#7d5330" stroke-width="1.2"/>
    <path d="M-16 2C-15 -9 -9 -14 0 -14S15 -9 16 2L16 19Q16 24 10 24H-10Q-16 24 -16 19Z" fill="#ddccae" stroke="#a8916c" stroke-width="1"/></g>`;
  // bilgisayarın karşısındaki siyah ofis sandalyesi (sırtlık masadan uzak tarafta)
  const ofis = x => `<g transform="translate(${x} 0)" fill="#34363c" stroke="#0a0a0c" stroke-width="1.6">
    <rect x="-16" y="-6" width="5" height="18" rx="2.5"/><rect x="11" y="-6" width="5" height="18" rx="2.5"/>
    <rect x="-12" y="-10" width="24" height="28" rx="8"/>
    <path d="M-14 -11Q0 -26 14 -11L12 -4Q0 -14 -12 -4Z" fill="#4a4d55"/></g>`;
  return `<svg viewBox="0 -22 120 134" aria-label="Çalışma masası">
  ${i === 0 ? ofis(60) : ofis(40) + ofis(81)}
  <rect x="9" y="14" width="102" height="46" rx="3" fill="#a9692a" stroke="#6e431a" stroke-width="1.2"/>
  <rect x="24" y="16" width="72" height="42" rx="1.5" fill="#c28238"/>
  ${pc}
  ${berjer(26, -90)}${berjer(94, 90)}
  <rect x="50" y="75" width="20" height="24" rx="1.5" fill="#c28238" stroke="#7a4a1c"/></svg>`;
};
const rotOf = (z, s) => { const v = rots[z + ':' + s]; if (v !== undefined) return +v || 0; return 0; };
function setRot(z, s, d) { d = ((Math.round(d) % 360) + 360) % 360; if (d > 180) d -= 360; rots[z + ':' + s] = d; store.set('rot1', rots); renderPlan(); }
const placed = () => new Set(layout.flatMap(z => z.slots).filter(Boolean));
const planOrder = () => layout.flatMap(z => z.slots).filter(Boolean);
function findSlot(id) { for (let z = 0; z < layout.length; z++) { const i = layout[z].slots.indexOf(id); if (i >= 0) return [z, i]; } return null; }

// Showroom'daki gerçek yerler: sıra etiketleri (orta bölge 3 sıra x 7) ve işaretler.
const SIRALAR = ['ÖN SIRA · giriş kapısı & resepsiyon tarafı', 'ORTA SIRA', 'ARKA SIRA · cam cepheli arka duvar'];
const MARK = { orta: { top: 'Giriş kapısı · Resepsiyon', bottom: 'Arka duvar' } };
const deskHTML = i => `<div class="desk" data-i="${i}" title="Çalışma masası"><div class="dart" style="transform:rotate(${desks[i][2] || 0}deg)">${deskSVG(i)}</div><div class="drot"><button data-d="-15" title="Sola çevir">↺</button><button data-d="0" title="Düzelt">⟂</button><button data-d="15" title="Sağa çevir">↻</button><button data-d="180" class="flip" title="Tam ters çevir">180°</button><button data-swap="1" title="Diğer masayla yer değiştir">⇄</button></div></div>`;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.hrows .desk'); if (!el || e.target.closest('.drot') || e.button > 0) return;
  e.preventDefault();
  const x0 = e.clientX, y0 = e.clientY, base = el.style.transform, home = el.closest('.deskcell');
  const other = [...el.closest('.hrows').querySelectorAll('.deskcell')].find(c => c !== home);
  const over = ev => { const r = other.getBoundingClientRect(), pad = 24; return ev.clientX > r.left - pad && ev.clientX < r.right + pad && ev.clientY > r.top - pad && ev.clientY < r.bottom + pad; };
  const move = ev => { el.classList.add('moving'); el.style.transform = `translate(${ev.clientX - x0}px,${ev.clientY - y0}px) ${base}`; other.classList.toggle('drop', over(ev)); };
  const end = ev => {
    document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end);
    el.classList.remove('moving'); el.style.transform = base; other.classList.remove('drop');
    if (ev.type === 'pointerup' && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8 && over(ev)) swapDesks();
  };
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
});
// orta bölge satırları: ön sıra 7 slot, orta sıra 6 slot (en sol yok), arka sıra 7 slot + 2 sabit masa
const HROWS = [{ name: 'Ön sıra', cells: [0, 1, 2, 3, 4, 5, 6] }, { name: 'Orta sıra', cells: [7, 8, 9, 10, 11, 12] }, { name: 'Arka sıra · çalışma masaları', cells: [13, 14, 15, 'd0', 16, 17, 'd1', 18, 19] }];
let hallFit = false; // telefonda: salonu ekrana sığdır / yakından kaydır
function renderPlan() {
  const floor = $('#floor'), keepX = $('.hrows', floor)?.scrollLeft || 0; floor.innerHTML = '';
  layout.forEach((zl, zi) => {
    const z = ZONES[zi], hall = z.id === 'orta';
    const el = document.createElement('div'); el.className = 'zone ' + z.id;
    const n = zl.slots.filter(Boolean).length;
    el.innerHTML = `<h3>${esc(z.name)} <span>${n}/${zl.slots.filter((_, i) => slotShown(zl, i)).length}</span>${hall ? `<button type="button" class="fitbtn">${hallFit ? 'Yakınlaştır' : 'Tümünü gör'}</button>` : ''}</h3>` + (hall ? '<div class="hrows"></div>' : `<div class="slots" style="grid-template-columns:repeat(${z.cols},minmax(0,1fr))"></div>`);
    const mk = (id, si) => {
      const s = document.createElement('div'); s.className = 'slot'; s.dataset.z = zi; s.dataset.s = si;
      if (id) { const t = tile(byId[id]); const r = rotOf(zi, si); if (r) t.style.setProperty('--rot', r + 'deg'); t.classList.toggle('rotd', !!r); s.appendChild(t); }
      return s;
    };
    if (hall) {
      const box = $('.hrows', el);
      HROWS.forEach((row, ri) => {
        const l = document.createElement('div'); l.className = 'hrow-lbl'; l.textContent = row.name; box.appendChild(l);
        const ex = EXTRA[ri], extra = ex ? extraCount(zl.slots, ri) : 0;
        if (ex) {
          const tools = document.createElement('span'); tools.className = 'hrow-tools';
          const add = (txt, label, ok, to) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.setAttribute('aria-label', label); b.disabled = !ok; b.onclick = () => { hx = [0, 1].map(k => k === ri ? to : extraCount(zl.slots, k)); store.set('hx1', hx); renderPlan(); }; tools.appendChild(b); };
          add('+ Yer ekle', row.name + ': yer ekle', extra < ex.max, extra + 1);
          if (extra) add('− Boş yeri sil', row.name + ': boş yeri sil', !zl.slots[ex.from + extra - 1], extra - 1);
          l.appendChild(tools);
        }
        const r = document.createElement('div'); r.className = 'hrow r' + ri;
        (ex ? row.cells.concat(Array.from({ length: extra }, (_, i) => ex.from + i)) : row.cells).forEach(c => { if (typeof c === 'string') { const d = document.createElement('div'); d.className = 'deskcell'; d.innerHTML = deskHTML(deskOrd[+c.slice(1)]); r.appendChild(d); } else r.appendChild(mk(zl.slots[c], c)); });
        box.appendChild(r);
      });
    } else { const wrap = $('.slots', el); zl.slots.forEach((id, si) => wrap.appendChild(mk(id, si))); }
    floor.appendChild(el);
    if (hall) {
      el.classList.toggle('fit', hallFit);
      $('.hrows', el).scrollLeft = keepX;
      $('.fitbtn', el).onclick = () => { hallFit = !hallFit; renderPlan(); };
    }
  });
  $('#count').textContent = `${true ? 'sürüm ' + BUILD + ' · ' : ''}${CARS.length} araç panelde · ${CARS.filter(isShow).length} showroom · ${planOrder().length} planda`;
  renderPalette();
}
function tile(c) {
  const t = document.createElement('div'); t.className = 'tile'; t.dataset.id = c.id;
  t.innerHTML = `${logoHTML(c)}<span class="tprice">${hoverPrice(c)}</span><span class="dot ${kStatus(c) ? 'k' : ''}"></span>${c.cutout ? `<div class="pic">${imgTag(cutoutSrc(c))}</div>` : silHTML(c)}<div class="cap"><b>${esc(c.model)}</b><i>${c.year} · ${esc(c.brand)}</i></div><div class="rot"><button data-d="-15" title="Sola çevir">↺</button><button data-d="0" title="Düzelt">⟂</button><button data-d="15" title="Sağa çevir">↻</button></div>`;
  return t;
}

// resepsiyon masaları sabit; sadece döndürülür (↺ ↻, 15°)
document.addEventListener('click', e => {
  const b = e.target.closest('.desk .drot button'); if (!b) return;
  if (b.dataset.swap) { swapDesks(); return; }
  const el = b.closest('.desk'), i = +el.dataset.i, d = +b.dataset.d;
  desks[i][2] = d === 0 ? 0 : (((desks[i][2] || 0) + d) % 360 + 360) % 360;
  deskRot[i] = desks[i][2]; store.set('deskrot3', deskRot);
  el.querySelector('.dart').style.transform = `rotate(${desks[i][2]}deg)`;
});

$('#floor').addEventListener('click', e => {
  const b = e.target.closest('.rot button'); if (!b) return;
  const s = b.closest('.slot'), z = +s.dataset.z, i = +s.dataset.s, d = +b.dataset.d;
  setRot(z, i, d === 0 ? 0 : rotOf(z, i) + d);
});

// ---------- tüm araçlar paleti ----------
const pal = { q: '', f: 'show', hidePlaced: true, n: 60 };
function paletteList() {
  const q = pal.q.trim().toLocaleLowerCase('tr'), p = placed();
  return CARS.filter(c => (!pal.hidePlaced || !p.has(c.id)) &&
    (pal.f === 'all' || (pal.f === 'show' && isShow(c)) || (pal.f === 'izm' && isIzm(c)) || (pal.f === 'stok' && c.status === 'STOK') || (pal.f === 'kons' && kStatus(c))) &&
    (!q || plateHit(c, q) || [c.brand, c.model, c.color, c.year, c.loc, c.no].join(' ').toLocaleLowerCase('tr').includes(q)));
}
function renderPalette() {
  const list = paletteList(), box = $('#palGrid');
  $('#palCount').textContent = `${list.length} araç`;
  box.innerHTML = list.slice(0, pal.n).map(c => `<div class="pcard" data-id="${c.id}"><span class="tprice">${hoverPrice(c)}</span><span class="dot ${kStatus(c) ? 'k' : ''}"></span><div class="pic">${imgTag(photoOf(c))}</div><div class="cap"><b>${esc(c.model)}</b><i>${c.year} · ${esc(c.brand)}</i></div></div>`).join('') || '<div class="empty">Bu filtrede araç yok.</div>';
  $('#palMore').hidden = list.length <= pal.n; $('#palMore').textContent = `Daha fazla göster (${list.length - pal.n})`;
}
$('#palQ').oninput = e => { pal.q = e.target.value; pal.n = 60; renderPalette(); };
$('#palChips').onclick = e => { const b = e.target.closest('button'); if (!b) return; pal.f = b.dataset.f; pal.n = 60; [...$('#palChips').children].forEach(x => x.classList.toggle('on', x === b)); renderPalette(); };
$('#palHide').onchange = e => { pal.hidePlaced = e.target.checked; renderPalette(); };
$('#palMore').onclick = () => { pal.n += 60; renderPalette(); };

// ---------- sürükle-bırak (fare + dokunmatik) ----------
(() => {
  let st = null;
  const SRC = '.tile,.pcard';
  document.addEventListener('pointerdown', e => {
    if (e.target.closest('.rot')) return;
    const t = e.target.closest(SRC); if (!t || e.button > 0 || !$('#plan').contains(t)) return;
    st = { t, id: t.dataset.id, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', on: false, pid: e.pointerId, timer: null, fromPal: t.classList.contains('pcard') };
    if (st.touch) st.timer = setTimeout(() => start(e.clientX, e.clientY), 260);
  });
  window.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.pid) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.on) {
      if (st.touch) { if (Math.hypot(dx, dy) > 8) cancel(); return; }
      if (Math.hypot(dx, dy) > 6) start(e.clientX, e.clientY); else return;
    }
    move(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', e => {
    if (!st || e.pointerId !== st.pid) return;
    clearTimeout(st.timer);
    if (st.on) drop(e.clientX, e.clientY);
    else openCard(st.id, st.fromPal ? paletteList().map(c => c.id) : null);
    cleanup();
  });
  window.addEventListener('pointercancel', () => { if (st && st.on) cleanup(); else cancel(); });
  window.addEventListener('touchmove', e => { if (st && st.on) e.preventDefault(); }, { passive: false });
  $('#plan').addEventListener('contextmenu', e => { if (st) e.preventDefault(); });

  function start(x, y) {
    st.on = true; navigator.vibrate && navigator.vibrate(12);
    const r = st.t.getBoundingClientRect();
    const g = st.t.cloneNode(true); g.classList.add('ghost'); g.style.cssText = `width:${r.width}px;height:${r.height}px`;
    [['position', 'fixed'], ['left', '0'], ['top', '0'], ['z-index', '2147483000'], ['pointer-events', 'none'], ['margin', '0'], ['display', 'flex']].forEach(([k, v]) => g.style.setProperty(k, v, 'important'));
    st.dx = x - r.left; st.dy = y - r.top; st.ghost = g; document.body.appendChild(g);
    st.t.classList.add('drag'); document.body.style.userSelect = 'none'; document.body.style.cursor = 'grabbing'; $('#plan').classList.add('dragging');
    move(x, y);
  }
  function target(x, y) {
    st.ghost.style.display = 'none';
    const el = document.elementFromPoint(x, y); st.ghost.style.display = '';
    if (!el) return null;
    const s = el.closest('.slot'); if (s) return s;
    return el.closest('.palette') || null;
  }
  function move(x, y) {
    st.ghost.style.transform = `translate(${x - st.dx}px,${y - st.dy}px) scale(1.06) rotate(-2deg)`;
    const s = target(x, y);
    if (st.over !== s) { st.over && st.over.classList.remove('over'); st.over = s; s && s.classList.add('over'); }
    if (y < 130) scrollBy(0, -16); else if (y > innerHeight - 70) scrollBy(0, 16);
    const h = document.querySelector('.hrows'); if (h) { const r = h.getBoundingClientRect(); if (y > r.top && y < r.bottom) { if (x < r.left + 36) h.scrollLeft -= 10; else if (x > r.right - 36) h.scrollLeft += 10; } }
  }
  function drop(x, y) {
    const s = target(x, y); if (!s) return;
    const from = findSlot(st.id);
    if (s.classList.contains('palette')) { if (from) { layout[from[0]].slots[from[1]] = null; saveLayout(); renderPlan(); } return; }
    const [tz, ts] = [+s.dataset.z, +s.dataset.s];
    if (from && from[0] === tz && from[1] === ts) return;
    const other = layout[tz].slots[ts];
    layout[tz].slots[ts] = st.id;
    if (from) layout[from[0]].slots[from[1]] = other || null; // plan içi: yer değiştir
    saveLayout(); renderPlan();
    const nt = document.querySelector(`.slot[data-z="${tz}"][data-s="${ts}"] .tile`); if (nt) nt.classList.add('pop');
    if (from) { const ot = document.querySelector(`.slot[data-z="${from[0]}"][data-s="${from[1]}"] .tile`); if (ot) ot.classList.add('pop'); }
  }
  function cancel() { st && clearTimeout(st.timer); st = null; }
  function cleanup() {
    if (!st) return;
    st.ghost && st.ghost.remove(); st.over && st.over.classList.remove('over');
    st.t.classList.remove('drag'); document.body.style.userSelect = ''; document.body.style.cursor = ''; $('#plan').classList.remove('dragging'); st = null;
  }
})();

// ---------- plana ekle / çıkar (dokunmatikte sürüklemeye alternatif) ----------
function bestZones(c) {
  const b = (c.brand || '').toLowerCase();
  const pref = b === 'morgan' ? 0 : b === 'aston martin' ? 2 : 1;
  return [pref, 1, 0, 2].filter((v, i, a) => a.indexOf(v) === i);
}
function togglePlan(id) {
  const from = findSlot(id);
  if (from) { layout[from[0]].slots[from[1]] = null; }
  else {
    let ok = false;
    for (const z of bestZones(byId[id])) { const i = layout[z].slots.findIndex((v, k) => !v && slotShown(layout[z], k)); if (i >= 0) { layout[z].slots[i] = id; ok = true; break; } }
    if (!ok) { alert('Plandaki tüm yerler dolu. Önce bir aracı plandan çıkar.'); return; }
  }
  saveLayout(); renderPlan(); renderList(); showCard(ovBack());
}

// ---------- flashcard ----------
const ov = $('#overlay'), ovStage = $('#ovStage');
let ovList = [], ovIdx = 0;
const ovBack = () => !!$('#flip')?.classList.contains('back');
function openCard(id, list) {
  ovList = list && list.length ? list : planOrder(); ovIdx = Math.max(0, ovList.indexOf(id));
  if (!ovList.includes(id)) { ovList = [id]; ovIdx = 0; }
  ov.hidden = false; document.body.style.overflow = 'hidden'; showCard(false);
}
function closeCard() { ov.hidden = true; document.body.style.overflow = ''; }
// Sketchfab 3D eşleşmeleri (sf.json: gece araçtan araca aranır, sf-elle.json elle düzeltme)
let SF = {};
Promise.all(['sf.json', 'sf-elle.json'].map(u => fetch(u).then(r => r.ok ? r.json() : {}).catch(() => ({})))).then(([a, b]) => { SF = { ...a, ...b }; });
const sfOf = c => { const m = SF[c.panelId]; return m && m.u ? m : null; };
const originOf = c => c.origin === 'Yeniköy Motors' ? 'Yeniköy Motors İthalat' : (c.origin || '');
function cardHTML(c) {
  const row = (k, v, w) => v ? `<div class="${w ? 'w' : ''}"><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
  const front = photoOf(c);
  const pr = c.priceNum ? `${fmt(c.priceNum)}<small>${c.cur === 'EUR' ? '€' : c.cur || 'TL'}</small>` : `<span class="nop">Fiyat girilmemiş</span>`;
  return `<div class="flip" id="flip">
    <div class="face fr"><div class="badges"><span class="status ${kStatus(c) ? 'k' : ''}">${c.status}</span>${c.origin ? `<span class="orig ${/bayi/i.test(c.origin) ? 'bayi' : /distrib|distrü|distribütör/i.test(c.origin) ? 'dist' : /özel/i.test(c.origin) ? 'ozel' : /yeniköy/i.test(c.origin) ? 'ith' : ''}">${esc(originOf(c))}</span>` : ''}</div>
      <div class="pic ${c.photo ? 'ph' : ''}">${imgTag(front)}</div>
      ${sfOf(c) ? '<button class="b3d" type="button">3D model · döndür</button>' : ''}
      <div class="ttl"><small>${esc(c.brand)} · ${c.year}</small><h2>${esc(c.model)}</h2><p>${esc(c.color || '')}</p></div>
      <div class="tap">Çevirmek için dokun</div></div>
    <div class="face bk">
      <h2>${esc(title(c))}</h2><div class="sub">${c.year}${c.extra ? ' · ' + esc(c.extra) : ''}</div>
      <div class="price">${pr}</div>
      <dl>
        ${row('Motor', c.engine, true)}${row('Güç', c.hp ? c.hp + ' HP' : '')}${row('Tork', c.torque ? c.torque + ' Nm' : '')}
        ${row('0-100', c.accel)}${row('Azami hız', c.top ? c.top + ' km/s' : '')}
        ${row('Çekiş', c.drive)}${row('Yakıt', c.fuel)}
        ${row('Şanzıman', c.gearbox, true)}${c.range ? row('Menzil', c.range + ' km') : ''}
        ${row('Kilometre', c.km)}${row('Durum', c.status)}
        ${row('Renk', c.color + (c.interior ? ' / ' + c.interior : ''), true)}${row('Konum', c.loc)}${row('Köken', originOf(c))}
      </dl>
      ${c.note ? `<div class="note">⚠ ${esc(c.note)}</div>` : ''}
    </div></div>`;
}
function showCard(back) {
  const c = byId[ovList[ovIdx]]; if (!c) return;
  ovStage.innerHTML = cardHTML(c);
  $('#ovPos').textContent = `${ovIdx + 1} / ${ovList.length}`;
  const inPlan = !!findSlot(c.id);
  const b = $('#ovPlan'); b.textContent = inPlan ? 'Plandan çıkar' : 'Plana ekle'; b.classList.toggle('out', inPlan);
  const f = $('#flip'); if (back) f.classList.add('back');
  setSah(c);
  setFiles(c);
  const photos = photosOf(c), pic = $('.face.fr .pic', f);
  stepPhoto = null;
  if (photos.length > 1) {
    let pi = 0;
    pic.classList.add('ph', 'many');
    pic.innerHTML = imgTag(photos[0]) + `<button type="button" class="gnav prev" data-p="-1" aria-label="Önceki fotoğraf">‹</button><button type="button" class="gnav next" data-p="1" aria-label="Sonraki fotoğraf">›</button><span class="gcount">1 / ${photos.length}</span>`;
    stepPhoto = d => {
      if (pic.classList.contains('is3d')) return;
      pi = (pi + d + photos.length) % photos.length;
      const old = pic.querySelector('img, span:not(.gcount)'), img = document.createElement('img');
      img.alt = ''; img.draggable = false; img.src = photos[pi]; old ? old.replaceWith(img) : pic.prepend(img);
      pic.querySelector('.gcount').textContent = `${pi + 1} / ${photos.length}`;
      new Image().src = photos[(pi + 1) % photos.length]; // sıradaki önceden insin
    };
    pic.addEventListener('click', e => { const b = e.target.closest('.gnav'); if (!b) return; e.stopPropagation(); stepPhoto(+b.dataset.p); });
  }
  f.addEventListener('click', e => { if (e.target.closest('.b3d, .sfcred, iframe')) return; f.classList.toggle('back'); });
  const b3 = $('.b3d', f);
  if (b3) b3.addEventListener('click', e => {
    e.stopPropagation(); const pic = $('.face.fr .pic', f), m = sfOf(c), on = !pic.classList.contains('is3d');
    pic.classList.toggle('is3d', on);
    if (on) { pic.dataset.old = pic.innerHTML; pic.innerHTML = `<iframe title="3D" src="https://sketchfab.com/models/${m.u}/embed?autostart=1&ui_theme=dark&ui_infos=0&ui_watermark=0&ui_hint=0&dnt=1" allow="autoplay; fullscreen; xr-spatial-tracking" allowfullscreen></iframe>`; b3.textContent = 'Fotoğrafa dön';
      let cr = $('.sfcred', f); if (!cr) { cr = document.createElement('div'); cr.className = 'sfcred'; $('.ttl', f).after(cr); } cr.innerHTML = '3D: ' + esc(m.n) + ' — ' + esc(m.a) + ' / <a href="https://sketchfab.com/3d-models/x-' + m.u + '" target="_blank" rel="noopener">Sketchfab</a> · en yakın model, birebir olmayabilir'; }
    else { pic.innerHTML = pic.dataset.old || ''; b3.textContent = '3D model · döndür'; const cr = $('.sfcred', f); if (cr) cr.remove(); }
  });
}
let stepPhoto = null; // açık karttaki fotoğraf geçişi

// ---------- paneldeki yüklü dosyalar ----------
const PANEL = 'https://panel.yenikoymotors.com';
const FOLDER = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 6.5A1.5 1.5 0 0 1 4.500 5h4.200l2 2.200h8.800A1.500 1.500 0 0 1 21 8.700V10"/><path class="lid" d="M3 18.500V10h18l-1.200 8.500A1.500 1.500 0 0 1 18.300 20H4.500A1.500 1.500 0 0 1 3 18.500Z"/></svg>';
let fileMap = null, fileLoad = null;
const loadFiles = () => fileLoad || (fileLoad = Promise.resolve(window.ykFiles ? window.ykFiles(window.FILES) : null)
  .catch(() => null).then(m => { fileMap = m; if (!m) fileLoad = null; return m; }));
if (window.FILES) setTimeout(loadFiles, 100); // liste kart açılmadan hazır olsun
// kartta biraz kalınırsa o aracın evrak resimleri önden iner (panel yavaş, tuşa basınca hazır olsun)
const warmed = new Map();
let warmT = 0;
function warmFiles(c) {
  clearTimeout(warmT);
  if (navigator.connection && navigator.connection.saveData) return;
  warmT = setTimeout(() => {
    if (ov.hidden || byId[ovList[ovIdx]] !== c) return;
    for (const [, , p] of (fileMap && fileMap[c.panelId]) || []) {
      if (!isPic(p) || warmed.has(p)) continue;
      const img = new Image(); img.referrerPolicy = 'no-referrer'; img.src = fileURL(p); warmed.set(p, img);
      img.onerror = () => warmed.delete(p);
    }
  }, 800);
}
function setFiles(c) {
  const b = $('#ovFiles');
  const paint = () => {
    if (!fileMap) { // liste yoldayken tuş yerinde durur
      b.hidden = !(window.FILES && fileLoad); b.disabled = true;
      b.setAttribute('aria-label', 'Dosyalar yükleniyor');
      b.innerHTML = FOLDER + '<span class="lbl">Dosyalar</span><b class="wait">…</b>';
      return;
    }
    warmFiles(c);
    const n = (fileMap[c.panelId] || []).length;
    b.hidden = false; b.disabled = !n; b.dataset.id = c.id;
    b.setAttribute('aria-label', n ? 'Yüklü dosyalar (' + n + ')' : 'Yüklü dosya yok');
    b.innerHTML = FOLDER + '<span class="lbl">Dosyalar</span><b>' + n + '</b>';
  };
  const pending = fileMap ? null : loadFiles();
  paint();
  if (pending) pending.then(() => { if (byId[ovList[ovIdx]] === c) paint(); });
}
const fileURL = p => PANEL + encodeURI(p);
const isPic = p => /\.(jpe?g|png|webp|gif)$/i.test(p);
function openFiles(c) {
  const files = (fileMap && fileMap[c.panelId]) || []; if (!files.length) return;
  const box = document.createElement('div'); box.className = 'files';
  box.innerHTML = `<div class="fsheet" role="dialog" aria-modal="true" aria-label="Yüklü dosyalar">
    <header><div><h2>Yüklü dosyalar</h2><p>${esc(c.brand + ' ' + c.model)} · ${files.length} dosya</p></div><button type="button" class="fx" aria-label="Kapat">×</button></header>
    <div class="fgrid">${files.map(([cat, title, p], i) => `<button type="button" class="fcard" style="--i:${i}" data-i="${i}">
      <span class="fthumb">${isPic(p) ? `<img src="${esc(fileURL(p))}" alt="" referrerpolicy="no-referrer" onload="this.parentNode.classList.add('ok')" onerror="this.parentNode.classList.add('bad')">` : `<em>${esc((p.split('.').pop() || '').toUpperCase())}</em>`}</span>
      <b>${esc(cat || 'Dosya')}</b><small>${esc(title && title !== cat ? title : '')}</small></button>`).join('')}</div></div>`;
  document.body.appendChild(box);
  let view = null, at = 0;
  const show = i => {
    at = (i + files.length) % files.length;
    const [cat, , p] = files[at];
    if (!view) { view = document.createElement('div'); view.className = 'fview'; box.appendChild(view); }
    view.innerHTML = `<header><b>${esc(cat || 'Dosya')}</b><span>${at + 1} / ${files.length}</span><a href="${esc(fileURL(p))}" target="_blank" rel="noopener noreferrer">Yeni sekmede aç ↗</a><button type="button" class="fback" aria-label="Geri">×</button></header>
      <div class="fpic">${isPic(p) ? `<img src="${esc(fileURL(p))}" alt="${esc(cat)}" referrerpolicy="no-referrer" onload="this.parentNode.classList.add('ok')" onerror="this.parentNode.classList.add('bad')">` : '<p>Bu dosyayı "Yeni sekmede aç" ile görüntüle.</p>'}</div>
      ${files.length > 1 ? '<button type="button" class="fnav prev" aria-label="Önceki">‹</button><button type="button" class="fnav next" aria-label="Sonraki">›</button>' : ''}`;
  };
  const back = () => { if (view) { view.remove(); view = null; return; } close(); };
  const close = () => { document.removeEventListener('keydown', key, true); box.classList.add('bye'); setTimeout(() => box.remove(), 240); };
  const key = e => {
    e.stopPropagation(); // alttaki araç kartı tepki vermesin
    if (e.key === 'Escape') back();
    else if (view && e.key === 'ArrowLeft') show(at - 1);
    else if (view && e.key === 'ArrowRight') show(at + 1);
  };
  document.addEventListener('keydown', key, true);
  box.addEventListener('click', e => {
    const card = e.target.closest('.fcard'), pic = e.target.closest('.fpic img');
    if (card) show(+card.dataset.i);
    else if (e.target.closest('.fnav')) show(at + (e.target.closest('.next') ? 1 : -1));
    else if (pic) pic.classList.toggle('zoom');
    else if (e.target.closest('.fback')) back();
    else if (e.target === box || e.target.closest('.fx')) close();
  });
}
$('#ovFiles').onclick = () => openFiles(byId[ovList[ovIdx]]);
// müşteriye gönder: yalnız herkese açık bilgiler. Kime gideceğini kullanıcı seçer.
// WhatsApp: telefonda uygulama (wa.me), bilgisayarda doğrudan WhatsApp Web
function waURL(tel, text) {
  if (matchMedia('(pointer: coarse)').matches) return 'https://wa.me/' + (tel || '') + (text ? '?text=' + encodeURIComponent(text) : '');
  return 'https://web.whatsapp.com/send?' + (tel ? 'phone=' + tel + '&' : '') + 'text=' + encodeURIComponent(text || '');
}
$('#ovSend').onclick = () => {
  const c = byId[ovList[ovIdx]]; if (!c) return;
  const link = c.sah || c.web || photosOf(c).find(u => /^https/.test(u)) || '';
  const text = ['Yeniköy Motors', [c.year, c.brand, c.model].filter(Boolean).join(' '),
    [c.km, okTxt(c.color) ? c.color.trim() : ''].filter(Boolean).join(' · '),
    hasPrice(c) ? 'Fiyat: ' + money(c) : '', link].filter(Boolean).join('\n');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ text }).catch(() => {});
  else window.open(waURL('', text), '_blank', 'noopener');
};
const step = d => { ovIdx = (ovIdx + d + ovList.length) % ovList.length; showCard(false); };
$('#ovPrev').onclick = () => step(-1); $('#ovNext').onclick = () => step(1); $('#ovClose').onclick = closeCard;
$('#ovPlan').onclick = () => togglePlan(ovList[ovIdx]);
document.addEventListener('keydown', e => {
  if (ov.hidden) return;
  if (e.key === 'Escape') closeCard();
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'ArrowRight') step(1);
  else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); $('#flip').classList.toggle('back'); }
});
// parmakla sonraki / önceki araç: sadece tek parmak, yatay ve yakınlaştırılmamışken
let sx = null, sy = 0, onPic = false;
const zoomed = () => !!window.visualViewport && visualViewport.scale > 1.02;
ovStage.addEventListener('touchstart', e => {
  if (e.touches.length > 1 || zoomed()) { sx = null; return; } // iki parmak = yakınlaştırma
  sx = e.touches[0].clientX; sy = e.touches[0].clientY; onPic = !!(e.target.closest && e.target.closest('.pic.many'));
}, { passive: true });
ovStage.addEventListener('touchcancel', () => { sx = null; });
ovStage.addEventListener('touchend', e => {
  if (sx == null) return;
  const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
  if (!e.touches.length && !zoomed() && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (onPic && stepPhoto ? stepPhoto : step)(dx < 0 ? 1 : -1); // fotoğrafın üstünde kaydırınca fotoğraf değişir
});

// ---------- plaka ile arama ----------
// plakalar yalnız onaylı hesapta açılır; "34 abc 123", "34abc123" ya da "abc123" yazılabilir
function plateKey(s) { return String(s || '').toLocaleUpperCase('tr').split('İ').join('I').replace(/[^A-Z0-9]/g, ''); }
function plateHit(c, raw) { const k = plateKey(raw); return k.length >= 3 && /[0-9]/.test(k) && /[A-Z]/.test(k) && !!c.plate && c.plate.includes(k); }
function plateShow(p) { return String(p).replace(/^([0-9]{2})([A-Z]+)([0-9]+)$/, '$1 $2 $3'); }
if (window.VINS && window.ykFiles) window.ykFiles(window.VINS)
  .then(m => { if (m) CARS.forEach(c => { if (m[c.panelId]) c.sasi = m[c.panelId]; }); }).catch(() => {});
if (window.PLATES && window.ykFiles) window.ykFiles(window.PLATES)
  .then(m => { if (m) { CARS.forEach(c => { if (m[c.panelId]) c.plate = m[c.panelId]; }); try { renderPrice(false); } catch (e) { /* sekme henüz hazır değil */ } } }).catch(() => {});

// ---------- liste ----------
let filt = 'all';
function renderList() {
  const q = $('#q').value.trim().toLocaleLowerCase('tr'), p = placed();
  let a = [...CARS];
  if (filt === 'show') a = a.filter(isShow); else if (filt === 'izm') a = a.filter(isIzm); else if (filt !== 'all') a = a.filter(c => c.status === filt);
  if (q) a = a.filter(c => plateHit(c, q) || [c.brand, c.model, c.color, c.interior, c.engine, c.gearbox, c.year, c.origin, c.loc, c.no].join(' ').toLocaleLowerCase('tr').includes(q));
  const s = $('#sort').value;
  if (s === 'plan') { const o = planOrder(); a.sort((x, y) => (o.indexOf(x.id) < 0 ? 999 : o.indexOf(x.id)) - (o.indexOf(y.id) < 0 ? 999 : o.indexOf(y.id))); }
  if (s === 'brand') a.sort((x, y) => title(x).localeCompare(title(y), 'tr'));
  if (s === 'year') a.sort((x, y) => y.year - x.year);
  if (s === 'hp') a.sort((x, y) => (y.hp || 0) - (x.hp || 0));
  if (s === 'price') a.sort((x, y) => y.priceNum - x.priceNum);
  $('#listCount').textContent = `${a.length} araç`;
  const g = $('#grid');
  g.innerHTML = a.length ? a.map(c => `<button class="card" data-id="${c.id}"><div class="pic ${c.photo ? 'ph' : ''}"><span class="dot ${kStatus(c) ? 'k' : ''}"></span>${p.has(c.id) ? '<span class="inplan">Planda</span>' : ''}${imgTag(photoOf(c))}</div><div class="meta"><small>${esc(c.brand)} · ${c.year}</small><b>${esc(c.model)}</b><span>${money(c)}</span>${c.hp ? ` <small>· ${c.hp} HP</small>` : ''}<small class="loc">${esc(c.loc)}</small></div></button>`).join('') : '<div class="empty">Sonuç yok.</div>';
  g.onclick = e => { const b = e.target.closest('.card'); if (b) openCard(b.dataset.id, a.map(c => c.id)); };
}
$('#q').oninput = renderList; $('#sort').onchange = renderList;
$('#chips').onclick = e => { const b = e.target.closest('button'); if (!b) return; filt = b.dataset.f; [...$('#chips').children].forEach(x => x.classList.toggle('on', x === b)); renderList(); };


// ---------- Bul: ekrandaki süzgeçli listeyi Excel dosyası olarak indir (tarayıcıda üretilir, hiçbir yere gönderilmez) ----------
function zipBlob(files) {
  const enc = new TextEncoder();
  const T = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
  const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const u32 = (v, n) => v.setUint32(n.o, n.v, true);
  const parts = [], cen = []; let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const nm = enc.encode(name), raw = enc.encode(text), cr = crc(raw);
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint32(14, cr, true); lh.setUint32(18, raw.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(lh.buffer), nm, raw);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint32(16, cr, true); ch.setUint32(20, raw.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    cen.push(new Uint8Array(ch.buffer), nm); off += 30 + nm.length + raw.length;
  }
  const cdLen = cen.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22)), n = Object.keys(files).length;
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, n, true); end.setUint16(10, n, true); end.setUint32(12, cdLen, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function makeXlsx(rows, sheet) {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const col = i => String.fromCharCode(65 + i), enc = new TextEncoder();
  const widths = rows[0].map((_, i) => Math.min(40, Math.max(8, ...rows.map(r => String(r[i] ?? '').length + 2))));
  const sheetXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' + widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' +
    rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => { const ref = col(ci) + (ri + 1); if (typeof v === 'number' && ri) return '<c r="' + ref + '" s="' + (rows[0][ci] === 'Fiyat (TL)' ? 2 : 0) + '"><v>' + v + '</v></c>'; return '<c r="' + ref + '" t="inlineStr"' + (ri ? '' : ' s="1"') + '><is><t>' + esc(v ?? '') + '</t></is></c>'; }).join('') + '</row>').join('') + '</sheetData></worksheet>';
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files = {
    '[Content_Types].xml': X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': X + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + esc(sheet) + '" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': X + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>',
    'xl/worksheets/sheet1.xml': sheetXml };
  return zipBlob(files);
}
let pLast = [];
$('#pxl').onclick = () => {
  if (!pLast.length) return;
  const rows = [['Stok No', 'Plaka', 'Şasi', 'Yıl', 'Marka', 'Model', 'Renk', 'Km', 'Fiyat (TL)', 'Durum', '2. El / Sıfır', 'Konum']].concat(pLast.map(c => [c.no || '', c.plate ? plateShow(c.plate) : '', c.sasi || '', +c.year || '', c.brand || '', [c.model, c.extra].filter(Boolean).join(' ').trim(), okTxt(c.color) ? c.color.trim() : '', c.km || '', hasPrice(c) ? c.priceNum : 'Fiyat yok', c.status === 'KONSİNYE' ? 'Konsinye' : 'Stok', c.cond || '', c.loc || '']));
  const a = document.createElement('a'); a.href = URL.createObjectURL(makeXlsx(rows, 'Araçlar')); a.download = 'araclar-' + new Date().toISOString().slice(0, 10) + '.xlsx';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};

// ---------- araç bulucu: "sedan 5m", "dizel suv 10m kons" gibi yaz ya da düğmelerle seç ----------
const trl = s => String(s ?? '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a');
// kasa tipi marka+modelden (panelde bu alan yok); sıra önemli
const BODY_RULES = [
  ['Diğer', /city coco|trakt|vale moto|azzurro|can-am|ce04/],
  ['Ticari', /transit|vito|doblo|boxer|master/],
  ['Pickup', /ranger|sierra|x 250 d/],
  ['Cabrio', /volante|cabrio|roadster|spider|spyder|\bsl \d|\bsl sl|slk|\bz4|mx-5|500 c |supersport|plus four/],
  ['Station', /avant(?!garde)|cross turismo|sport turismo|sporttourer|v90|belvedere/],
  ['SUV', /dbx|purosangue|urus|bentayga|cullinan|range rover|defender|discovery|\bq\d|rsq8|e-tron|\bx[135]\b|\bxc ?\d|escalade|aircross|terramar|kuga|puma|mach-e|hummer|cr-v|e-hs9|compass|\bev3|\brx 3|eletre|grecale|levante|eqa|eqc|\bg ?\d{3}|g serisi|\bgl[abce]|qashqai|cayenne|macan|kodiaq|jimny|corolla cross|t-roc|countryman/],
  ['Sedan', /gran coup|grand coup|sedan|rapide|\ba[4568]\b|3 serisi|5 serisi|7 serisi|\bi[457]\b|m760|\bcts|\bds9|\bc ?200|c serisi|\bcl[as]\b|\be ?\d{3}|e serisi|\beq[es]\b|\bs ?\d{3}|s serisi|maybach|300 se|amg gt 43|phantom|panamera|taycan|superb|passat|insignia|\bmg 7|\b408\b|corolla|taliant|\bs90|egea/],
  ['Hatchback', /giulietta|\ba3\b|1 serisi|\ba 200|a serisi|i20n|civic|golf|polo|mini |clio|megane|zoe|\br 5\b|\b308\b|forfour|\bds4|beetle/],
  ['Coupe', /\bdb|vanquish|vantage|gt3|911|carrera|cayman|spectre|cilindri|488|f12|roma|huracan|corvette|challenger|mustang|granturismo|\bsls|\bm4\b|6 serisi|m235|\bbrz/]
];
const bodyCache = new Map();
const bodyOf = c => {
  if (bodyCache.has(c.id)) return bodyCache.get(c.id);
  const t = trl(title(c)), r = (BODY_RULES.find(([, re]) => re.test(t)) || [])[0] || (c.spec && c.spec.kasa) || 'Diğer';
  bodyCache.set(c.id, r); return r;
};
const fuelOf = c => { const f = trl(c.fuel); return /hybrid|hibrit|\//.test(f) ? 'Hibrit' : /elektrik/.test(f) ? 'Elektrik' : /dizel/.test(f) ? 'Dizel' : /benzin/.test(f) ? 'Benzin' : ''; };
const importOf = c => /Yeniköy|Özel/i.test(c.origin || '') ? 'ithal' : /Distrib/i.test(c.origin || '') ? 'dist' : /Bayi/i.test(c.origin || '') ? 'bayi' : '';

const BODIES = ['Sedan', 'SUV', 'Coupe', 'Cabrio', 'Hatchback', 'Station', 'Pickup', 'Ticari'];
const BUDGETS = [3, 5, 10, 20, 40, 75];
let pSrc = store.get('psrc', 'all'), pDir = 1;
const pf = { brand: '', body: '', st: '', or: '', max: 0, kind: '' };
const platesOn = () => CARS.some(c => c.plate); // plakalar yalnız onaylı hesapta yüklenir
const noPlate = c => String(c.cond).startsWith('0 KM') || +c.year >= 2026 || (platesOn() && (!c.plate || c.plate === 'PLAKASIZ' || c.plate === 'SIFIR')); // 2026 modeller plakasız; panelde Plaka hiç yoksa, PLAKASIZ ya da SIFIR yazıyorsa da plakasız
const kmNum = c => +String(c.km || '').replace(/[^0-9]/g, '') || 0;
const isUsed = c => String(c.cond).startsWith('2. EL');
const brandKey = c => trl(c.brand).trim(); // düğmelerle seçilenler

function parseQuery(raw) {
  let s = ' ' + trl(raw) + ' ';
  const q = { words: [] };
  const take = (re, fn) => { const m = s.match(re); if (m) { fn(m); s = s.replace(m[0], ' '); } };
  const num = v => parseFloat(v.replace(',', '.'));
  take(/(\d+(?:[.,]\d+)?)\s*(?:m|mn|milyon)?\s*-\s*(\d+(?:[.,]\d+)?)\s*(?:milyon|mn|m)(?![a-z0-9])/, m => { q.min = num(m[1]); q.max = num(m[2]); });
  take(/(\d+(?:[.,]\d+)?)(?:\s*(?:milyon|mn)|m)(?![a-z0-9])\s*(ustu|uzeri)?/, m => { if (m[2]) q.min = num(m[1]); else q.max = num(m[1]); });
  const word = (re, key, val) => take(new RegExp('\\s(?:' + re + ')(?=\\s)'), () => { q[key] = val; });
  word('sedan', 'body', 'Sedan'); word('suv|jip|cip', 'body', 'SUV'); word('coupe|kupe', 'body', 'Coupe');
  word('cabrio|kabrio|cabriolet|roadster|ustu acik', 'body', 'Cabrio'); word('hatchback|hb', 'body', 'Hatchback');
  word('station|sw|wagon', 'body', 'Station'); word('pickup|pick-up', 'body', 'Pickup'); word('ticari|van|minivan', 'body', 'Ticari');
  word('kons|konsinye', 'st', 'KONSİNYE'); word('stok', 'st', 'STOK');
  word('bayi', 'or', 'bayi'); word('ithal|ithalat', 'or', 'ithal'); word('distributor|distr|dist', 'or', 'dist');
  word('dizel', 'fuel', 'Dizel'); word('benzin|benzinli', 'fuel', 'Benzin'); word('elektrik|elektrikli', 'fuel', 'Elektrik'); word('hibrit|hybrid', 'fuel', 'Hibrit');
  word('sifir|0 km|0km', 'cond', '0 KM'); word('2\\.? ?el|ikinci el', 'cond', '2. EL');
  q.words = s.split(/\s+/).filter(w => w && !['alti', 'tl', 'arasi', 'butce', 'arac', 'araba'].includes(w));
  return q;
}
const hay = c => trl([c.brand, c.model, c.extra, c.color, c.year, c.loc].join(' ')) + (/mercedes/i.test(c.brand) ? ' mercedes benz merso' : '') + (/range rover/i.test(c.model) ? ' range' : '');

const hasPrice = c => c.priceNum >= 100000;
// arşiv: gece çekilen arsiv.json, sekme ilk açıldığında indirilir; yalnız onaylı hesap açabilir
let ARCH = null, archDate = '', archMsg = '', archLoad = null, archShow = 60;
function loadArchive() {
  if (ARCH || archLoad) return;
  archMsg = 'Arşiv yükleniyor…';
  archLoad = (async () => {
    const r = await fetch('arsiv.json', { cache: 'no-cache' });
    if (r.status === 404) throw new Error('Arşiv henüz çekilmedi. Gece güncellemesinden sonra burada olacak.');
    const box = await r.json(), list = window.ykFiles && await window.ykFiles(box);
    if (!list) throw new Error('Arşiv açılamadı. Hesabına giriş yapıp tekrar dene.');
    archDate = box.date || '';
    ARCH = list.map(([no, year, brand, model, color, km, priceNum, eur, kons, entry, img, zero, plate]) => ({
      no, year, brand, model, color, priceNum, entry, extra: '', loc: '', cur: eur ? 'EUR' : 'TL',
      km: km.toLocaleString('tr-TR') + ' KM', status: kons ? 'KONSİNYE' : 'STOK', cond: zero ? '0 KM' : '2. EL',
      photo: img ? 'https://yenikoymotors.com/img/araclar/' + img : '', plate: plate || '',
    }));
  })().catch(e => { archMsg = e.message && !/fetch|JSON/i.test(e.message) ? e.message : 'Arşiv indirilemedi. Bağlantını kontrol et.'; })
    .finally(() => { archLoad = null; if (pSrc === 'arsiv') renderPrice(false); });
}
function renderPrice(retry) {
  const ar = pSrc === 'arsiv';
  if (ar && retry !== false) loadArchive();
  const all = ar ? ARCH || [] : CARS;
  $('#price').classList.toggle('arsiv', ar);
  $('#pq').placeholder = ar ? 'Arşivde ara: model, yıl, plaka' : 'Yaz: sedan 5m · bmw kons · plaka';
  const typed = parseQuery($('#pq').value);
  const f = { brand: pf.brand, body: typed.body || pf.body, st: typed.st || pf.st, or: typed.or || pf.or, max: typed.max || (typed.min ? 0 : pf.max), min: typed.min || 0, fuel: typed.fuel, cond: typed.cond, kind: pf.kind };
  if (ar) Object.assign(f, { body: '', or: '', max: 0, min: 0, fuel: '', kind: '' }); // arşivde bu bilgiler yok
  const plan = new Set(planOrder());
  const src = all.filter(c => pSrc === 'plan' ? plan.has(c.id) : true);
  const match = (c, skip) => plateHit(c, $('#pq').value) || (skip === 'brand' || !f.brand || brandKey(c) === f.brand) && (skip === 'body' || !f.body ? (ar || bodyOf(c) !== 'Diğer' || typed.words.length > 0) : bodyOf(c) === f.body)
    && (skip === 'st' || !f.st || c.status === f.st) && (skip === 'or' || !f.or || importOf(c) === f.or)
    && (!f.fuel || fuelOf(c) === f.fuel) && (!f.cond || String(c.cond).startsWith(f.cond))
    && (skip === 'kind' || !f.kind || (f.kind === '2el' ? isUsed(c) : noPlate(c)))
    && (skip === 'max' || ((!f.max || (hasPrice(c) && c.priceNum <= f.max * 1e6)) && (!f.min || c.priceNum >= f.min * 1e6)))
    && typed.words.every(w => w === 'range' ? /range rover/i.test(c.model) : (c._h || (ar ? c._h = hay(c) : hay(c))).includes(w));
  const hits = src.filter(c => match(c));
  const priced = hits.filter(hasPrice).sort((x, y) => (x.priceNum - y.priceNum) * pDir);
  const list = ar ? hits : [...priced, ...hits.filter(c => !hasPrice(c))];
  pLast = ar ? [] : list; $('#pxl').textContent = 'Excel (' + pLast.length + ')'; $('#pxl').disabled = !pLast.length; // arşiv panelin sırasıyla (yeniden eskiye)

  // düğmeler: yanında o seçimde kaç araç çıkacağı yazar
  const chip = (group, val, label, n) => `<button type="button" data-g="${group}" data-v="${val}" class="${String(f[group]) === String(val) ? 'on' : ''}"${n === 0 && val !== '' && val !== 0 && String(f[group]) !== String(val) ? ' disabled' : ''}>${label}${n != null ? `<i>${n}</i>` : ''}</button>`;
  const count = (skip, test) => src.filter(c => match(c, skip) && test(c)).length;
  // marka listesi: diğer filtrelere uyan markalar, adetleriyle
  const names = new Map([...CARS, ...(ar ? all : [])].map(c => [brandKey(c), String(c.brand).trim()])), nBrand = new Map();
  src.forEach(c => { if (match(c, 'brand')) nBrand.set(brandKey(c), (nBrand.get(brandKey(c)) || 0) + 1); });
  if (f.brand && !nBrand.has(f.brand)) nBrand.set(f.brand, 0);
  // satır: logo yuvası + ad + adet (logo yüklenmezse yuva boş kalır, adlar kaymaz)
  const sample = new Map([...(ar ? all : []), ...CARS].map(c => [brandKey(c), c]));
  const row = (logo, name) => `<span class="pbl" aria-hidden="true">${logo}</span><span class="pbn">${name}</span>`;
  const allIcon = '<svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor"><rect x="1" y="1" width="6" height="6" rx="1.5"/><rect x="9" y="1" width="6" height="6" rx="1.5"/><rect x="1" y="9" width="6" height="6" rx="1.5"/><rect x="9" y="9" width="6" height="6" rx="1.5"/></svg>';
  $('#pbrandlist').innerHTML = chip('brand', '', row(allIcon, 'Tüm markalar'), count('brand', () => true)) + [...nBrand.keys()].filter(Boolean).sort((a, b) => names.get(a).localeCompare(names.get(b), 'tr'))
    .map(k => chip('brand', esc(k), row(logoHTML(sample.get(k)), esc(names.get(k))), nBrand.get(k))).join('') + '<p class="pb-none" hidden>Böyle bir marka yok.</p>';
  // distribütörü olduğumuz markalar: tek dokunuşla seç, tekrar dokununca bırak
  $('#pquick').innerHTML = ['Aston Martin', 'Morgan', 'Hongqi'].map(n => {
    const k = brandKey({ brand: n });
    return chip('brand', k, row(logoHTML({ brand: n }), n), nBrand.get(k) || 0);
  }).join('');
  $('#pbrandlbl').textContent = f.brand ? names.get(f.brand) || f.brand : 'Tüm markalar';
  $('#pbrandbtn').classList.toggle('on', !!f.brand);
  searchBrands();
  $('#pbody').innerHTML = BODIES.map(b => chip('body', b, b, count('body', c => bodyOf(c) === b))).join('');
  $('#pst').innerHTML = chip('st', '', 'Hepsi', count('st', () => true)) + chip('st', 'STOK', 'Stok', count('st', c => c.status === 'STOK')) + chip('st', 'KONSİNYE', 'Konsinye', count('st', c => c.status === 'KONSİNYE'));
  $('#por').innerHTML = chip('or', '', 'Hepsi', count('or', () => true)) + [['bayi', 'Bayi'], ['ithal', 'İthal'], ['dist', 'Distribütör']].map(([v, l]) => chip('or', v, l, count('or', c => importOf(c) === v))).join('');
  $('#pkind').innerHTML = chip('kind', '', 'Hepsi', count('kind', () => true)) + chip('kind', '2el', '2. El', count('kind', isUsed)) + (platesOn() ? chip('kind', 'nop', 'Plakasız', count('kind', noPlate)) : ''); // plakalar yüklenmediyse (onaysız hesap) tuş gösterilmez
  $('#pmax').innerHTML = chip('max', 0, 'Hepsi', count('max', () => true)) + BUDGETS.map(v => chip('max', v, v, null)).join('');

  const lo = priced.length ? Math.min(priced[0].priceNum, priced[priced.length - 1].priceNum) : 0;
  const hi = priced.length ? Math.max(priced[0].priceNum, priced[priced.length - 1].priceNum) : 0;
  const mn = v => (v / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  const any = f.brand || f.body || f.st || f.or || f.kind || f.max || f.min || $('#pq').value;
  $('#psort').dataset.dir = pDir > 0 ? 'up' : 'down';
  $('#psort').innerHTML = (pDir > 0 ? 'Ucuzdan' : 'Pahalıdan') + '<span aria-hidden="true">⇅</span>';
  const card = c => {
    const meta = [c.year, c.km, okTxt(c.color) ? c.color.trim() : ''].filter(Boolean).join(' · ');
    const where = [c.status === 'KONSİNYE' ? 'Konsinye' : 'Stok', pSrc === 'plan' ? '' : (c.loc || '').replace(/^.*?([^-]+\/.*)$/, '$1').trim()].filter(Boolean).join(' · ');
    return `<button class="pr-card" data-id="${c.id}"><span class="pr-ph">${imgTag(photoOf(c))}</span><span class="pr-tx"><strong${hasPrice(c) ? '' : ' class="none"'}>${hasPrice(c) ? money(c) : 'Fiyat yok'}</strong><b>${esc(title(c))}</b><small>${esc(meta)}</small><small>${esc(where)}</small>${plateHit(c, $('#pq').value) ? `<small><b>${esc(plateShow(c.plate))}</b></small>` : ''}</span></button>`;
  };
  const archCard = c => {
    const meta = [c.year, c.km, okTxt(c.color) ? c.color : ''].filter(Boolean).join(' · ');
    const when = [c.status === 'KONSİNYE' ? 'Konsinye' : 'Stok', c.entry ? 'giriş ' + c.entry : ''].filter(Boolean).join(' · ');
    return `<div class="pr-card arch"><span class="pr-ph">${imgTag(c.photo)}</span><span class="pr-tx"><strong${hasPrice(c) ? '' : ' class="none"'}>${hasPrice(c) ? money(c) : 'Fiyat yok'}</strong><b>${esc(title(c))}</b><small>${esc(meta)}</small><small>${esc(when)}</small>${c.plate ? `<small>${esc(plateShow(c.plate))}</small>` : ''}</span></div>`;
  };
  if (ar) {
    const key = JSON.stringify([f, $('#pq').value]);
    if (key !== renderPrice.key) { renderPrice.key = key; archShow = 60; }
    $('#pout').innerHTML = !ARCH ? `<p class="pr-empty">${esc(archMsg)}</p>`
      : `<p class="pr-sum"><span>${hits.length.toLocaleString('tr-TR')} araç · son 2 yıl · arşiv ${esc(archDate)}</span></p>`
        + (hits.length ? '<div class="pr-grid">' + hits.slice(0, archShow).map(archCard).join('') + '</div>' : '<p class="pr-empty">Bu seçime uyan araç yok.</p>')
        + (hits.length > archShow ? '<button type="button" class="pr-more" id="pmore">Daha fazla göster</button>' : '');
    const m = $('#pmore'); if (m) m.onclick = () => { $('.pr-grid').insertAdjacentHTML('beforeend', hits.slice(archShow, archShow + 60).map(archCard).join('')); archShow += 60; if (archShow >= hits.length) m.remove(); };
    $('#preset').disabled = !any;
    [...$('#psrc').children].forEach(x => x.classList.toggle('on', x.dataset.l === pSrc));
    return;
  }
  const SHOW = 60;
  $('#pout').innerHTML = `<p class="pr-sum"><span>${hits.length} araç${priced.length > 1 ? ` · ${mn(lo)} – ${mn(hi)} milyon TL` : ''} · panel ${esc(window.DATA_DATE || '')}</span></p>`
    + (list.length ? '<div class="pr-grid">' + list.slice(0, SHOW).map(card).join('') + '</div>' : `<p class="pr-empty">${pSrc === 'plan' && !plan.size ? 'Planda araç yok.' : 'Bu seçime uyan araç yok.' + (pSrc === 'plan' ? ' "Bütün Araçlar"a bak.' : '')}</p>`)
    + (list.length > SHOW ? `<button type="button" class="pr-more" id="pmore">Kalan ${list.length - SHOW} aracı göster</button>` : '');
  const more = $('#pmore'); if (more) more.onclick = () => { $('.pr-grid').insertAdjacentHTML('beforeend', list.slice(SHOW).map(card).join('')); more.remove(); };
  $('#preset').disabled = !any;
  $('#pout .pr-grid') && ($('#pout .pr-grid').onclick = e => { const b = e.target.closest('[data-id]'); if (b) openCard(b.dataset.id, list.map(c => c.id)); });
  [...$('#psrc').children].forEach(x => x.classList.toggle('on', x.dataset.l === pSrc));
}
$('#psrc').onclick = e => { const b = e.target.closest('button'); if (!b) return; pSrc = b.dataset.l; store.set('psrc', pSrc); renderPrice(); };
$('#psort').onclick = () => { pDir = -pDir; renderPrice(); };
$('#preset').onclick = () => { Object.assign(pf, { brand: '', body: '', st: '', or: '', max: 0, kind: '' }); $('#pq').value = ''; renderPrice(); };
$('#pfilters').onclick = e => {
  const b = e.target.closest('button[data-g]'); if (!b) return;
  const g = b.dataset.g, v = g === 'max' ? +b.dataset.v : b.dataset.v;
  const was = b.classList.contains('on');
  // yazıdaki aynı türden kelime düğmeyi ezmesin: yazılanları düğmelere aktar
  const t = parseQuery($('#pq').value);
  if (t[g] || (g === 'max' && t.min)) {
    for (const k of ['body', 'st', 'or', 'max']) if (t[k]) pf[k] = t[k];
    $('#pq').value = [...t.words, t.fuel || '', t.cond === '0 KM' ? 'sıfır' : t.cond ? '2. el' : ''].filter(Boolean).join(' ');
  }
  pf[g] = was ? (g === 'max' ? 0 : '') : v;
  if (g === 'brand') openBrands(false);
  renderPrice();
};
// marka açılır listesi
function searchBrands() {
  const q = trl($('#pbq').value).trim(); let shown = 0;
  $('#pbrandlist').querySelectorAll('button').forEach(b => { const hit = !q || (b.dataset.v && trl(b.textContent).includes(q)); b.hidden = !hit; if (hit) shown++; });
  const none = $('#pbrandlist .pb-none'); if (none) none.hidden = shown > 0;
}
function openBrands(on) {
  $('#pbrandpop').hidden = !on; $('#pbrandbtn').setAttribute('aria-expanded', String(on));
  if (!on) return;
  $('#pbq').value = ''; searchBrands(); $('#pbrandlist').scrollTop = 0;
  if (matchMedia('(pointer:fine)').matches) $('#pbq').focus(); // telefonda klavye listeyi kapatmasın
}
$('#pbrandbtn').onclick = () => openBrands($('#pbrandpop').hidden);
$('#pbq').oninput = searchBrands;
$('#pbq').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const b = $('#pbrandlist').querySelector('button[data-v]:not([data-v=""]):not([hidden])'); if (b) b.click(); } };
document.addEventListener('click', e => { if (!$('#pbrandpop').hidden && !e.composedPath().includes($('#pbrandbox'))) openBrands(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#pbrandpop').hidden) openBrands(false); });
let pqT; $('#pq').oninput = () => { clearTimeout(pqT); pqT = setTimeout(renderPrice, 150); };
$('#pq').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); renderPrice(); e.target.blur(); } };

// ---------- test: genel özellik soruları (yazmalı / çoktan seçmeli) ----------
let Q = null;
const ORIGINS = ['Bayi Çıkışlı', 'Yeniköy Motors İthalat', 'Distribütör Çıkışlı', 'Özel İthalat'];
const qAll = (s, r = document) => [...r.querySelectorAll(s)];
const fold = s => String(s ?? '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z0-9]/g, '');
const lev = (a, b) => { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, k) => k); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; };
const shuf = arr => arr.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
// Sorular doğrulanmış veriden (specs.js) ve panelin kesin bilgilerinden (geliş yolu, renk, yıl) üretilir.
const okTxt = v => v && !/seç/i.test(v);
const COUNTRY = { astonmartin: 'İngiltere', rollsroyce: 'İngiltere', bentley: 'İngiltere', morgan: 'İngiltere', landrover: 'İngiltere', ferrari: 'İtalya', lamborghini: 'İtalya', maserati: 'İtalya', mercedesbenz: 'Almanya', mercedes: 'Almanya', porsche: 'Almanya', audi: 'Almanya', bmw: 'Almanya', volkswagen: 'Almanya', ford: 'Amerika', volvo: 'İsveç', skoda: 'Çekya', hongqi: 'Çin' };
const trNum = v => String(v).replace('.', ',');
const spec = c => c.spec || {};
const GEARS = ['6 ileri ZF otomatik', '7 ileri PDK', '8 ileri PDK', '7 ileri DSG', '7 ileri S tronic', '7 ileri AMG Speedshift DCT', '7 ileri F1 çift kavrama', '8 ileri F1 çift kavrama', '7 ileri Steptronic çift kavrama', '8 ileri ZF otomatik', '8 ileri Steptronic', '8 ileri Tiptronic', '8 ileri Geartronic', '9 ileri 9G-Tronic', '9 ileri AMG ıslak kavrama (MCT)'];
// bunların hepsi ZF kutusu olabildiği için aynı soruda birlikte şık yapılmaz
const ZF8 = ['8 ileri otomatik', '8 ileri ZF otomatik', '8 ileri Steptronic', '8 ileri Tiptronic'];
const KINDS = {
  origin: { q: 'Bu araç hangi yoldan geldi?', get: c => c.origin ? originOf(c) : null, list: () => ORIGINS },
  hp: { q: 'Motor gücü kaç beygir (HP)?', get: c => spec(c).hp || null, num: true, tol: .05, step: v => v > 400 ? 35 : 20, fmt: v => v + ' HP' },
  torque: { q: 'Torku kaç Nm?', get: c => spec(c).nm || null, num: true, tol: .05, step: v => v > 400 ? 50 : 30, fmt: v => v + ' Nm' },
  accel: { q: '0–100 km/s kaç saniye?', get: c => spec(c).z || null, num: true, abs: .3, step: v => v > 6 ? 1.1 : .5, fmt: v => trNum(v) + ' sn' },
  vmax: { q: 'Son hızı kaç km/s?', get: c => spec(c).v || null, num: true, tol: .03, step: v => v > 260 ? 15 : 20, fmt: v => v + ' km/s' },
  motor: { q: 'Motor yapısı hangisi?', get: c => spec(c).motor || null, list: () => ['V12', 'V8', 'V6', 'Sıralı 6 silindir', '4 silindir', '3 silindir', 'Boxer 6 silindir'] },
  litre: { q: 'Motor hacmi kaç litre?', get: c => spec(c).litre ? trNum(spec(c).litre.toFixed(spec(c).litre === 6.75 ? 2 : 1)) + ' L' : null, list: () => ['1,5 L', '2,0 L', '2,9 L', '3,0 L', '3,9 L', '4,0 L', '4,4 L', '5,2 L', '6,0 L', '6,5 L', '6,75 L'] },
  sanz: { q: 'Şanzımanı hangisi?', get: c => spec(c).sanz || null, list: c => GEARS.filter(x => !(ZF8.includes(spec(c).sanz) && ZF8.includes(x))) },
  drive: { q: 'Çekiş tipi nedir?', get: c => spec(c).cek || null, list: () => ['Arkadan itiş (RWD)', 'Dört çeker (AWD / 4x4)', 'Önden çekiş (FWD)'] },
  fuel: { q: 'Yakıt türü nedir?', get: c => spec(c).yakit || null, list: () => ['Benzin', 'Dizel', 'Elektrik', 'Hibrit'] },
  kasa: { q: 'Kasa tipi nedir?', get: c => spec(c).kasa || null, list: () => ['SUV', 'Sedan', 'Coupe', 'Cabrio / Roadster', 'Hatchback', 'Station wagon'] },
  ulke: { q: 'Bu marka hangi ülkenin?', get: c => COUNTRY[fold(c.brand)] || null, list: () => ['İngiltere', 'Almanya', 'İtalya', 'İsveç', 'Amerika', 'Çekya', 'Çin', 'Fransa'], text: true },
  renk: { q: 'Bu aracın rengi (panelde yazan) hangisi?', get: c => okTxt(c.color) ? c.color.trim().toLocaleUpperCase('tr') : null, list: () => [...new Set(CARS.filter(x => isShow(x) && okTxt(x.color)).map(x => x.color.trim().toLocaleUpperCase('tr')))] },
  yil: { q: 'Model yılı kaç?', get: c => c.year ? String(c.year) : null, list: c => [1, 2, 3, -1, -2, -3].map(d => c.year + d).filter(y => y <= 2027).map(String) }
};
const CMP = {
  cmpHp: { q: 'Hangisi daha güçlü (beygir)?', k: 'hp', unit: ' HP', min: 25 },
  cmpNm: { q: 'Hangisinin torku daha yüksek?', k: 'nm', unit: ' Nm', min: 40 },
  cmpZ: { q: 'Hangisi 0–100\'e daha hızlı çıkar?', k: 'z', unit: ' sn', min: .3, low: true },
  cmpV: { q: 'Hangisinin son hızı daha yüksek?', k: 'v', unit: ' km/s', min: 10 }
};
const WHICH = [
  { id: 'v12', q: 'Hangisinde V12 motor var?', test: s => s.motor === 'V12', known: s => !!s.motor || s.yakit === 'Elektrik' },
  { id: 'v8', q: 'Hangisinde V8 motor var?', test: s => s.motor === 'V8', known: s => !!s.motor || s.yakit === 'Elektrik' },
  { id: 'ev', q: 'Hangisi tam elektrikli?', test: s => s.yakit === 'Elektrik', known: s => !!s.yakit },
  { id: 'dsl', q: 'Hangisi dizel?', test: s => s.yakit === 'Dizel', known: s => !!s.yakit },
  { id: 'awd', q: 'Hangisi dört çeker?', test: s => s.cek && s.cek.startsWith('Dört'), known: s => !!s.cek },
  { id: 'rwd', q: 'Hangisi arkadan itişli?', test: s => s.cek && s.cek.startsWith('Arkadan'), known: s => !!s.cek }
];
const name = c => `${c.brand} ${c.model}`;
const sample = arr => arr[Math.floor(Math.random() * arr.length)];
function single(c, kind) {
  const K = KINDS[kind], ans = K.get(c);
  if (ans == null) return null;
  const typed = (K.num || K.text) && Math.random() < .4;
  let opts = null;
  if (!typed) {
    if (K.num) {
      const set = new Set([ans]), step = K.step(ans), dec = kind === 'accel'; let g = 0;
      while (set.size < 4 && g++ < 80) {
        let v = ans + sample([-3, -2, -1, 1, 2, 3]) * step;
        v = dec ? Math.round(v * 10) / 10 : Math.round(v / 5) * 5;
        if (v > 0 && Math.abs(v - ans) >= step * .8 && [...set].every(x => Math.abs(x - v) >= step * .6)) set.add(v);
      }
      opts = shuf([...set]).map(v => ({ v, t: K.fmt(v) }));
    } else {
      const others = shuf(K.list(c).filter(x => x !== ans)).slice(0, 3);
      if (!others.length) return null;
      opts = shuf([ans, ...others]).map(v => ({ v, t: v }));
    }
  }
  return { id: c.id, kind, type: kind, q: K.q, ans, typed, opts, num: !!K.num, show: K.num ? K.fmt(ans) : ans, label: name(c) };
}
function compare(a, b, kind) {
  const C = CMP[kind], x = spec(a)[C.k], y = spec(b)[C.k];
  if (!x || !y || Math.abs(x - y) < C.min || name(a) === name(b)) return null;
  const win = (C.low ? x < y : x > y) ? a : b, lose = win === a ? b : a;
  return { id: a.id, id2: b.id, kind, type: 'cmp', q: C.q, ans: win.id, typed: false, opts: shuf([a, b]).map(c => ({ v: c.id, t: name(c), s: c.year })), show: `${name(win)} (${trNum(spec(win)[C.k])}${C.unit} · diğeri ${trNum(spec(lose)[C.k])}${C.unit})`, label: `${name(a)} / ${name(b)}` };
}
function whichOne(W, cars) {
  const known = cars.filter(c => c.spec && W.known(c.spec));
  const yes = known.filter(c => W.test(c.spec)), no = known.filter(c => !W.test(c.spec));
  if (!yes.length || no.length < 3) return null;
  const right = sample(yes);
  const others = []; for (const c of shuf(no)) { if (others.length < 3 && name(c) !== name(right) && !others.some(o => name(o) === name(c))) others.push(c); }
  if (others.length < 3) return null;
  return { id: right.id, kind: 'which-' + W.id, type: 'which', q: W.q, ans: right.id, typed: false, opts: shuf([right, ...others]).map(c => ({ v: c.id, t: name(c), s: c.year })), show: name(right), label: W.q };
}
// Fiyat: tam rakam bilinmeli ama sıfırlar yazılmayabilir (53.750.000 → "53750" ya da "53,75" de doğru)
const sigDigits = v => String(v).replace(/[^0-9]/g, '').replace(/^0+/, '').replace(/0+$/, '');
const priceQ = c => ({ id: c.id, kind: 'price', type: 'price', q: 'Satış fiyatı kaç TL?', ans: c.priceNum, typed: true, opts: null, num: false, ph: 'örn. 53750', show: money(c), label: name(c) });
// Tur oluşturma: en az sorulmuş sorular öne alınır, böylece havuz bitmeden aynı soru dönmez
function buildRound(ids, n = 10) {
  const seen = store.get('seen1', {}), uniq = new Set();
  const cars = ids.map(id => byId[id]).filter(c => c && !/city coco|trakt/i.test(name(c)) && !uniq.has(name(c)) && uniq.add(name(c)));
  const pool = [];
  const add = (key, make, group, car) => pool.push({ key, make, group, car, w: (seen[key] || 0) + Math.random() * .9 });
  cars.forEach(c => Object.keys(KINDS).forEach(k => { if (KINDS[k].get(c) != null) add(k + '|' + name(c), () => single(c, k), k, name(c)); }));
  cars.forEach((a, i) => cars.slice(i + 1).forEach(b => { const k = sample(Object.keys(CMP)); if (compare(a, b, k)) add(k + '|' + name(a) + '|' + name(b), () => compare(a, b, k), 'cmp'); }));
  WHICH.forEach(W => { if (whichOne(W, cars)) add('w|' + W.id, () => whichOne(W, cars), 'which'); });
  cars.forEach(c => { if (c.priceNum >= 100000) add('price|' + name(c), () => priceQ(c), 'price', name(c)); });
  pool.sort((a, b) => a.w - b.w);
  pool.unshift(...pool.filter(p => p.group === 'price').slice(0, 3)); // her turda 3 fiyat sorusu
  const out = [], used = new Set(), per = {}, grp = {};
  const perCar = Math.max(1, Math.ceil(n / Math.max(1, cars.length)));
  for (const strict of [true, false]) for (const p of pool) {
    if (out.length >= n) break;
    if (used.has(p.key)) continue;
    const lim = p.group === 'price' ? 3 : p.group === 'cmp' ? 2 : p.group === 'which' ? 2 : ['origin', 'ulke', 'renk', 'yil'].includes(p.group) ? 1 : 2;
    if (strict && ((p.car && (per[p.car] || 0) >= perCar) || (grp[p.group] || 0) >= lim)) continue;
    const q = p.make(); if (!q) continue;
    used.add(p.key); out.push(q); if (p.car) per[p.car] = (per[p.car] || 0) + 1; grp[p.group] = (grp[p.group] || 0) + 1;
    seen[p.key] = (seen[p.key] || 0) + 1;
  }
  store.set('seen1', seen);
  return shuf(out);
}
// ---------- isim + sıralama tablosu ----------
// LB_URL: ortak sıralama için bir JSON deposu adresi (GET ile okur, PUT ile yazar). Boşsa sıralama sadece bu cihazda tutulur.
const LB_URL = '';
const lbLocal = () => store.get('lb1', {});
let me = store.get('me1', null); // { name, b, r, n, g } — isim bir kez girilir, değiştirilemez
const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 18);
async function lbFetch() {
  let all = Object.assign({}, lbLocal());
  if (LB_URL) { try { const r = await fetch(LB_URL, { cache: 'no-store', headers: { Accept: 'application/json' } }); if (r.ok) { const j = await r.json(); Object.assign(all, (j && j.scores) || {}); } } catch { /* çevrimdışı */ } }
  if (me) all[me.name] = me;
  return all;
}
async function lbPush() {
  const l = lbLocal(); l[me.name] = me; store.set('lb1', l);
  if (!LB_URL) return;
  try {
    const r = await fetch(LB_URL, { cache: 'no-store', headers: { Accept: 'application/json' } });
    const j = r.ok ? await r.json() : { scores: {} }; j.scores = j.scores || {};
    const old = j.scores[me.name]; j.scores[me.name] = (old && old.g > me.g) ? old : me;
    await fetch(LB_URL, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(j) });
  } catch { /* yerelde kaldı */ }
}
function recordResult() {
  if (!me || Q.recorded) return; Q.recorded = true;
  me.b = Math.max(me.b || 0, Q.right); me.r = (me.r || 0) + Q.right; me.n = (me.n || 0) + Q.qs.length; me.g = (me.g || 0) + 1;
  store.set('me1', me); lbPush();
}
// soru kaynağı: güncel showroom (plandakiler) ya da panelin geneli (sadece 25 milyon TL ve üzeri)
const PANEL_MIN = 25e6;
let qSrc = store.get('qsrc', 'plan');
const quizIds = () => qSrc === 'panel' ? CARS.filter(c => c.priceNum >= PANEL_MIN).map(c => c.id) : planOrder();
function quizHome() {
  const st = $('#qstage'), bt = $('#qbtns'); bt.innerHTML = '';
  $('#qprog').textContent = ''; $('#qscore').textContent = '';
  if (!me) {
    st.innerHTML = `<div class="qcard namebox"><div class="qq">Teste girmeden önce adını yaz</div><p class="hint">İsim <b>bir kez</b> girilir, sonra değiştirilemez. Sıralamada bu isimle görünürsün.</p><div class="qa"><input id="qname" type="text" maxlength="18" placeholder="Adın" autocomplete="off"><button class="go" id="qsave">Kaydet ve devam et</button></div><div class="qfb bad" id="qnerr"></div></div>`;
    const save = () => {
      const n = cleanName($('#qname').value);
      if (n.length < 2) { $('#qnerr').textContent = 'En az 2 harf yaz.'; return; }
      if (!confirm(`"${n}" adı kaydedilsin mi? Sonradan değiştirilemez.`)) return;
      me = { name: n, b: 0, r: 0, n: 0, g: 0 }; store.set('me1', me); quizHome();
    };
    $('#qsave').onclick = save; $('#qname').addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
    return;
  }
  st.innerHTML = `<div class="qcard namebox"><div class="qcar"><small>Merhaba</small><b>${esc(me.name)}</b></div><div class="qq">${me.g ? `En iyi tur: ${me.b} doğru · ${me.g} tur · %${me.n ? Math.round(me.r / me.n * 100) : 0} başarı` : 'İlk turuna hazır mısın?'}</div></div>`;
  const np = quizIds().length;
  const info = qSrc === 'panel' ? `Panelde 25 milyon TL ve üzeri ${np} araçtan soru gelecek.`
    : np ? `Plandaki ${np} araçtan soru gelecek.` : 'Planda araç yok. Plan sekmesinde araç yerleştir ya da "Panel genel"i seç.';
  $('.qcard', st).insertAdjacentHTML('beforeend', `<div class="qsrc" role="group" aria-label="Sorular nereden gelsin">${[['plan', 'Güncel Showroom'], ['panel', 'Panel genel']].map(([v, l]) => `<button type="button" data-s="${v}" aria-pressed="${qSrc === v}">${l}</button>`).join('')}</div><p class="hint">${info}</p>`);
  $('.qsrc', st).onclick = e => { const b = e.target.closest('button'); if (!b) return; qSrc = b.dataset.s; store.set('qsrc', qSrc); quizHome(); };
  bt.innerHTML = '<button class="go" id="qgo"' + (np ? '' : ' disabled') + '>Teste başla</button><button class="alt" id="qlb">Sıralama</button>';
  $('#qgo').onclick = newQuiz; $('#qlb').onclick = () => showBoard(quizHome);
}
async function showBoard(back) {
  const st = $('#qstage'), bt = $('#qbtns');
  $('#qprog').textContent = 'Sıralama'; $('#qscore').textContent = '';
  st.innerHTML = '<div class="qcard"><div class="qq">Yükleniyor…</div></div>';
  bt.innerHTML = '<button class="go" id="qback">Geri</button>'; $('#qback').onclick = back;
  const all = await lbFetch();
  const rows = Object.entries(all).filter(([, v]) => v && v.g).map(([name, v]) => ({ name, b: v.b || 0, acc: v.n ? v.r / v.n : 0, g: v.g || 0 }))
    .sort((a, b) => b.b - a.b || b.acc - a.acc || b.g - a.g);
  st.innerHTML = `<div class="qcard"><div class="qq">Sıralama</div>${rows.length ? `<table class="lb"><tr><th>#</th><th>İsim</th><th>En iyi</th><th>Başarı</th><th>Tur</th></tr>${rows.map((r, i) => `<tr class="${me && r.name === me.name ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.b}</td><td>%${Math.round(r.acc * 100)}</td><td>${r.g}</td></tr>`).join('')}</table>` : '<p class="hint">Henüz kimse test çözmedi.</p>'}${LB_URL ? '' : '<p class="hint">Sıralama şu an sadece bu cihazda tutuluyor.</p>'}</div>`;
}

function newQuiz() {
  const qs = buildRound(quizIds());
  if (!qs.length) { quizHome(); return; }
  Q = { qs, i: 0, right: 0, wrong: 0 };
  drawQuiz();
}
function checkTyped(q, raw) {
  if (q.kind === 'price') return sigDigits(raw) === sigDigits(q.ans);
  if (q.num) { const K = KINDS[q.kind], n = parseFloat(String(raw).replace(',', '.').replace(/[^0-9.]/g, '')); return !isNaN(n) && Math.abs(n - q.ans) <= (K.abs || q.ans * K.tol) + 1e-9; }
  const t = fold(raw), a = fold(q.ans); if (!t) return false;
  return t === a || lev(t, a) <= Math.max(1, Math.floor(a.length * .25)) || (t.length >= 4 && a.includes(t) && t.length >= a.length * .6);
}
function drawQuiz() {
  const st = $('#qstage'), bt = $('#qbtns');
  $('#qprog').textContent = Q.i < Q.qs.length ? `Soru ${Q.i + 1} / ${Q.qs.length}` : 'Sonuç';
  $('#qscore').textContent = `Doğru ${Q.right} · Yanlış ${Q.wrong}`;
  bt.innerHTML = '';
  if (Q.i >= Q.qs.length) {
    recordResult();
    const tot = Q.qs.length, p = tot ? Math.round(Q.right / tot * 100) : 0, C = 2 * Math.PI * 52;
    const msg = p >= 80 ? 'Harika, araçları çok iyi biliyorsun!' : p >= 50 ? 'Fena değil, bir tur daha?' : 'Biraz daha çalışalım.';
    const rows = Q.qs.map(q => { return '<li class="' + (q.good ? 'ok' : 'no') + '"><span class="mk">' + (q.good ? '✓' : '✗') + '</span><span class="nm">' + esc(q.label) + '</span><span class="an">' + esc(q.show) + '</span></li>'; }).join('');
    st.innerHTML = '<div class="qcard result"><div class="ring"><svg viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="52"/><circle class="fg" cx="60" cy="60" r="52" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '" style="--to:' + (C * (1 - p / 100)).toFixed(1) + '"/></svg><div class="num"><b>' + Q.right + '</b><small>/ ' + tot + '</small></div></div><div class="qq">%' + p + ' doğru</div><p class="hint" id="rrank">' + msg + '</p><ul class="rl">' + rows + '</ul></div>';
    bt.innerHTML = '<button class="go" id="again">Yeniden başla</button><button class="alt" id="qlb">Sıralama</button><button class="alt" id="qhome">Soru seçimi</button>';
    $('#qhome').onclick = quizHome;
    $('#again').onclick = newQuiz; $('#qlb').onclick = () => showBoard(drawQuiz);
    lbFetch().then(all => { const arr = Object.entries(all).filter(([, v]) => v && v.g).map(([n, v]) => ({ n, b: v.b || 0, acc: v.n ? v.r / v.n : 0, g: v.g || 0 })).sort((x, y) => y.b - x.b || y.acc - x.acc || y.g - x.g); const i = me ? arr.findIndex(r => r.n === me.name) : -1; const el = $('#rrank'); if (el && i >= 0) el.textContent = msg + ' Sıralamada ' + (i + 1) + '. sıradasın.'; });
    return;
  }
  const q = Q.qs[Q.i], c = byId[q.id], single = q.type !== 'cmp' && q.type !== 'which';
  const pic = !single ? '' : '<div class="qpic">' + (c.cutout ? '<div class="pic">' + imgTag(cutoutSrc(c)) + '</div>' : qSrc === 'panel' && c.photo ? '<div class="pic ph">' + imgTag(c.photo) + '</div>' : silHTML(c)) + '</div>';
  const who = !single ? '' : '<div class="qcar"><small>' + (q.kind === 'yil' ? '' : c.year + ' · ') + esc(c.brand) + '</small><b>' + esc(c.model) + '</b></div>';
  const answers = q.typed
    ? `<form id="qform" class="qform" autocomplete="off"><input id="qin" type="text" enterkeyhint="done" inputmode="${q.num || q.ph ? 'decimal' : 'text'}" placeholder="${q.ph || (q.num ? 'Sayı yaz…' : 'Yaz…')}" autocomplete="off" autocapitalize="off"><button type="submit" class="go" id="qok">Kontrol et</button></form>`
    : q.opts.map((o, k) => `<button class="opt" data-k="${k}">${esc(o.t)}${o.s ? ` <small>${o.s}</small>` : ''}</button>`).join('');
  st.innerHTML = `<div class="qcard${single ? '' : ' vs'}">${pic}${who}<div class="qq">${esc(q.q)}</div>${q.kind === 'price' ? '<p class="hint">Sıfırları yazmana gerek yok: 53.750.000 için 53750 yeter.</p>' : ''}<div class="qa">${answers}</div><div class="qfb" id="qfb"></div><div class="qver">sürüm ${BUILD}</div></div>`;
  const finish = (good, picked) => {
    q.done = true; q.good = good; if (good) Q.right++; else Q.wrong++;
    $('#qscore').textContent = `Doğru ${Q.right} · Yanlış ${Q.wrong}`;
    $('.qcard', st).classList.add(good ? 'right' : 'wrong');
    $('#qfb').innerHTML = good ? '<span class="tick">✓</span> Doğru!' : `<span class="tick">✗</span> Yanlış — doğrusu: <b>${esc(q.show)}</b>`;
    $('#qfb').className = 'qfb ' + (good ? 'good' : 'bad');
    if (q.typed) { const inp = $('#qin'); inp.disabled = true; inp.blur(); inp.classList.add(good ? 'good' : 'bad'); $('#qok').remove(); inp.insertAdjacentHTML('afterend', good ? '' : `<div class="ansbox"><small>Doğru cevap</small><b>${esc(q.show)}</b></div>`); }
    else qAll('.opt', st).forEach(b => { const o = q.opts[+b.dataset.k]; b.disabled = true; if (o.v === q.ans) b.classList.add('good'); else if (b === picked) b.classList.add('bad'); else b.classList.add('dim'); });
    setTimeout(() => { const fb = $('#qfb'); if (fb) fb.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 80);
    bt.innerHTML = `<button class="go" id="qnext">${Q.i + 1 >= Q.qs.length ? 'Sonucu gör' : 'Sonraki soru'}</button>`;
    const shownAt = Date.now(); $('#qnext').onclick = () => { if (Date.now() - shownAt < 500) return; Q.i++; drawQuiz(); }; // Enter tuşu yeni düğmeye geçip soruyu atlamasın
  };
  if (q.typed) {
    const go = () => {
      if (q.done) return; const v = $('#qin').value.trim();
      if (!v) { const fb = $('#qfb'); fb.textContent = 'Önce cevabı yaz, sonra Enter.'; fb.className = 'qfb bad'; return; }
      try { finish(checkTyped(q, v)); } catch (err) { const fb = $('#qfb'); if (fb) { fb.textContent = 'Hata: ' + (err && err.message); fb.className = 'qfb bad'; } }
    };
    $('#qform').addEventListener('submit', e => { e.preventDefault(); go(); }); // Enter / telefondaki Git tuşu / buton: hepsi önce kontrol eder
    setTimeout(() => $('#qin') && $('#qin').focus(), 50);
  } else qAll('.opt', st).forEach(b => b.onclick = () => { if (q.done) return; finish(q.opts[+b.dataset.k].v === q.ans, b); });
}

// ---------- showroom kayıtları: tarihle adlandırılır, sonradan geri yüklenir (bu cihazda) ----------
let saves = store.get('saves1', []);
const snapshot = () => JSON.parse(JSON.stringify({ layout, rots, deskRot: desks.map(d => d[2]), deskOrd, hx }));
const savedCount = s => s.layout.flatMap(z => z.slots).filter(Boolean).length;
const sayMsg = t => { $('#saveMsg').textContent = t; };
const dayOf = t => new Date(t).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
// eski kayıtlarda isim yerine tarih vardı
saves.forEach(s => { if (!s.date) { s.date = dayOf(s.id); if (/^\d\d\.\d\d\.\d{4}/.test(s.name)) s.name = ''; } });
const saveLabel = s => s.name ? `${s.name} (${s.date})` : s.date;
function renderSaves() {
  $('#savesBtn').textContent = `Kayıtlar (${saves.length})`;
  $('#saveList').innerHTML = saves.length
    ? saves.map(s => `<li data-id="${s.id}"><span><b>${s.name ? `${esc(s.name)} <em>(${s.date})</em>` : s.date}</b><small>${new Date(s.id).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} · ${savedCount(s)} araç</small></span><button type="button" class="load">Geri yükle</button><button type="button" class="del">Sil</button></li>`).join('')
    : '<li class="none">Henüz kayıt yok.</li>';
}
$('#saveBtn').onclick = () => {
  if (!planOrder().length) { sayMsg('Plan boş, kaydedilecek araç yok.'); return; }
  const name = $('#saveName').value.replace(/\s+/g, ' ').trim(), date = dayOf(Date.now());
  // aynı isim farklı günlerde birden çok kez olabilir; aynı gün aynı isim ise üzerine yazılır
  const same = saves.find(s => s.date === date && s.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr'));
  if (same && !confirm(`"${saveLabel(same)}" kaydı zaten var. Üzerine yazılsın mı?`)) return;
  const rec = { id: Date.now(), name, date, ...snapshot() };
  saves = [rec, ...saves.filter(s => s !== same)]; store.set('saves1', saves);
  $('#saveName').value = ''; $('#saveName').blur();
  renderSaves(); sayMsg(`Kaydedildi: ${saveLabel(rec)}`);
};
$('#saveName').onkeydown = e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); $('#saveBtn').click(); } };
$('#savesBtn').onclick = () => { const l = $('#saveList'); l.hidden = !l.hidden; $('#savesBtn').setAttribute('aria-expanded', String(!l.hidden)); sayMsg(''); };
$('#saveList').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const s = saves.find(x => x.id === +b.closest('li').dataset.id); if (!s) return;
  if (b.classList.contains('del')) {
    if (!confirm(`"${saveLabel(s)}" kaydı silinsin mi?`)) return;
    saves = saves.filter(x => x !== s); store.set('saves1', saves); renderSaves(); sayMsg('Kayıt silindi.'); return;
  }
  if (planOrder().length && !confirm(`"${saveLabel(s)}" kaydı yüklensin mi? Şu anki plan bununla değişir.`)) return;
  hx = (s.hx || [0, 0]).slice(); store.set('hx1', hx);
  store.set('layout3', s.layout); layout = loadLayout(); saveLayout();
  rots = { ...s.rots }; store.set('rot1', rots);
  deskRot = s.deskRot.slice(); store.set('deskrot3', deskRot); desks.forEach((d, i) => { d[2] = +deskRot[i] || 0; });
  deskOrd = s.deskOrd.slice(); store.set('deskord', deskOrd);
  renderPlan(); renderList();
  const gone = savedCount(s) - planOrder().length;
  $('#saveList').hidden = true; $('#savesBtn').setAttribute('aria-expanded', 'false');
  sayMsg(`${saveLabel(s)} yüklendi.` + (gone > 0 ? ` ${gone} araç artık panelde yok.` : ''));
};
renderSaves();
// telefonda döndürme düğmeleri sadece istenince görünür
$('#angleBtn').onclick = () => { const on = $('#plan').classList.toggle('angles'); $('#angleBtn').setAttribute('aria-pressed', String(on)); };

// ---------- müşteri takibi: yalnız yönetici hesabında görünür; veri hesabın şifreli deposuyla cihazlar arası eşitlenir ----------
const isOwner = () => !!(window.ykAdmin && window.ykAdmin());
const CRM_TUR = [['alici', 'Alıcı'], ['satici', 'Satıcı'], ['konsinye', 'Konsinye']];
const CRM_DURUM = [['yeni', 'Yeni'], ['takip', 'Takipte'], ['sicak', 'Sıcak'], ['rolanti', 'Rölanti'], ['kapandi', 'Kapandı'], ['kayip', 'Kayıp']];
const CRM_ILGI = [['stok', 'Stok'], ['konsinye', 'Konsinye'], ['her', 'İkisi']];
const CRM_KIND = { Sedan: 'sedan', SUV: 'suv', Coupe: 'coupe', Cabrio: 'cabrio', Hatchback: 'sedan', Station: 'sedan', Pickup: 'suv', Ticari: 'suv' };
const crmLbl = (list, v) => (list.find(x => x[0] === v) || [0, ''])[1];
const crmTurs = x => (x.turs && x.turs.length) ? x.turs : [x.tur || 'alici']; // bir kişi hem alıcı hem satıcı olabilir
const crmWantsBuy = x => crmTurs(x).includes('alici'), crmWantsSell = x => crmTurs(x).some(t => t !== 'alici');
let crm = store.get('crm1', []), crmF = { q: '', tur: '', durum: '', due: false };
const crmSave = () => store.set('crm1', crm);
let gx = store.get('gx1', {}); // rapordan çıkarılanlar: { 'hafta': ['e:<görüşme id>', 'a:<müşteri id>'] }
let gr = store.get('gr1', []), grWeek = null, grPend = store.get('pn1', {}); // görüşme kayıtları (haftalık rapor), 'ara' deyip notu girilmeyenler
const crmDay = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const crmDiff = s => Math.round((new Date(s + 'T00:00:00') - new Date(crmDay(0) + 'T00:00:00')) / 864e5);
const crmOpen = x => x.durum !== 'kapandi' && x.durum !== 'kayip';
function crmWhen(s) {
  if (!s) return '';
  const n = crmDiff(s);
  if (n === 0) return 'Bugün'; if (n === 1) return 'Yarın';
  if (n < 0) return -n + ' gün gecikti';
  return n < 8 ? n + ' gün sonra' : new Date(s + 'T00:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}
const crmWa = t => { let d = String(t || '').replace(/[^0-9]/g, ''); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '90' + d.slice(1); else if (d.length === 10) d = '90' + d; return d; };
const crmCar = o => ({ brand: o.marka || '', model: o.model || '', color: o.renk || '', kind: CRM_KIND[o.kasa] || 'sedan' });
const crmNum = v => { const n = +String(v || '').replace(/[^0-9]/g, ''); return n ? fmt(n) : String(v || ''); };
// son görüşme: elle girilen ile görüşme notlarındaki en yeni tarih; ilk görüşme: elle girilen ile en eski not
const crmLast = x => [x.son, ...gr.filter(g => g.cid === x.id).map(g => g.tarih)].filter(Boolean).sort().pop() || '';
const crmFirst = x => [x.ilk, ...gr.filter(g => g.cid === x.id).map(g => g.tarih)].filter(Boolean).sort()[0] || '';
const crmAktif = x => x.akt === '1'; // aktif görüşülüyor: yalnız elle işaretlenenler
const crmHas = o => !!(o && (o.marka || o.model));
// "resim": müşterinin girdiği marka, model, kasa ve renkten üstten siluet + marka logosu çizilir
function crmArt(o, big) {
  const c = crmCar(o);
  return `<div class="crm-art${big ? ' big' : ''}">${silHTML(c)}${o.marka ? `<span class="crm-logo">${logoHTML(c)}</span>` : ''}</div>`;
}
// kart avatarı: ilgilendiği aracın fotoğrafı (yoksa kesme resim, o da yoksa siluet); birden fazlaysa +N
// satıcının kendi aracı: marka-modelin gerçek fotoğrafı Wikimedia Commons'tan bulunur (yalnız marka+model aranır, kişi bilgisi gitmez), cihazda saklanır
const CARIMG = 'yk-carimg';
let carImgs = {}; try { carImgs = JSON.parse(localStorage.getItem(CARIMG) || '{}'); } catch { carImgs = {}; }
const carImgKey = o => trl([o.marka, o.model].filter(Boolean).join(' ')).replace(/\s+/g, ' ').trim();
const carImgPending = new Set();
async function carImgFind(o) {
  const brand = String(o.marka || '').replace(/\s*-\s*/g, '-').trim(), model = String(o.model || '').trim(); if (!brand && !model) return '';
  const words = (brand + ' ' + model).split(/\s+/).filter(Boolean), tries = [];
  tries.push('"' + words.join(' ') + '"', words.join(' '));
  for (let n = words.length - 1; n >= 2; n--) tries.push(words.slice(0, n).join(' '));
  if (/volkswagen/i.test(brand)) tries.push(words.join(' ').replace(/volkswagen/i, 'VW'));
  const old = Number(o.yil) >= 1995 ? /\b(1[0-9]{3}|type [0-9]|karmann|oldtimer|classic|veteran|vintage|kafer|k[aä]fer|19[0-8][0-9])\b/i : null;
  const bad = /ambulance|ambulanz|rettung|polizei|police|taxi|fire|feuerwehr|bus stop|crash|wreck|race|rally|tuning|interior|engine|dashboard|cockpit|seat|wheel|badge|logo|detail|steering|trunk|rear light|headlight|key|manual|brochure|advert|poster|model car|toy|scale/i;
  const need = trl(brand).split(/[\s-]+/)[0], mtoks = trl(model).split(/[^a-z0-9]+/).filter(t => t.length > 1);
  for (const s of tries) {
    try {
      const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: s, gsrnamespace: '6', gsrlimit: '12', prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: '420', format: 'json', origin: '*' });
      const j = await (await fetch(u)).json(); const pg = j.query ? Object.values(j.query.pages).sort((p, r) => p.index - r.index) : [];
      const ok = pg.map(p => ({ p, i: (p.imageinfo || [])[0], t: trl(p.title) })).filter(z => z.i && /jpe?g|png/i.test(z.i.mime) && !bad.test(z.p.title) && !(old && old.test(z.p.title)) && z.i.width / z.i.height >= 1.2 && z.i.width / z.i.height <= 2.4 && (!need || z.t.includes(need) || /^vw|volkswagen/.test(need) && /vw|volkswagen/.test(z.t)))
        .map(z => ({ ...z, sc: mtoks.filter(m => z.t.includes(m)).length + (/new beetle|w463|w212|c207/.test(z.t) ? 0.5 : 0) })).sort((p, r) => r.sc - p.sc);
      if (ok.length && (!mtoks.length || ok[0].sc > 0)) return ok[0].i.thumburl || ok[0].i.url;
    } catch { return null; } // ağ yok: sonra tekrar dene
  }
  return '';
}
// önce kendi stoğumuzdaki/panel verimizdeki aynı marka+model fotoğrafı (örn. Hongqi); yoksa internet
function stockPhoto(brand, model, skipId) {
  const b = trl(brand).split(/[\s-]+/)[0], mt = trl(model).split(/[^a-z0-9]+/).filter(t => t.length > 0); if (!b || !mt.length) return '';
  let best = null, bs = 0;
  for (const c of CARS) {
    if (c.id === skipId || !c.photo || trl(c.brand || '').split(/[\s-]+/)[0] !== b) continue;
    const t = ' ' + trl(c.model || '').split(/[^a-z0-9]+/).join(' ') + ' ', s = mt.filter(m => t.includes(' ' + m + ' ')).length;
    if (s === mt.length && s > bs) { best = c; bs = s; }
    else if (!best && s >= 1 && s >= mt.length - 1 && mt.length > 1 && s > bs) { best = c; bs = s - 0.5; }
  }
  return best ? best.photo : '';
}
function crmSetImg(el, src) { const t = document.createElement('template'); t.innerHTML = imgTag(src, 'cv'); const f = el.firstElementChild; if (f && !f.classList.contains('crm-more')) f.replaceWith(t.content.firstChild); else el.prepend(t.content.firstChild); }
function crmFillImgs() {
  document.querySelectorAll('#crmList .crm-ph[data-q]').forEach(el => {
    const k = el.dataset.q, hit = carImgs[k]; if (hit && hit.u) return;
    const st = stockPhoto(el.dataset.b, el.dataset.m, el.dataset.sk); if (st) { crmSetImg(el, st); return; }
    if ((hit && Date.now() - hit.t < 864e5) || carImgPending.has(k)) return;
    carImgPending.add(k);
    carImgFind({ marka: el.dataset.b, model: el.dataset.m }).then(u => {
      carImgPending.delete(k); if (u === null) return;
      carImgs[k] = { u, t: Date.now() }; try { localStorage.setItem(CARIMG, JSON.stringify(carImgs)); } catch {}
      if (u) document.querySelectorAll('#crmList .crm-ph[data-q]').forEach(e2 => { if (e2.dataset.q === k && !e2.querySelector('img.cv')) crmSetImg(e2, u); });
    });
  });
}
new MutationObserver(() => crmFillImgs()).observe($('#crmList'), { childList: true });
// samimi müşteriler için mini avatar: ten(3) · saç rengi(3) · saç(3) · cinsiyet(2) · sakal · gözlük
const AV_SKIN = ['#f3d0b0', '#d9a273', '#8f5f3f'], AV_HAIR = ['#1d1916', '#6a4326', '#d2ae55'];
function avSVG(v) {
  const sk = AV_SKIN[+v.s || 0], hc = AV_HAIR[+v.c || 0], f = v.g === 'k', hs = v.h || 'kisa';
  const tx = v.t || 'duz', C = (cx, cy, r = 6) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${hc}"/>`;
  if (hs !== 'yok' && tx === 'kivirci') {
    const topC = (hs === 'uzun' ? [[18, 27], [20, 19], [27, 13], [35, 12], [43, 15], [47, 22], [46, 29], [32, 18]] : [[17, 28], [20, 20], [27, 14], [36, 13], [44, 17], [47, 25], [47, 31], [32, 17]]).map(p => C(p[0], p[1], 7)).join('');
    const sideC = hs === 'uzun' ? '<path d="M13 32h38v30H13z" fill="' + hc + '"/>' + [[13, 34], [12, 45], [13, 56], [19, 63], [51, 34], [52, 45], [51, 56], [45, 63], [26, 65], [38, 65]].map(p => C(p[0], p[1], 7.5)).join('') : '';
    return `<svg class="av" viewBox="0 0 64 72" aria-hidden="true">${sideC}<path d="M6 72c1-13 11-19 26-19s25 6 26 19z" fill="${f ? '#7a4f63' : '#3d5a73'}"/><rect x="27" y="46" width="10" height="10" rx="3" fill="${sk}"/><ellipse cx="32" cy="35" rx="${f ? 13 : 14}" ry="${f ? 15.5 : 15}" fill="${sk}"/>${!f && +v.b ? `<path d="M18 38c0 12 6 18 14 18s14-6 14-18c-3 5-6 7-14 7s-11-2-14-7z" fill="${hc}"/>` : ''}${topC}<circle cx="26" cy="35" r="1.9" fill="#1d1916"/><circle cx="38" cy="35" r="1.9" fill="#1d1916"/>${f ? '<path d="M22.5 35.5l-2-1.2M41.5 35.5l2-1.2" stroke="#1d1916" stroke-width="1.4" stroke-linecap="round"/>' : ''}${+v.y ? '<g fill="none" stroke="#1d1916" stroke-width="1.6"><rect x="19" y="31" width="11" height="8" rx="3"/><rect x="34" y="31" width="11" height="8" rx="3"/><path d="M30 35h4"/></g>' : ''}${!f && +v.b ? '<path d="M26.5 45.5q5.5 4.5 11 0q-5.5-1.8-11 0z" fill="#d9827a"/>' : '<path d="M27 46q5 3.5 10 0" stroke="#5b3a2a" stroke-width="1.8" fill="none" stroke-linecap="round"/>'}</svg>`;
  }
  const wv = hs !== 'yok' && tx === 'dalga';
  const back = hs === 'uzun' && wv ? `<path d="M15 30c-4 8 2 12-1 20s3 10 0 16h36c-3-6 3-8 0-16s3-12-1-20c0-14-8-22-17-22s-17 8-17 22z" fill="${hc}"/>` : hs === 'uzun' ? `<path d="M14 34c0-16 9-24 18-24s18 8 18 24v26H14z" fill="${hc}"/>` : '';
  const wavy = wv ? `<circle cx="17.5" cy="30" r="3.2" fill="${hc}"/><circle cx="46.5" cy="30" r="3.2" fill="${hc}"/><path d="M20 19q4-4 7 0t7 0 7 0" stroke="${sk}" stroke-width="1.1" fill="none" opacity=".35"/>` : '';
  const top = hs === 'kisa' ? `<path d="M16 32c-1-14 7-21 16-21s17 7 16 21c-3-6-7-9-16-9s-13 3-16 9z" fill="${hc}"/>` : hs === 'uzun' ? `<path d="M16 33c-1-14 7-22 16-22s17 8 16 22c-5-4-10-9-16-9s-11 5-16 9z" fill="${hc}"/>` : '';
  const topW = top + wavy;
  const beard = !f && +v.b ? `<path d="M18 38c0 12 6 18 14 18s14-6 14-18c-3 5-6 7-14 7s-11-2-14-7z" fill="${hc}"/><path d="M27 46q5 3 10 0" stroke="${sk}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".0"/>` : '';
  const mouth = !f && +v.b ? '<path d="M26.5 45.5q5.5 4.5 11 0q-5.5-1.8-11 0z" fill="#d9827a"/>' : `<path d="M27 46q5 3.5 10 0" stroke="#5b3a2a" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  const lash = f ? `<path d="M22.5 35.5l-2-1.2M41.5 35.5l2-1.2" stroke="#1d1916" stroke-width="1.4" stroke-linecap="round"/>` : '';
  const gl = +v.y ? '<g fill="none" stroke="#1d1916" stroke-width="1.6"><rect x="19" y="31" width="11" height="8" rx="3"/><rect x="34" y="31" width="11" height="8" rx="3"/><path d="M30 35h4"/></g>' : '';
  return `<svg class="av" viewBox="0 0 64 72" aria-hidden="true">${back}<path d="M6 72c1-13 11-19 26-19s25 6 26 19z" fill="${f ? '#7a4f63' : '#3d5a73'}"/><rect x="27" y="46" width="10" height="10" rx="3" fill="${sk}"/><ellipse cx="32" cy="35" rx="${f ? 13 : 14}" ry="${f ? 15.5 : 15}" fill="${sk}"/>${beard}${topW}<circle cx="26" cy="35" r="1.9" fill="#1d1916"/><circle cx="38" cy="35" r="1.9" fill="#1d1916"/>${lash}${gl}${mouth}</svg>`;
}
// fotoğraftan ten ve saç rengini örnekle (yüz ortada varsayılır); cinsiyet, saç şekli, sakal, gözlük elle seçilir
function avFromPhoto(cv) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  const avg = (x0, y0, x1, y1) => { const d = g.getImageData(Math.round(W * x0), Math.round(H * y0), Math.max(1, Math.round(W * (x1 - x0))), Math.max(1, Math.round(H * (y1 - y0)))).data; let r = 0, gg = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; } return [r / n, gg / n, b / n]; };
  const L = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], skin = avg(0.4, 0.34, 0.6, 0.5), hair = avg(0.36, 0.04, 0.64, 0.16);
  const out = { s: L(skin) > 195 ? '0' : L(skin) > 125 ? '1' : '2' };
  const dist = Math.hypot(skin[0] - hair[0], skin[1] - hair[1], skin[2] - hair[2]);
  if (dist < 38) out.h = 'yok'; else { const l = L(hair); out.c = l < 55 ? '0' : (hair[0] > hair[2] * 1.5 && l > 135) ? '2' : '1'; }
  return out;
}
// yüz modeli (MediaPipe Face Landmarker, yerelde çalışır; fotoğraf cihazdan çıkmaz) yalnız "Fotoğraftan avatar yap" kullanılınca yüklenir
let faceLM = null;
async function faceModel() {
  if (faceLM) return faceLM;
  const m = await import('./vendor/face/vision_bundle.mjs'), fs = await m.FilesetResolver.forVisionTasks('./vendor/face');
  faceLM = await m.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: './vendor/face/face_landmarker.task' }, runningMode: 'IMAGE', numFaces: 1 });
  return faceLM;
}
async function avAnalyze(im) {
  const S = 480, sc = Math.min(S / im.width, S / im.height, 1), W = Math.round(im.width * sc), H = Math.round(im.height * sc);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W, H);
  let lm; try { lm = (await (await faceModel()).detect(cv)).faceLandmarks[0]; } catch { lm = null; }
  if (!lm) return { ...avFromPhoto(cv), _face: 0 };
  const P = i => [lm[i].x * W, lm[i].y * H], fw = Math.hypot(...P(454).map((v, k) => v - P(234)[k])), fh = Math.hypot(...P(152).map((v, k) => v - P(10)[k]));
  const box = (cx, cy, hw, hh) => { // merkez ve yarı-boyut (piksel); tuval içine kırpılır
    const X0 = Math.max(0, Math.round(cx - hw)), Y0 = Math.max(0, Math.round(cy - hh)), X1 = Math.min(W, Math.round(cx + hw)), Y1 = Math.min(H, Math.round(cy + hh)); if (X1 - X0 < 2 || Y1 - Y0 < 2) return null;
    const d = g.getImageData(X0, Y0, X1 - X0, Y1 - Y0).data; let r = 0, gg = 0, b = 0, n = 0, s = 0, s2 = 0;
    for (let k = 0; k < d.length; k += 4) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; n++; const l = 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2]; s += l; s2 += l * l; }
    const mm = s / n; return { c: [r / n, gg / n, b / n], l: mm, sd: Math.sqrt(Math.max(0, s2 / n - mm * mm)), X0, Y0, w: X1 - X0, h: Y1 - Y0 };
  };
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const edge = r => { const d = g.getImageData(r.X0, r.Y0, r.w, r.h).data, L = k => 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2]; let e = 0, n = 0; for (let y = 0; y < r.h - 1; y++) for (let x = 0; x < r.w - 1; x++) { const k = (y * r.w + x) * 4; e += Math.abs(L(k) - L(k + 4)) + Math.abs(L(k) - L(k + r.w * 4)); n++; } return e / n; };
  const cL = P(50), cR = P(280), skA = box(cL[0], cL[1], fw * .06, fw * .06), skB = box(cR[0], cR[1], fw * .06, fw * .06);
  const skins = [skA, skB].filter(Boolean); if (!skins.length) return {};
  const skin = { c: [0, 1, 2].map(k => skins.reduce((s, z) => s + z.c[k], 0) / skins.length), l: skins.reduce((s, z) => s + z.l, 0) / skins.length };
  const out = { _face: 1, s: skin.l > 195 ? '0' : skin.l > 125 ? '1' : '2' };
  // saç: alın çizgisinin hemen üstü
  const f10 = P(10), top = box(f10[0], f10[1] - fh * .22, fw * .22, fh * .09);
  let bald = false, hc = null;
  if (top) { hc = top.c; if (dist(top.c, skin.c) < 42) bald = true; else out.c = top.l < 55 ? '0' : (top.c[0] > top.c[2] * 1.5 && top.l > 135) ? '2' : '1'; }
  // uzun saç: çenenin iki yanı, boyun-omuz hizası saç rengindeyse
  let long = false;
  if (hc && !bald) for (const sgn of [-1, 1]) { const e = P(sgn < 0 ? 234 : 454), cn = P(152); for (const sd of [box(e[0] + sgn * fw * .1, e[1] + fh * .3, fw * .07, fh * .15), box(cn[0] + sgn * fw * .5, cn[1], fw * .08, fh * .08)]) if (sd && dist(sd.c, hc) < 62 && dist(sd.c, skin.c) > 55) long = true; }
  out.h = bald ? 'yok' : long ? 'uzun' : 'kisa';
  // doku: saç bölgesindeki parlaklık oynaklığı
  if (top && !bald) { const wide = box(f10[0], f10[1] - fh * .3, fw * .36, fh * .07); const sd = wide ? wide.sd : top.sd; out.t = sd > 46 ? 'kivirci' : sd > 36 ? 'dalga' : 'duz'; }
  // sakal: çene ve dudak çevresi saç renginde, ciltten belirgin farklıysa
  const lip = P(14), chin = P(152), mid = [lip[0], lip[1] + (chin[1] - lip[1]) * .55], bz = box(mid[0], mid[1], fw * .17, (chin[1] - lip[1]) * .25);
  const mu = box(P(0)[0], P(0)[1] - fh * .045, fw * .13, fh * .025);
  const beardLike = r => r && hc && dist(r.c, skin.c) > 48 && dist(r.c, hc) < 70;
  out.b = beardLike(bz) && (!mu || beardLike(mu) || dist(bz.c, skin.c) > 70) ? '1' : '0';
  // gözlük: göz çevresi bandı, yanaktan belirgin daha çok kenar içeriyorsa
  const le = P(159), re = P(386), eyeY = (le[1] + re[1]) / 2, eb = box((P(33)[0] + P(263)[0]) / 2, eyeY, Math.abs(P(263)[0] - P(33)[0]) / 2 * 1.05, fh * .07), cb = box((cL[0] + cR[0]) / 2, cL[1] + fh * .05, Math.abs(cR[0] - cL[0]) / 2 * .8, fh * .05);
  out.y = eb && cb && edge(eb) > Math.max(14, edge(cb) * 3) ? '1' : '0';
  out.g = long && out.b === '0' ? 'k' : 'e';
  return out;
}
const AV_DEF = { t: 'duz', g: 'e', s: '0', c: '0', h: 'kisa', b: '0', y: '0' };
function crmAvatar(x) {
  if (x.foto) return `<span class="crm-ph av ft"><img src="${x.foto}" alt="" draggable="false"></span>`;
  if (x.av) return `<span class="crm-ph av">${avSVG(x.av)}</span>`;
  if (crmWantsSell(x) && !crmWantsBuy(x) && x.ilan && byId[x.ilan]) { const c = byId[x.ilan], src = c.photo || cutoutSrc(c); return `<span class="crm-ph car" title="${esc(title(c))}">${src ? imgTag(src, c.photo ? 'cv' : 'ct') : `<div class="crm-art">${silHTML(c)}</div>`}</span>`; }
  if (crmWantsSell(x) && !crmWantsBuy(x) && crmHas(x.oto)) { // satıcı/konsinye: kendi aracının fotoğrafı
    const k = carImgKey(x.oto), hit = carImgs[k];
    const st = stockPhoto(x.oto.marka, x.oto.model);
    return `<span class="crm-ph car" data-q="${esc(k)}" data-b="${esc(x.oto.marka || '')}" data-m="${esc(x.oto.model || '')}">${st ? imgTag(st, 'cv') : hit && hit.u ? imgTag(hit.u, 'cv') : `<div class="crm-art">${silHTML(crmCar(x.oto))}</div>`}</span>`;
  }
  const ids = (x.arac || []).filter(id => byId[id]); if (!crmWantsBuy(x) || !ids.length) return null;
  const c = byId[ids[0]], real = c.photo || stockPhoto(c.brand, c.model, c.id), k = carImgKey({ marka: c.brand, model: c.model }), hit = carImgs[k], src = real || (hit && hit.u) || cutoutSrc(c);
  return `<span class="crm-ph car" title="${esc(title(c))}"${real ? '' : ` data-q="${esc(k)}" data-b="${esc(c.brand || '')}" data-m="${esc(c.model || '')}" data-sk="${esc(c.id)}"`}>${src ? imgTag(src, real || (hit && hit.u) ? 'cv' : 'ct') : `<div class="crm-art">${silHTML(c)}</div>`}${ids.length > 1 ? `<em class="crm-more">+${ids.length - 1}</em>` : ''}</span>`;
}
function crmInterest(x) {
  const own = crmWantsSell(x) ? (x.ilan && byId[x.ilan] ? 'İlanda: ' + title(byId[x.ilan]) : crmHas(x.oto) ? [x.oto.yil, x.oto.marka, x.oto.model].filter(Boolean).join(' ') + (x.oto.km ? ' · ' + crmNum(x.oto.km) + ' km' : '') + (x.oto.fiyat ? ' · ' + crmNum(x.oto.fiyat) + ' TL' : '') : 'Araç bilgisi girilmemiş') : '';
  if (!crmWantsBuy(x)) return own;
  const cars = (x.arac || []).map(id => byId[id]).filter(Boolean);
  const kinds = new Set(cars.map(c => kStatus(c) ? 'konsinye' : 'stok'));
  const what = cars.length ? [...kinds].map(k => crmLbl(CRM_ILGI, k)).join(' + ') : crmLbl(CRM_ILGI, x.ilgi || 'her');
  const buy = what + (cars.length ? ' · ' + cars.slice(0, 2).map(c => title(c)).join(', ') + (cars.length > 2 ? ' +' + (cars.length - 2) : '') : ' · araç seçilmedi');
  return own ? buy + ' · Satacağı: ' + own : buy;
}
function renderCrm() {
  const box = $('#crmList'); if (!box) return;
  { // haftalık rapor hatırlatması
    const wk = grMon(crmDay(0)), wkN = gr.filter(x => grInWeek(x, wk)).length, hasWk = id => gr.some(g => g.cid === id && grInWeek(g, wk));
    const need = crm.filter(m => (grPend[m.id] && !gr.some(g => g.cid === m.id && g.u > grPend[m.id])) || (crmOpen(m) && m.takip && crmDiff(m.takip) <= 0 && !hasWk(m.id))).slice(0, 4);
    $('#crmNudge').innerHTML = `<div class="crm-nl"><span><b>Haftalık rapor</b> ${wkN ? 'Bu hafta ' + wkN + ' görüşme girildi.' : 'Bu hafta henüz görüşme girmedin.'}</span><button type="button" data-n="rapor">Raporu aç</button></div>` +
      (need.length ? `<div class="crm-need"><span>Görüşme notu bekliyor</span>${need.map(m => `<button type="button" data-gr="${m.id}">${esc(m.ad || 'İsimsiz')}</button>`).join('')}</div>` : '');
  }
  const q = trl(crmF.q).trim();
  const text = x => trl([x.ad, x.tel, x.not, x.oto && [x.oto.marka, x.oto.model, x.oto.renk].join(' '), (x.arac || []).map(id => byId[id] ? title(byId[id]) + ' ' + (byId[id].plate || '') : '').join(' ')].join(' '));
  const base = crm.filter(x => !q || text(x).includes(q));
  const due = x => crmOpen(x) && x.takip && crmDiff(x.takip) <= 0;
  $('#crmStats').innerHTML = [['due', due, 'Takip zamanı'], ['sicak', x => x.durum === 'sicak', 'Sıcak'], ['all', crmOpen, 'Açık']].map(([k, f, l]) =>
    `<button type="button" class="crm-stat${(k === 'due' && crmF.due) || (k === 'sicak' && crmF.durum === 'sicak') ? ' on' : ''}" data-s="${k}"><b>${crm.filter(f).length}</b><span>${l}</span></button>`).join('');
  const chip = (g, list, cur, all) => `<button type="button" data-g="${g}" data-v=""${cur === '' ? ' class="on"' : ''}>Hepsi</button>` + list.map(([v, l]) =>
    `<button type="button" data-g="${g}" data-v="${v}"${cur === v ? ' class="on"' : ''}>${l}<i>${base.filter(x => g === 'tur' ? crmTurs(x).includes(v) : x[g] === v).length}</i></button>`).join('');
  $('#crmTur').innerHTML = chip('tur', CRM_TUR, crmF.tur);
  $('#crmDurum').innerHTML = chip('durum', CRM_DURUM, crmF.durum);
  let a = base.filter(x => (!crmF.tur || crmTurs(x).includes(crmF.tur)) && (!crmF.durum || x.durum === crmF.durum) && (!crmF.due || due(x)));
  a.sort((x, y) => (crmOpen(y) - crmOpen(x)) || ((x.takip || '9') < (y.takip || '9') ? -1 : (x.takip || '9') > (y.takip || '9') ? 1 : 0) || (y.u || 0) - (x.u || 0));
  box.innerHTML = a.map(x => {
    const late = crmOpen(x) && x.takip && crmDiff(x.takip) < 0, soon = crmOpen(x) && x.takip && crmDiff(x.takip) === 0;
    const ph = crmHas(x.oto) && crmWantsSell(x) ? crmArt(x.oto) : `<span class="crm-ini">${esc((x.ad || '?').trim().charAt(0).toLocaleUpperCase('tr'))}</span>`;
    return `<div class="crm-card d-${x.durum}" data-id="${x.id}" role="button" tabindex="0">${crmAvatar(x) || `<span class="crm-ph">${ph}</span>`}
      <span class="crm-tx"><b>${esc(x.ad || 'İsimsiz')}</b>
        <span class="crm-badges">${crmTurs(x).map(t => `<i class="t-${t}">${crmLbl(CRM_TUR, t)}</i>`).join('')}<i class="d-${x.durum}">${crmLbl(CRM_DURUM, x.durum)}</i>${x.takas && x.takas.var ? '<i class="t-takas">Takas</i>' : ''}${crmAktif(x) ? '<i class="t-aktif">Aktif</i>' : ''}${x.ph ? `<i>${x.ph === 'sirket' ? 'Şirket tel' : 'Şahsi tel'}</i>` : ''}${x.takip && crmOpen(x) ? `<i class="w${late ? ' late' : soon ? ' soon' : ''}">${crmWhen(x.takip)}</i>` : ''}</span>
        <small>${esc(crmInterest(x))}</small>${x.takas && x.takas.var ? `<small>Takas: ${esc([x.takas.yil, x.takas.marka, x.takas.model].filter(Boolean).join(' ') || 'araç girilmemiş')}${x.takas.fiyat ? ' · ' + crmNum(x.takas.fiyat) + ' TL' : ''}</small>` : ''}${crmFirst(x) || crmLast(x) ? `<small class="crm-dt">${crmFirst(x) && crmFirst(x) !== crmLast(x) ? 'İlk ' + crmFirst(x).slice(8) + '.' + crmFirst(x).slice(5, 7) + ' · ' : ''}Son ${crmLast(x) ? crmLast(x).slice(8) + '.' + crmLast(x).slice(5, 7) : '—'}</small>` : ''}${x.not ? `<small class="crm-nt">${esc(x.not)}</small>` : ''}<span class="crm-qb"><button type="button" class="crm-grq" data-gr="${x.id}" data-x>+ Görüşme notu</button><button type="button" class="crm-grq crm-akt${crmAktif(x) ? ' on' : ''}" data-ak="${x.id}" aria-pressed="${crmAktif(x)}">${crmAktif(x) ? '✓ Aktif görüşülüyor' : 'Aktif görüşülüyor'}</button></span></span>
      ${x.tel ? `<span class="crm-act"><a href="tel:${esc(x.tel.replace(/[^0-9+]/g, ''))}" aria-label="Ara" data-x>Ara</a><a href="${waURL(crmWa(x.tel))}" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" data-x>WhatsApp</a></span>` : ''}</div>`;
  }).join('') || `<p class="crm-empty">${crm.length ? 'Bu seçime uyan müşteri yok.' : 'Henüz müşteri yok. "Yeni müşteri" ile başla.'}</p>`;
}
function openCrm(id, pre) {
  const cur = id && crm.find(x => x.id === id);
  const d = cur ? JSON.parse(JSON.stringify(cur)) : { id: 'c' + Date.now().toString(36), ad: '', tel: '', tur: 'alici', ilgi: 'her', durum: 'yeni', takip: '', arac: [], oto: {}, not: '', t: Date.now() };
  if (!cur && pre) Object.assign(d, pre);
  d.oto = d.oto || {}; d.arac = d.arac || []; d.takas = d.takas || {}; d.turs = crmTurs(d).slice();
  const sh = $('#crmSheet'), seg = (g, list, v) => `<div class="crm-seg" data-g="${g}">${list.map(([k, l]) => `<button type="button" data-v="${k}"${v === k ? ' class="on"' : ''}>${l}</button>`).join('')}</div>`;
  const brands = [...new Set(CARS.map(c => c.brand))].sort((a, b) => a.localeCompare(b, 'tr'));
  const tin = (f, label, ex = '') => `<label class="crm-f">${label}<input data-t="${f}" value="${esc(d.takas[f] || '')}" autocomplete="off"${ex}></label>`;
  const inp = (f, label, ex = '') => `<label class="crm-f">${label}<input data-f="${f}" value="${esc(d.oto[f] || '')}" autocomplete="off"${ex}></label>`;
  sh.innerHTML = `<div class="crm-box" role="dialog" aria-modal="true" aria-label="Müşteri"><header><h2>${cur ? 'Müşteri' : 'Yeni müşteri'}</h2><button type="button" class="crm-x" data-a="x" aria-label="Kapat">×</button></header>
    <div class="crm-body">
      <label class="crm-f">Ad soyad<input data-d="ad" value="${esc(d.ad)}" autocomplete="off" placeholder="Müşteri adı"></label>
      <label class="crm-f">Telefon<input data-d="tel" type="tel" inputmode="tel" value="${esc(d.tel)}" autocomplete="off" placeholder="05xx xxx xx xx"></label>
      <div class="crm-row"><label class="crm-f">Şirket<input data-d="sirket" value="${esc(d.sirket || '')}" autocomplete="off"></label><label class="crm-f">Tanışılan kontak / firma<input data-d="kaynak" list="grSrc" value="${esc(d.kaynak || '')}" autocomplete="off"></label></div>
      <div class="crm-lbl">Bize getirdiği araç <span class="crm-opt">panelde/ilanda varsa seç, sahibi bu kişi olur</span></div><div id="ilPicked" class="crm-picked"></div>
        <input id="ilFind" type="search" placeholder="İlandaki araç: marka, model, plaka…" autocomplete="off"><div id="ilHits" class="crm-hits"></div>
      <div class="crm-lbl">Avatar <span class="crm-opt">isteğe bağlı · kartta araç yerine görünür</span></div><div id="avBox" class="crm-avbox"></div>
      <div class="crm-lbl">Aktif görüşülüyor mu? <span class="crm-opt">raporda "devam edenler" listesine girer</span></div>${seg('akt', [['1', 'Evet, devam ediyor'], ['0', 'Hayır']], crmAktif(d) ? '1' : '0')}
      <div class="crm-lbl">Hangi telefondan görüştünüz? <span class="crm-opt">isteğe bağlı</span></div>
      ${seg('ph', [['sirket', 'Şirket telefonu'], ['sahsi', 'Şahsi telefon']], d.ph || '')}
      <div class="crm-lbl">Görüşmeler <span class="crm-opt">haftalık rapora buradan gider</span></div>
      <div id="crmGrMini" class="crm-grmini"></div>
      <div class="crm-lbl">Ne istiyor? <span class="crm-opt">birden fazla seçebilirsin</span></div>
      <div id="crmTurSeg"><div class="crm-seg" data-g="turs">${[['alici', 'Alıcı'], ['satici', 'Aracını satmak istiyor'], ['konsinye', 'Konsinyeye vermek istiyor']].map(([k, l]) => `<button type="button" data-v="${k}"${d.turs.includes(k) ? ' class="on"' : ''}>${l}</button>`).join('')}</div></div>
      <div id="crmBuy"><div class="crm-lbl">İlgilendiği</div>${seg('ilgi', CRM_ILGI, d.ilgi)}
        <div class="crm-lbl">İlgilendiği araçlar</div><div id="crmPicked" class="crm-picked"></div>
        <input id="crmFind" type="search" placeholder="Araç ara: marka, model, plaka…" autocomplete="off"><div id="crmHits" class="crm-hits"></div></div>
      <div id="crmTkWrap"><div class="crm-lbl">Takas</div>${seg('tkv', [['0', 'Takas yok'], ['1', 'Takas var']], d.takas.var ? '1' : '0')}
      <div id="crmTakas"><div id="crmTkPrev"></div>
        <div class="crm-row">${tin('marka', 'Takas marka', ' list="crmBrands"')}${tin('model', 'Takas model')}</div>
        <div class="crm-row">${tin('yil', 'Yıl', ' inputmode="numeric"')}${tin('km', 'Kilometre', ' inputmode="numeric"')}</div>
        <div class="crm-row">${tin('renk', 'Renk')}<label class="crm-f">Kasa<select data-t="kasa">${['', ...BODIES].map(b => '<option value="' + b + '"' + (d.takas.kasa === b ? ' selected' : '') + '>' + (b || 'Seç') + '</option>').join('')}</select></label></div>
        ${tin('fiyat', 'Takas için biçtiği değer (TL)', ' inputmode="numeric"')}</div></div>
      <div id="crmOwn"><div class="crm-lbl">Müşterinin aracı</div><div id="crmPrev"></div>
        <div class="crm-row">${inp('marka', 'Marka', ' list="crmBrands"')}${inp('model', 'Model')}</div>
        <datalist id="crmBrands">${brands.map(b => `<option value="${esc(b)}">`).join('')}</datalist>
        <div class="crm-row">${inp('yil', 'Yıl', ' inputmode="numeric"')}${inp('km', 'Kilometre', ' inputmode="numeric"')}</div>
        <div class="crm-row">${inp('renk', 'Renk')}<label class="crm-f">Kasa<select data-f="kasa">${['', ...BODIES].map(b => `<option value="${b}"${d.oto.kasa === b ? ' selected' : ''}>${b || 'Seç'}</option>`).join('')}</select></label></div>
        ${inp('fiyat', 'İstediği fiyat (TL)', ' inputmode="numeric"')}${inp('ozel', 'Araç notu (hasar, paket, ekstralar…)')}</div>
      <div class="crm-lbl">Durum</div>${seg('durum', CRM_DURUM, d.durum)}
      <div class="crm-lbl">İlk görüşme <span class="crm-opt">isteğe bağlı</span> · Son görüşme</div>
      <div class="crm-dates"><label class="crm-f">İlk<input type="date" data-d="ilk" value="${esc(d.ilk)}" aria-label="İlk görüşme tarihi"></label><label class="crm-f">Son<input type="date" data-d="son" value="${esc(d.son || crmLast(d))}" aria-label="Son görüşme tarihi"></label></div>
      <div class="crm-lbl">Takip tarihi</div>
      <div class="crm-row2"><input type="date" data-d="takip" value="${esc(d.takip)}" aria-label="Takip tarihi"><div class="crm-quick">${[['Bugün', 0], ['Yarın', 1], ['3 gün', 3], ['1 hafta', 7]].map(([l, n]) => `<button type="button" data-q="${n}">${l}</button>`).join('')}<button type="button" data-q="x">Temizle</button></div></div>
      <label class="crm-f">Not<textarea data-d="not" rows="4" placeholder="Ne konuştunuz, ne bekliyor, bütçesi…">${esc(d.not)}</textarea></label>
    </div>
    <footer>${cur ? '<button type="button" class="crm-del" data-a="del">Sil</button>' : ''}<button type="button" data-a="x">Vazgeç</button><button type="button" class="crm-ok" data-a="ok">Kaydet</button></footer></div>`;
  sh.hidden = false; document.body.classList.add('crm-lock');
  const $s = s => sh.querySelector(s);
  const grMini = () => { const el = $s('#crmGrMini'); if (!el) return; const l = gr.filter(x => x.cid === d.id).sort(grSort).slice(0, 3); el.innerHTML = (l.map(x => `<div class="crm-gri"><b>${x.tarih.slice(8)}.${x.tarih.slice(5, 7)}</b><span>${esc(x.tur)}${x.durum ? ' · ' + esc(x.durum) : ''}</span></div>`).join('') || (cur ? '<p class="crm-cap">Henüz görüşme girilmemiş.</p>' : '<p class="crm-cap">Kaydedince bu kişiyle görüşmeni rapora girmen için sorulur.</p>')) + (cur ? '<button type="button" class="crm-grbtn" data-a="gr">+ Görüşme ekle</button>' : ''); };
  if (sh._gl) document.removeEventListener('grchange', sh._gl); sh._gl = () => { if (!sh.hidden) grMini(); }; document.addEventListener('grchange', sh._gl); grMini();
  const sync = () => {
    const kons = !crmWantsBuy(d) && d.turs.includes('konsinye');
    $s('#crmTurSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', d.turs.includes(b.dataset.v)));
    if (kons) d.takas.var = false; // yalnız konsinyede takas olmaz
    $s('#crmTkWrap').hidden = kons;
    $s('#crmTakas').hidden = !d.takas.var;
    $s('#crmTkWrap [data-g="tkv"]').querySelectorAll('button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === !!d.takas.var));
    $s('#crmTkPrev').innerHTML = d.takas.var && (crmHas(d.takas) || d.takas.renk || d.takas.kasa) ? crmArt(d.takas, true) + `<p class="crm-cap">${esc([d.takas.yil, d.takas.marka, d.takas.model].filter(Boolean).join(' '))}</p>` : '';
    $s('#crmBuy').hidden = !crmWantsBuy(d); $s('#crmOwn').hidden = !crmWantsSell(d);
    $s('#crmPrev').innerHTML = crmHas(d.oto) || d.oto.renk || d.oto.kasa ? crmArt(d.oto, true) + `<p class="crm-cap">${esc([d.oto.yil, d.oto.marka, d.oto.model].filter(Boolean).join(' '))}</p>` : '<p class="crm-cap">Marka, kasa ve rengi gir, aracın resmi burada çizilsin.</p>';
    $s('#ilPicked').innerHTML = d.ilan && byId[d.ilan] ? `<span class="crm-pick"><span>${esc(title(byId[d.ilan]))}<small>${kStatus(byId[d.ilan]) ? 'Konsinye' : 'Stok'} · ilanda</small></span><button type="button" data-ir="1" aria-label="Kaldır">×</button></span>` : '';
    $s('#crmPicked').innerHTML = d.arac.map(id => byId[id] ? `<span class="crm-pick"><span>${esc(title(byId[id]))}<small>${kStatus(byId[id]) ? 'Konsinye' : 'Stok'}</small></span><button type="button" data-rm="${id}" aria-label="Kaldır">×</button></span>` : '').join('') || '<p class="crm-cap">Henüz seçilmedi.</p>';
  };
  const find = () => {
    const q = trl($s('#crmFind').value).trim(), out = $s('#crmHits');
    if (!q) { out.innerHTML = ''; return; }
    out.innerHTML = CARS.filter(c => !d.arac.includes(c.id) && (plateHit(c, q) || hay(c).includes(q))).slice(0, 7)
      .map(c => `<button type="button" data-add="${c.id}"><span>${esc(title(c))}<small>${[c.year, c.km, c.plate ? plateShow(c.plate) : ''].filter(Boolean).join(' · ')}</small></span><i>${kStatus(c) ? 'Konsinye' : 'Stok'}</i></button>`).join('') || '<p class="crm-cap">Araç bulunamadı.</p>';
  };
  const ilFind = () => {
    const q = trl($s('#ilFind').value).trim(), out = $s('#ilHits');
    if (!q) { out.innerHTML = ''; return; }
    out.innerHTML = CARS.filter(c => c.id !== d.ilan && (plateHit(c, q) || hay(c).includes(q))).sort((x, y) => (kStatus(y) ? 1 : 0) - (kStatus(x) ? 1 : 0)).slice(0, 7)
      .map(c => `<button type="button" data-ia="${c.id}"><span>${esc(title(c))}<small>${[c.year, c.km, c.plate ? plateShow(c.plate) : ''].filter(Boolean).join(' · ')}</small></span><i>${kStatus(c) ? 'Konsinye' : 'Stok'}</i></button>`).join('') || '<p class="crm-cap">Araç bulunamadı.</p>';
  };
  const close = () => { sh.hidden = true; sh.innerHTML = ''; document.body.classList.remove('crm-lock'); document.removeEventListener('keydown', esc_, true); };
  const esc_ = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', esc_, true);
  sh.oninput = e => {
    const t = e.target;
    if (t.dataset.d) d[t.dataset.d] = t.value; else if (t.dataset.f) { d.oto[t.dataset.f] = t.value; sync(); } else if (t.dataset.t) { d.takas[t.dataset.t] = t.value; sync(); } else if (t.id === 'crmFind') find(); else if (t.id === 'ilFind') ilFind();
  };
  sh.onchange = e => { if (e.target.dataset.f) { d.oto[e.target.dataset.f] = e.target.value; sync(); } else if (e.target.dataset.t) { d.takas[e.target.dataset.t] = e.target.value; sync(); } };
  sh.onclick = e => {
    const t = e.target.closest('button'), s = e.target;
    if (s === sh) return close();
    if (!t) return;
    if (t.dataset.a === 'x') return close();
    if (t.dataset.a === 'gr') { grOpen(null, grPre(d)); return; }
    if (t.dataset.a === 'del') { if (confirm('Bu müşteri silinsin mi?')) { crm = crm.filter(x => x.id !== d.id); crmSave(); renderCrm(); close(); } return; }
    if (t.dataset.a === 'ok') {
      d.ad = d.ad.trim(); if (!d.ad && !d.tel.trim()) { $s('[data-d="ad"]').focus(); return; }
      d.u = Date.now(); crm = [d, ...crm.filter(x => x.id !== d.id)]; crmSave(); renderCrm(); close();
      if (!cur) grOpen(null, grPre(d)); // yeni müşteri: görüşmeyi hemen rapora gir (Vazgeç diyebilirsin)
      return;
    }
    if (t.dataset.a === 'avup') { const fi = $s('#avFile'); fi.onchange = () => { const fl = fi.files[0]; if (!fl) return; const im = new Image(), u = URL.createObjectURL(fl);
      im.onload = () => { const W = 128, H = 144, c = document.createElement('canvas'); c.width = W; c.height = H; const r = Math.max(W / im.width, H / im.height), w = im.width * r, h = im.height * r;
        c.getContext('2d').drawImage(im, (W - w) / 2, (H - h) / 2.6, w, h); URL.revokeObjectURL(u); avRef = c.toDataURL('image/jpeg', 0.7); delete d.foto; avNote = 'Fotoğraf inceleniyor…'; drawAv(); avAnalyze(im).then(r => { const face = r._face; delete r._face; d.av = { ...AV_DEF, ...r }; if (d.av.g === 'k') d.av.b = '0'; avNote = face ? 'Yüz bulundu: ten, saç, sakal ve gözlük fotoğraftan alındı. Yanlış olanı düzelt.' : 'Yüz bulunamadı: yalnız ten ve saç rengi alındı, gerisini seç.'; URL.revokeObjectURL(u); drawAv(); }).catch(() => { d.av = { ...AV_DEF, ...avFromPhoto(c) }; avNote = 'Fotoğraf okunamadı: yalnız ten ve saç rengi alındı.'; URL.revokeObjectURL(u); drawAv(); }); }; im.onerror = () => URL.revokeObjectURL(u); im.src = u; }; fi.click(); return; }
    if (t.dataset.a === 'avfoff') { delete d.foto; drawAv(); return; }
    if (t.dataset.a === 'avon') { d.av = { ...AV_DEF }; drawAv(); return; }
    if (t.dataset.a === 'avoff') { delete d.av; drawAv(); return; }
    if (t.parentNode.dataset.g && /^av[gschbyt]$/.test(t.parentNode.dataset.g) && d.av) { d.av[t.parentNode.dataset.g.slice(2)] = t.dataset.v; drawAv(); return; }
    if (t.dataset.ia) { d.ilan = t.dataset.ia; if (!d.turs.includes('konsinye') && !d.turs.includes('satici')) { d.turs = [...d.turs.filter(z => z === 'alici'), 'konsinye']; d.tur = d.turs[0]; } $s('#ilFind').value = ''; ilFind(); sync(); return; }
    if (t.dataset.ir) { delete d.ilan; sync(); return; }
    if (t.dataset.add) { d.arac.push(t.dataset.add); $s('#crmFind').value = ''; find(); sync(); return; }
    if (t.dataset.rm) { d.arac = d.arac.filter(x => x !== t.dataset.rm); sync(); return; }
    if (t.dataset.q != null) { d.takip = t.dataset.q === 'x' ? '' : crmDay(+t.dataset.q); $s('[data-d="takip"]').value = d.takip; return; }
    const g = t.parentNode.dataset.g;
    if (g === 'tkv') { d.takas.var = t.dataset.v === '1'; [...t.parentNode.children].forEach(b => b.classList.toggle('on', b === t)); sync(); return; }
    if (g === 'turs') { // çoklu seçim: Alıcı ile (Satıcı ya da Konsinye) birlikte olabilir; Satıcı ve Konsinye birbirinin yerine
      const v = t.dataset.v; let s = d.turs.slice();
      if (s.includes(v)) { if (s.length > 1) s = s.filter(z => z !== v); } else { if (v !== 'alici') s = s.filter(z => z === 'alici'); s.push(v); }
      d.turs = ['alici', 'satici', 'konsinye'].filter(z => s.includes(z)); d.tur = d.turs[0]; sync(); return;
    }
    if (g === 'ph') { d.ph = d.ph === t.dataset.v ? '' : t.dataset.v; [...t.parentNode.children].forEach(b => b.classList.toggle('on', b.dataset.v === d.ph)); return; } // ikinci dokunuş seçimi kaldırır
    if (g && t.dataset.v != null) { d[g] = t.dataset.v; [...t.parentNode.children].forEach(b => b.classList.toggle('on', b === t)); sync(); }
  };
  let avRef = '', avNote = '';
  const drawAv = () => {
    const v = d.av, sg = (k, list) => `<div class="crm-seg" data-g="av${k}">${list.map(([z, l]) => `<button type="button" data-v="${z}"${String(v[k] == null && k === 't' ? 'duz' : v[k]) === z ? ' class="on"' : ''}>${l}</button>`).join('')}</div>`;
    const up = `<input type="file" id="avFile" accept="image/*" hidden><button type="button" class="crm-avadd" data-a="avup">${'Fotoğraftan avatar yap'}</button>`;
    if (d.foto) { $s('#avBox').innerHTML = `<div class="crm-avrow"><span class="crm-avprev"><img src="${d.foto}" alt=""></span><div class="crm-avopt">${up}<button type="button" class="crm-avadd" data-a="avfoff">Fotoğrafı kaldır</button></div></div>`; return; }
    $s('#avBox').innerHTML = !v ? `<div class="crm-avbtns"><button type="button" class="crm-avadd" data-a="avon">Çizim avatar ekle</button>${up}</div>` :
      `<div class="crm-avrow"><span class="crm-avprev">${avSVG(v)}</span>${avRef ? `<span class="crm-avref"><img src="${avRef}" alt=""><small>Yüklenen foto</small></span>` : ''}<div class="crm-avopt">${sg('g', [['e', 'Erkek'], ['k', 'Kadın']])}${sg('s', [['0', 'Açık ten'], ['1', 'Buğday'], ['2', 'Koyu']])}${sg('h', [['kisa', 'Kısa saç'], ['uzun', 'Uzun saç'], ['yok', 'Saçsız']])}${v.h === 'yok' ? '' : sg('t', [['duz', 'Düz'], ['dalga', 'Dalgalı'], ['kivirci', 'Kıvırcık']])}${sg('c', [['0', 'Siyah'], ['1', 'Kahve'], ['2', 'Sarı']])}${v.g === 'k' ? '' : sg('b', [['0', 'Sakalsız'], ['1', 'Sakallı']])}${sg('y', [['0', 'Gözlüksüz'], ['1', 'Gözlüklü']])}</div></div>${avNote ? `<p class="crm-avnote">${esc(avNote)}</p>` : ""}<div class="crm-avbtns"><button type="button" class="crm-avadd" data-a="avoff">Avatarı kaldır</button>${up}</div>`;
  };
  drawAv();
  sync();
  setTimeout(() => { if (!cur) $s('[data-d="ad"]').focus(); }, 60);
}
$('#crmAdd').onclick = () => openCrm();
$('#crmQ').oninput = e => { crmF.q = e.target.value; renderCrm(); };
$('#crm').onclick = e => {
  const st = e.target.closest('.crm-stat'), ch = e.target.closest('[data-g]'), card = e.target.closest('.crm-card');
  if (st) { if (st.dataset.s === 'due') crmF.due = !crmF.due; else if (st.dataset.s === 'sicak') crmF.durum = crmF.durum === 'sicak' ? '' : 'sicak'; else { crmF.due = false; crmF.durum = ''; crmF.tur = ''; } renderCrm(); return; }
  if (ch && ch.closest('.crm-chips')) { crmF[ch.dataset.g] = ch.dataset.v; renderCrm(); return; }
  const ak = e.target.closest('[data-ak]'); if (ak) { const m = crm.find(z => z.id === ak.dataset.ak); if (m) { m.akt = crmAktif(m) ? '0' : '1'; m.u = Date.now(); crmSave(); renderCrm(); renderGr(); } return; }
  const gb = e.target.closest('[data-gr]'); if (gb) { const m = crm.find(z => z.id === gb.dataset.gr); if (m) grOpen(null, grPre(m)); return; }
  if (e.target.closest('[data-n="rapor"]')) { $('#tdSeg [data-s="gr"]').click(); return; }
  if (e.target.closest('a[data-x]') && card) { grPend[card.dataset.id] = Date.now(); store.set('pn1', grPend); return; } // aradın: dönünce 'görüşme notu bekliyor' çıkar
  if (e.target.closest('[data-x]')) return;
  if (card) openCrm(card.dataset.id);
};
$('#crm').onkeydown = e => { const card = e.target.closest && e.target.closest('.crm-card'); if (card && (e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); openCrm(card.dataset.id); } };
// müşteri sekmesi: yönetici ve zekidag; her hesabın müşteri kayıtları kendi hesabına şifreli eşitlenir, başkasınınkini görmez
const canCrm = () => isOwner() || !!(window.ykName && window.ykName() === 'zekidag');
const tabCrm = $('#tabCrm'); tabCrm.hidden = !canCrm();
if (!canCrm() && store.get('tab', 'plan') === 'crm') store.set('tab', 'plan');


// ---------- telefon: yalnız yönetici; liste yönetici anahtarıyla kilitli musteri.json'dan gelir ----------
(function phoneInit() {
  const anchor = document.getElementById('btnUser'); if (!isOwner() || !anchor) return;
  const b = document.createElement('button'); b.type = 'button'; b.id = 'btnPhone'; b.setAttribute('aria-label', 'Telefon kaşarlığı'); b.title = 'Telefon kaşarlığı';
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>';
  anchor.after(b);
  const sh = document.createElement('div'); sh.className = 'crm-sheet'; sh.id = 'phSheet'; sh.hidden = true; document.body.appendChild(sh);
  let all = null, cur = null, done = store.get('ph1', {}), f = 'new', st = '';
  const yr = n => n > 30000 ? new Date(Date.UTC(1899, 11, 30) + n * 864e5).getFullYear() : '';
  const fmtTel = t => '0' + t.slice(0, 3) + ' ' + t.slice(3, 6) + ' ' + t.slice(6, 8) + ' ' + t.slice(8);
  const poolOk = () => all.filter(x => f === 'all' || (f === 'called' ? done[x[1]] || x[5] : f === 'top' ? x[4] && !done[x[1]] : !done[x[1]] && !x[5]));
  const IC = {"call":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z\"/></svg>","next":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 12h14M13 6l6 6-6 6\"/></svg>","add":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"10\" cy=\"8\" r=\"3.5\"/><path d=\"M3.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6\"/></svg>","dice":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"4\"/><circle cx=\"9\" cy=\"9\" r=\"1\"/><circle cx=\"15\" cy=\"15\" r=\"1\"/><circle cx=\"15\" cy=\"9\" r=\"1\"/><circle cx=\"9\" cy=\"15\" r=\"1\"/></svg>"};
  const ini = n => (String(n).trim().charAt(0) || '?').toLocaleUpperCase('tr');
  const draw = () => {
    const left = all ? poolOk().length : 0;
    let body;
    if (st) body = '<p class="crm-empty">' + st + '</p>';
    else if (!cur) body = '<p class="crm-empty">Rastgele tuşuna bas.</p>';
    else {
      const rows = cur[2].slice(0, 5).map(c => '<li><i class="ph-dot ' + (c[0] === 'S' ? 'buy' : 'sell') + '"></i><span><b>' + esc([c[1], c[2]].filter(Boolean).join(' ') || 'Araç') + '</b><small>' + (c[0] === 'S' ? 'Bizden aldı' : 'Bize sattı') + (yr(c[3]) ? ' · ' + yr(c[3]) : '') + '</small></span></li>').join('');
      const was = cur[5] || done[cur[1]];
      body = '<div class="ph-card"><div class="ph-av">' + esc(ini(cur[0])) + '</div><div class="ph-name">' + esc(cur[0]) + '</div>' +
        '<div class="ph-tags">' + (cur[4] ? '<span class="ph-top">Top tier</span>' : '') + (was ? '<span class="ph-top was">Arandı</span>' : '') + '</div>' +
        '<div class="ph-tel">' + fmtTel(cur[1]) + '</div>' +
        '<div class="ph-act"><a class="ph-b call" href="tel:+90' + cur[1] + '" data-a="call"><span class="ph-ico">' + IC.call + '</span>Ara</a>' +
        '<button type="button" class="ph-b" data-a="done"><span class="ph-ico">' + IC.next + '</span>Sıradaki</button>' +
        '<button type="button" class="ph-b add" data-a="crm"><span class="ph-ico">' + IC.add + '</span>Müşteri ekle</button></div>' +
        '<ul class="ph-cars">' + (rows || '<li><i class="ph-dot"></i><span><b>Araç bilgisi yok</b></span></li>') + '</ul>' +
        (cur[3] ? '<p class="ph-note">' + esc(cur[3]) + '</p>' : '') + '</div>';
    }
    sh.innerHTML = '<div class="crm-box ph-box" role="dialog" aria-modal="true" aria-label="Telefon kaşarlığı"><header><h2>Telefon kaşarlığı</h2><button type="button" class="crm-x" data-a="x" aria-label="Kapat">×</button></header>' +
      '<div class="crm-body"><div class="ph-seg" data-g="f">' + [['new', 'Aranmamış'], ['called', 'Aranmış'], ['top', 'Top tier'], ['all', 'Hepsi']].map(([k, l]) => '<button type="button" data-v="' + k + '"' + (f === k ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div>' +
      '<p class="ph-cnt">' + (all ? '<b>' + left + '</b> kişi sırada · ' + Object.keys(done).length + ' aradığın' : '') + '</p>' + body +
      '</div><footer class="ph-foot"><button type="button" class="ph-rand" data-a="rand">' + IC.dice + 'Rastgele</button></footer></div>';
  };
  let spinning = 0;
  const pick = () => {
    if (spinning) return;
    const p = poolOk(); const nx = p.length ? p[Math.floor(Math.random() * p.length)] : null;
    const nm = sh.querySelector('.ph-name'), av = sh.querySelector('.ph-av'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const land = () => { spinning = 0; cur = nx; st = cur ? '' : 'Bu listede kimse kalmadı.'; draw(); };
    if (!nx || !nm || reduce) return land();
    spinning = 1; sh.querySelector('.ph-card').classList.add('spin');
    let i = 0; const iv = setInterval(() => {
      const r = p[Math.floor(Math.random() * p.length)]; nm.textContent = r[0]; av.textContent = ini(r[0]);
      if (++i > 8) { clearInterval(iv); land(); }
    }, 55);
  };
  const close = () => { sh.hidden = true; document.body.classList.remove('crm-lock'); document.removeEventListener('keydown', key, true); };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  b.onclick = async () => {
    sh.hidden = false; document.body.classList.add('crm-lock'); document.addEventListener('keydown', key, true);
    if (!all) {
      st = 'Liste açılıyor…'; draw();
      try {
        const box = await (await fetch('musteri.json?t=' + Date.now(), { cache: 'no-store' })).json();
        const d = await window.ykAdminBox(box); if (!d) throw 0; all = d.k;
      } catch { st = 'Liste açılamadı. Yönetici hesabıyla giriş yaptığından emin ol.'; draw(); return; }
      st = '';
    }
    cur ? draw() : pick();
  };
  sh.onclick = e => {
    if (e.target === sh) return close();
    const t = e.target.closest('[data-a],[data-v]'); if (!t) return;
    if (t.dataset.v) { f = t.dataset.v; pick(); return; }
    const a = t.dataset.a;
    if (a === 'x') close();
    else if (a === 'rand') pick();
    else if (a === 'done') pick();
    else if (a === 'call') { done[cur[1]] = 1; store.set('ph1', done); }
    else if (a === 'crm') { const c = cur, n = [c[3], c[2].length ? 'Telefondan arandı. İlgilendiği: ' : ''].join(''); close(); openCrm(null, { ad: c[0], tel: '0' + c[1], not: (c[2].length ? 'Geçmiş: ' + c[2].slice(0, 3).map(x => (x[0] === 'S' ? 'aldı ' : 'sattı ') + [x[1], x[2]].join(' ')).join(', ') + '. ' : '') + (c[3] ? c[3] : '') }); document.querySelector('#tabCrm').click(); }
  };
})();
// ---------- sekmeler / sıfırla ----------
document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  [...document.querySelectorAll('.tabs button')].forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === b.dataset.tab));
  if (b.dataset.tab === 'list') renderList();
  if (b.dataset.tab === 'price') renderPrice();
  if (b.dataset.tab === 'quiz') quizHome();
  if (b.dataset.tab === 'crm') { renderTodo(); renderCrm(); }
  store.set('tab', b.dataset.tab);
};
$('#btnReset').onclick = () => {
  if (!confirm('Plandaki tüm araçlar kaldırılsın mı? (Boş plan)')) return;
  layout = ZONES.map(z => ({ id: z.id, slots: z.slots.map(() => null) })); saveLayout();
  rots = {}; store.set('rot1', rots);
  renderPlan(); renderList();
};

renderPlan();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
// kesme PNG'lerdeki saydam boşluğu kırp: tüm araçlar kutuyu aynı şekilde doldurur
const trimCache = new Map();
document.addEventListener('load', e => {
  const im = e.target;
  if (!(im instanceof HTMLImageElement) || im.dataset.trim || !im.closest('.tile:not(.photo) .pic')) return;
  const src = im.getAttribute('src') || '';
  if (!src.startsWith('img/')) return;
  im.dataset.trim = '1';
  if (trimCache.has(src)) { im.src = trimCache.get(src); return; }
  try {
    const W = im.naturalWidth, H = im.naturalHeight; if (!W || !H) return;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0);
    const d = cx.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0 || (x1 - x0 + 1) > W * .97 && (y1 - y0 + 1) > H * .97) { trimCache.set(src, src); return; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, o = document.createElement('canvas'); o.width = w; o.height = h;
    o.getContext('2d').drawImage(cv, x0, y0, w, h, 0, 0, w, h);
    const url = o.toDataURL('image/png'); trimCache.set(src, url); im.src = url;
  } catch { /* olmadı: olduğu gibi kalsın */ }
}, true);

// Yeniköy Motors yazısı: ana sayfaya (Plan) dön
const goHome = () => { document.querySelector('.tabs [data-tab=plan]').click(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
$('#brand').addEventListener('click', goHome);
$('#brand').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); } });

// Sekme günlerce açık kalırsa: yeni sürüm çıkınca "Yenile" çubuğu göster (testi bölmez)
if (location.protocol.startsWith('http') && BUILD !== '__BUILD__') {
  let shown = false, dataTag = '';
  const bar = text => { if (shown) return; shown = true;
    const b = document.createElement('div'); b.className = 'newver';
    b.setAttribute('role', 'status'); // başlıktaki kırmızı dalga ile
    b.innerHTML = `<div class="nv-id"><b>Yeniköy Motors</b><svg class="wave" viewBox="0 0 200 24" preserveAspectRatio="none" aria-hidden="true"><path fill="#e0121f" d="M0 21C22 19 40 2 70 2C100 2 118 16 148 16C170 16 188 12 200 3C190 18 172 23 146 23C112 23 100 10 70 10C46 10 28 21 0 21Z"/></svg></div><span>${text}</span><button>Yenile</button>`;
    b.querySelector('button').onclick = () => { Promise.all([navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.map(r => r.unregister()))) : 0, window.caches ? caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))) : 0]).finally(() => location.reload()); };
    document.body.appendChild(b);
  };
  const chk = () => { if (shown) return;
    fetch('version.txt?' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(v => { v = v.trim(); if (v && v !== BUILD) bar('Yeni sürüm hazır'); }).catch(() => {});
    fetch('data.enc.js', { method: 'HEAD', cache: 'no-store' }).then(r => { const t = r.ok && (r.headers.get('content-length') + '|' + r.headers.get('etag')); if (!t) return; if (!dataTag) dataTag = t; else if (t !== dataTag) bar('Panelde değişiklik var'); }).catch(() => {});
  };
  chk(); setInterval(chk, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) chk(); });
}

// "Yenile" bildirimi aşağı kaydırılarak atılabilir (gizlenir, yenilenene kadar geri gelmez)
let nvDrag = null;
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.newver');
  if (!b || e.target.closest('button')) return;
  nvDrag = { b, y: e.clientY, t: Date.now(), d: 0 };
  b.setPointerCapture(e.pointerId);
  b.style.animation = 'none'; b.style.transition = 'none';
});
document.addEventListener('pointermove', e => {
  if (!nvDrag) return;
  nvDrag.d = Math.max(0, e.clientY - nvDrag.y);
  nvDrag.b.style.translate = '0 ' + nvDrag.d + 'px';
  nvDrag.b.style.opacity = String(Math.max(.25, 1 - nvDrag.d / 160));
});
const nvDrop = e => {
  if (!nvDrag) return;
  const { b, d, t } = nvDrag; nvDrag = null;
  const away = e.type === 'pointerup' && (d > 56 || (d > 20 && d / (Date.now() - t) > .4));
  b.style.transition = 'translate .2s ease-out, opacity .2s ease-out';
  b.style.translate = away ? '0 160%' : '0 0';
  b.style.opacity = away ? '0' : '1';
  if (away) setTimeout(() => { b.hidden = true; }, 220);
};
document.addEventListener('pointerup', nvDrop);
document.addEventListener('pointercancel', nvDrop);

// ---------- yapılacaklar: tikli not listesi; müşteri adı isteğe bağlı (yalnız yönetici, td1 anahtarıyla eşitlenir) ----------
let todos = store.get('td1', []), tdView = 'open', tdEdit = null, tdUndo = null, tdUndoT = 0, tdKeep = new Set(), tdO = { kind: '', ph: '', when: '' };
const TD_K = { arac: 'Araç işi', sahsi: 'Şahsi iş' }, TD_P = { sirket: 'Şirket telefonu', sahsi: 'Şahsi telefon' };
const tdWhen = s => { if (!s) return ''; const n = crmDiff(s); return n < 0 ? 'Aramayı geçti · ' + s.slice(8) + '.' + s.slice(5, 7) : n === 0 ? 'Bugün ara' : n === 1 ? 'Yarın ara' : 'Ara: ' + s.slice(8) + '.' + s.slice(5, 7); };
function tdOpts() { document.querySelectorAll('#tdOpts .td-og').forEach(g => { const k = g.dataset.g; g.querySelectorAll('button').forEach(b => b.classList.toggle('on', k === 'when' ? tdO.when === crmDay(+b.dataset.v) : tdO[k] === b.dataset.v)); }); $('#tdForm').classList.toggle('has', !!(tdO.kind || tdO.ph || tdO.when)); $('#tdDate').value = tdO.when; $('#tdDate').classList.toggle('on', !!tdO.when && tdO.when !== crmDay(0) && tdO.when !== crmDay(1)); }
const tdSave = () => store.set('td1', todos);
const tdAgo = ts => { const n = Math.round((new Date(crmDay(0) + 'T00:00:00') - new Date(new Date(ts).toDateString())) / 864e5); return n <= 0 ? 'bugün' : n === 1 ? 'dün' : n + ' gün önce'; };
const TD_IC = {
  ed: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  del: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M10 11v6M14 11v6M6 7l1 12h10l1-12M9 7V4h6v3"/></svg>',
};
function renderTodo() {
  const open = todos.filter(t => !t.done), done = todos.filter(t => t.done);
  const list = todos.filter(t => (tdView === 'open') !== t.done || tdKeep.has(t.id)).sort((x, y) => (x.when ? 0 : 1) - (y.when ? 0 : 1) || (x.when && y.when ? (x.when < y.when ? -1 : x.when > y.when ? 1 : 0) : 0)); // az önce tiklenen iş bu görünümde kalır, yanlışlıkla kaybolmaz
  const mk = t => `<div class="td-item${t.done ? ' done' : ''}" data-id="${esc(t.id)}">` +
    `<button type="button" class="td-chk" data-a="chk" aria-label="${t.done ? 'Geri al' : 'Yapıldı say'}" aria-pressed="${t.done ? 'true' : 'false'}"></button>` +
    `<div class="td-body"><span class="td-txt">${esc(t.t)}</span><span class="td-meta">${[t.who ? '<b>' + esc(t.who) + '</b>' : '', t.kind ? TD_K[t.kind] : '', t.when && !t.done ? `<em class="${crmDiff(t.when) <= 0 ? 'late' : ''}">${tdWhen(t.when)}</em>` : '', t.ph ? TD_P[t.ph] : '', tdAgo(t.at)].filter(Boolean).join(' · ')}</span></div>` +
    `<div class="td-tools"><button type="button" data-a="edit" aria-label="Düzenle">${TD_IC.ed}</button><button type="button" data-a="del" aria-label="Sil">${TD_IC.del}</button></div></div>`;
  $('#tdCount').textContent = open.length ? open.length + ' açık' : todos.length ? 'Hepsi tamam' : '';
  $('#tdTabs').innerHTML = [['open', 'Açık', open.length], ['done', 'Yapıldı', done.length]].map(([k, l, n]) => `<button type="button" data-v="${k}"${tdView === k ? ' class="on"' : ''}>${l} <i>${n}</i></button>`).join('');
  $('#tdList').innerHTML = list.length ? list.map(mk).join('') : `<p class="td-empty">${tdView === 'open' ? (todos.length ? 'Açık iş kalmadı.' : 'Henüz iş yok. Yukarıya yaz, Ekle\'ye bas.') : 'Yapılan iş yok.'}</p>`;
  $('#tdFoot').hidden = !(tdView === 'done' && done.length);
  $('#tdNames').innerHTML = [...new Set(crm.map(x => x.ad).filter(Boolean))].map(n => `<option value="${esc(n)}">`).join('');
  $('#tdForm').classList.toggle('edit', !!tdEdit);
  $('#tdGo').textContent = tdEdit ? 'Kaydet' : 'Ekle';
}
function tdToast(msg, undo) {
  const el = $('#tdToast'); el.innerHTML = `<span>${esc(msg)}</span>` + (undo ? '<button type="button">Geri al</button>' : ''); el.hidden = false;
  clearTimeout(tdUndoT); tdUndoT = setTimeout(() => { el.hidden = true; tdUndo = null; }, 5000);
}
$('#tdToast').onclick = e => { if (e.target.closest('button') && tdUndo) { todos.splice(Math.min(tdUndo.i, todos.length), 0, tdUndo.t); tdUndo = null; $('#tdToast').hidden = true; tdSave(); renderTodo(); } };
function tdReset() { tdEdit = null; tdO = { kind: '', ph: '', when: '' }; $('#tdText').value = ''; $('#tdWho').value = ''; tdOpts(); }
$('#tdOpts').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const k = b.parentElement.dataset.g;
  const v = k === 'when' ? crmDay(+b.dataset.v) : b.dataset.v; tdO[k] = tdO[k] === v ? '' : v; tdOpts();
};
$('#tdDate').onchange = e => { tdO.when = e.target.value; tdOpts(); };
$('#tdForm').onsubmit = e => {
  e.preventDefault();
  const t = $('#tdText').value.trim(), who = $('#tdWho').value.trim(); if (!t) { $('#tdText').focus(); return; }
  if (tdEdit) { const x = todos.find(y => y.id === tdEdit); if (x) { x.t = t; x.who = who; x.kind = tdO.kind; x.ph = tdO.ph; x.when = tdO.when; } }
  else { todos.unshift({ id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t, who, kind: tdO.kind, ph: tdO.ph, when: tdO.when, done: false, at: Date.now() }); tdView = 'open'; }
  tdKeep.clear(); tdReset(); tdSave(); renderTodo(); document.activeElement.blur();
};
$('#tdCancel').onclick = () => { tdReset(); renderTodo(); };
$('#tdTabs').onclick = e => { const b = e.target.closest('button'); if (b) { tdView = b.dataset.v; tdKeep.clear(); renderTodo(); } };
$('#tdList').onclick = e => {
  const b = e.target.closest('[data-a]'), row = e.target.closest('.td-item'); if (!b || !row) return;
  const i = todos.findIndex(x => x.id === row.dataset.id), t = todos[i]; if (!t) return;
  if (b.dataset.a === 'chk') { t.done = !t.done; t.dn = t.done ? Date.now() : null; tdKeep.add(t.id); }
  else if (b.dataset.a === 'del') { todos.splice(i, 1); tdUndo = { t, i }; tdToast('Silindi', true); }
  else if (b.dataset.a === 'edit') { tdEdit = t.id; $('#tdText').value = t.t; $('#tdWho').value = t.who || ''; tdO = { kind: t.kind || '', ph: t.ph || '', when: t.when || '' }; tdOpts(); $('#tdText').focus(); scrollTo({ top: 0, behavior: 'smooth' }); }
  tdSave(); renderTodo();
};
$('#tdClear').onclick = () => { const n = todos.filter(t => t.done).length; if (n && confirm(n + ' yapılan iş silinsin mi?')) { todos = todos.filter(t => !t.done); tdSave(); renderTodo(); } };
$('#tdSeg').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  [...$('#tdSeg').children].forEach(x => x.classList.toggle('on', x === b));
  $('#tdWrap').hidden = b.dataset.s !== 'td'; $('#crmWrap').hidden = b.dataset.s !== 'cu'; $('#grWrap').hidden = b.dataset.s !== 'gr';
  tdKeep.clear(); if (b.dataset.s === 'cu') renderCrm(); else if (b.dataset.s === 'gr') renderGr(); else renderTodo();
};
renderTodo();

// ---------- kendi takvimimiz: tarayıcının beyaz takvimi yerine uygulamanın temasında ----------
const DP_AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'], DP_GUN = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
function dpOpen(inp) {
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = iso(new Date()), sel = inp.value, v = sel ? new Date(sel + 'T00:00:00') : new Date(); v.setDate(1);
  const el = document.createElement('div'); el.className = 'dp'; document.body.appendChild(el);
  const key = e => { if (e.key === 'Escape') close(); };
  const close = () => { el.remove(); document.removeEventListener('keydown', key); };
  const set = val => { inp.value = val; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); close(); };
  const chev = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  function draw() {
    const y = v.getFullYear(), m = v.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
    let cells = '<span></span>'.repeat(first);
    for (let d = 1; d <= n; d++) { const s = iso(new Date(y, m, d)); cells += `<button type="button" data-day="${s}" class="${s === sel ? 'on' : ''}${s === today ? ' now' : ''}">${d}</button>`; }
    el.innerHTML = `<div class="dp-box" role="dialog" aria-label="Tarih seç"><div class="dp-head"><button type="button" data-nav="-1" aria-label="Önceki ay">${chev('M15 5l-7 7 7 7')}</button><b>${DP_AY[m]} ${y}</b><button type="button" data-nav="1" aria-label="Sonraki ay">${chev('M9 5l7 7-7 7')}</button></div>` +
      `<div class="dp-gun">${DP_GUN.map(g => `<span>${g}</span>`).join('')}</div><div class="dp-grid">${cells}</div>` +
      `<div class="dp-foot"><button type="button" data-act="clear">Temizle</button><button type="button" data-act="today">Bugün</button><button type="button" data-act="close">Kapat</button></div></div>`;
  }
  el.onclick = e => {
    if (e.target === el) return close();
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.day) set(b.dataset.day);
    else if (b.dataset.nav) { v.setMonth(v.getMonth() + +b.dataset.nav); draw(); }
    else if (b.dataset.act === 'clear') set('');
    else if (b.dataset.act === 'today') set(today);
    else close();
  };
  document.addEventListener('keydown', key); draw();
}
document.addEventListener('click', e => { const i = e.target.closest && e.target.closest('input[type=date]'); if (i) { e.preventDefault(); i.readOnly = true; dpOpen(i); } }, true);
document.addEventListener('keydown', e => { const i = e.target.closest && e.target.closest('input[type=date]'); if (i && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); dpOpen(i); } }, true);

// ---------- haftalık rapor: görüşmeleri gir (anlık ya da haftalık), her hafta Excel'e dök ----------
const grSave = () => store.set('gr1', gr);
const AYK = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const GR_TUR = [['Telefon', 'Telefon'], ['WhatsApp', 'WhatsApp'], ['Showroom', 'Showroom'], ['Walk-in', 'Walk-in']];
function grIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function grDate(s) { return new Date(s + 'T00:00:00'); }
function grAdd(s, n) { const d = grDate(s); d.setDate(d.getDate() + n); return grIso(d); }
function grMon(s) { const d = grDate(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return grIso(d); }
const grWeekLbl = m => { const a = grDate(m), b = grDate(grAdd(m, 6)); return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${DP_AY[b.getMonth()]} ${b.getFullYear()}` : `${a.getDate()} ${AYK[a.getMonth()]} – ${b.getDate()} ${AYK[b.getMonth()]} ${b.getFullYear()}`; };
const grShort = m => { const a = grDate(m), b = grDate(grAdd(m, 6)); return a.getMonth() === b.getMonth() ? `${a.getDate()}-${b.getDate()} ${AYK[b.getMonth()]}` : `${a.getDate()} ${AYK[a.getMonth()]}-${b.getDate()} ${AYK[b.getMonth()]}`; };
function grInWeek(x, m) { return x.tarih >= m && x.tarih <= grAdd(m, 6); }
function grSort(a, b) { return (a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : (b.u || 0) - (a.u || 0)); }
grWeek = grMon(crmDay(0));
const grPre = c => ({ cid: c.id, ad: c.ad, sirket: c.sirket || '', tel: c.tel || '', kaynak: c.kaynak || '', ph: c.ph || '' });
function grLink() { // kaydı olup müşterisi olmayan görüşmelere müşteri açar (Excel aktarımı, eski kayıtlar)
  let ch = false;
  for (const x of gr) {
    if (x.cid) continue;
    let c = crm.find(m => trl(m.ad) === trl(x.ad));
    if (!c) { c = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ad: x.ad, tel: x.tel || '', tur: 'alici', ilgi: 'her', durum: 'yeni', takip: '', arac: [], oto: {}, not: '', t: Date.now(), u: Date.now() }; crm.unshift(c); }
    for (const f of ['sirket', 'kaynak', 'ph']) if (!c[f] && x[f]) c[f] = x[f];
    if (!c.tel && x.tel) c.tel = x.tel;
    x.cid = c.id; ch = true;
  }
  if (ch) { grSave(); crmSave(); }
}

const gxHas = (w, k) => (gx[w] || []).includes(k), gxSave = () => store.set('gx1', gx);
const grNote = x => { const c = crm.find(z => z.id === x.cid) || crm.find(z => trl(z.ad) === trl(x.ad)); return (c && c.not || '').trim(); }; // müşteri kartındaki not
function grSet(week) { // haftanın raporu: o haftaki görüşmeler + aktif görüşülenler (çıkarılanlar hariç)
  const all = gr.filter(x => grInWeek(x, week)), inW = new Set(all.map(x => x.cid).filter(Boolean)), nm = new Set(all.map(x => trl(x.ad)));
  const ent = all.filter(x => !gxHas(week, 'e:' + x.id)).sort(grSort);
  const actAll = crm.filter(x => crmAktif(x) && !inW.has(x.id) && !nm.has(trl(x.ad)));
  const act = actAll.filter(x => !gxHas(week, 'a:' + x.id)).sort((p, q2) => (crmLast(q2) || '').localeCompare(crmLast(p) || ''));
  return { ent, act, out: (gx[week] || []).length };
}
function renderGr() {
  const S = grSet(grWeek), wk = S.ent, kisi = new Set([...wk.map(x => trl(x.ad)), ...S.act.map(x => trl(x.ad))]).size, bu = grWeek === grMon(crmDay(0));
  $('#grWeekLbl').textContent = grWeekLbl(grWeek) + (bu ? ' · bu hafta' : '');
  $('#grStat').textContent = wk.length || S.act.length ? `${wk.length} görüşme · ${S.act.length} devam eden · ${kisi} kişi` : '';
  $('#grXl').textContent = 'Excel indir';
  $('#grList').innerHTML = wk.map(x => {
    const d = grDate(x.tarih), sub = [x.sirket, x.tur, x.ph ? (x.ph === 'sirket' ? 'Şirket tel' : 'Şahsi tel') : '', x.tel].filter(Boolean).map(esc).join(' · ');
    return `<div class="gr-item" data-id="${esc(x.id)}" role="button" tabindex="0"><div class="gr-day"><b>${d.getDate()}</b><span>${DP_GUN[(d.getDay() + 6) % 7]}</span></div>` +
      `<div class="gr-body"><b>${esc(x.ad)}</b>${sub ? `<span class="gr-sub">${sub}</span>` : ''}${x.durum || grNote(x) ? `<span class="gr-dur">${esc(x.durum || grNote(x))}</span>` : ''}</div><button type="button" class="gr-out" data-gx="e:${esc(x.id)}">Rapordan çıkar</button></div>`;
  }).join('') + S.act.map(x => { const l = crmLast(x), d = l ? grDate(l) : null, sub = [x.sirket, x.tel].filter(Boolean).map(esc).join(' · ');
    return `<div class="gr-item" data-ga="${esc(x.id)}" role="button" tabindex="0"><div class="gr-day"><b>${d ? d.getDate() : '·'}</b><span>${d ? DP_GUN[(d.getDay() + 6) % 7] : ''}</span></div>` +
      `<div class="gr-body"><b>${esc(x.ad)}</b><span class="gr-sub">${sub ? sub + ' · ' : ''}Devam ediyor${l ? ' · son görüşme ' + l.slice(8) + '.' + l.slice(5, 7) : ''}</span>${grNote(x) ? `<span class="gr-dur">${esc(grNote(x))}</span>` : ''}</div><button type="button" class="gr-out" data-gx="a:${esc(x.id)}">Rapordan çıkar</button></div>`; }).join('') || `<p class="td-empty">Bu hafta görüşme yok. Müşteriler sekmesinde bir müşterinin kartındaki "+ Görüşme notu" düğmesine bas; rapor oradan dolar.</p>`;
  $('#grAct').innerHTML = `<button type="button" class="gr-pick" data-gp="1">+ Müşterilerimden seç (aktif görüşülenler)</button>` + (!S.act.length && !crm.some(crmAktif) ? '<p class="gr-hint">Henüz aktif görüşülen işaretli müşteri yok. Yukarıdaki düğmeyle seç; seçtiklerin her hafta rapora kendiliğinden girer.</p>' : '') + (S.out ? `<p class="gr-undo">${S.out} kişi rapordan çıkarıldı · <button type="button" data-gu="1">Geri al</button></p>` : '');
  $('#grNames').innerHTML = [...new Set(gr.map(x => x.ad))].map(n => `<option value="${esc(n)}">`).join('');
  $('#grSrc').innerHTML = [...new Set(['Yeniköy Motors', 'Sahibinden.com', 'Ortak arkadaş', 'Aile dostu', ...gr.map(x => x.kaynak).filter(Boolean)])].map(n => `<option value="${esc(n)}">`).join('');
}
function grOpen(id, pre) {
  const cur = id && gr.find(x => x.id === id);
  const d = cur ? { ...cur } : { id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ad: '', sirket: '', tel: '', tarih: crmDay(0), tur: 'Telefon', kaynak: '', durum: '', ph: '', u: 0, ...(pre || {}) };
  if (!d.kaynak) d.kaynak = 'Yeniköy Motors';
  const sh = $('#grSheet'), seg = (g, list, v) => `<div class="crm-seg" data-g="${g}">${list.map(([k, l]) => `<button type="button" data-v="${k}"${v === k ? ' class="on"' : ''}>${l}</button>`).join('')}</div>`;
  sh.innerHTML = `<div class="crm-box" role="dialog" aria-modal="true" aria-label="Görüşme"><header><h2>${cur ? 'Görüşme' : 'Yeni görüşme'}</h2><button type="button" class="crm-x" data-a="x" aria-label="Kapat">×</button></header>
    <div class="crm-body">
      <label class="crm-f">İsim soyisim<input data-d="ad" value="${esc(d.ad)}" autocomplete="off"${d.cid ? ' readonly' : ''}></label>
      <div class="crm-row"><label class="crm-f">Şirket<input data-d="sirket" value="${esc(d.sirket)}" autocomplete="off"></label><label class="crm-f">Telefon<input data-d="tel" type="tel" inputmode="tel" value="${esc(d.tel)}" autocomplete="off"></label></div>
      <div class="crm-lbl">Görüşme tarihi</div>
      <div class="crm-row2"><input type="date" data-d="tarih" value="${esc(d.tarih)}" aria-label="Görüşme tarihi"><div class="crm-quick"><button type="button" data-q="0">Bugün</button><button type="button" data-q="-1">Dün</button></div></div>
      <div class="crm-lbl">Kontak türü</div>${seg('tur', GR_TUR, d.tur)}
      <div class="crm-lbl">Hangi telefondan <span class="crm-opt">isteğe bağlı</span></div>${seg('ph', [['sirket', 'Şirket telefonu'], ['sahsi', 'Şahsi telefon']], d.ph)}
      <label class="crm-f">Tanışılıyor olan kontak / firma<input data-d="kaynak" list="grSrc" value="${esc(d.kaynak)}" autocomplete="off"></label>
      <label class="crm-f">Durum: ne konuşuldu?<textarea data-d="durum" rows="4" placeholder="Ne konuştunuz, ne bekliyor, sıradaki adım…">${esc(d.durum)}</textarea></label>
    </div>
    <footer>${cur ? '<button type="button" class="crm-del" data-a="del">Sil</button>' : ''}<button type="button" data-a="x">Vazgeç</button><button type="button" class="crm-ok" data-a="ok">Kaydet</button></footer></div>`;
  sh.hidden = false; document.body.classList.add('crm-lock');
  const $s = s => sh.querySelector(s);
  const key = e => { if (e.key === 'Escape' && !document.querySelector('.dp')) close(); };
  const close = () => { sh.hidden = true; sh.innerHTML = ''; document.body.classList.remove('crm-lock'); document.removeEventListener('keydown', key); };
  document.addEventListener('keydown', key);
  const fill = () => { // bilinen kişiyi yazınca eksik alanlar kendiliğinden dolar
    const k = trl(d.ad.trim()), p = k && [...gr].sort(grSort).find(x => trl(x.ad) === k && x.id !== d.id), c = k && crm.find(x => trl(x.ad) === k);
    const src = p || (c && { sirket: '', tel: c.tel || '', kaynak: '', ph: c.ph || '' }); if (!src) return;
    for (const f of ['sirket', 'tel', 'kaynak', 'ph']) if (!d[f] && src[f] || (f === 'kaynak' && d.kaynak === 'Yeniköy Motors' && src.kaynak)) { d[f] = src[f]; const i = $s(`[data-d="${f}"]`); if (i) i.value = d[f]; }
    const sg = $s('[data-g="ph"]'); sg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === d.ph));
  };
  sh.oninput = e => { const t = e.target; if (t.dataset.d) d[t.dataset.d] = t.value; if (t.dataset.d === 'ad') fill(); };
  sh.onchange = e => { if (e.target.dataset.d === 'ad') fill(); };
  sh.onclick = e => {
    const t = e.target.closest('button');
    if (e.target === sh) return close();
    if (!t) return;
    if (t.dataset.a === 'x') return close();
    if (t.dataset.a === 'del') { if (confirm('Bu görüşme silinsin mi?')) { gr = gr.filter(x => x.id !== d.id); grSave(); renderGr(); renderCrm(); document.dispatchEvent(new Event('grchange')); close(); } return; }
    if (t.dataset.a === 'ok') {
      d.ad = d.ad.trim(); if (!d.ad) { $s('[data-d="ad"]').focus(); return; }
      if (!d.tarih) d.tarih = crmDay(0);
      d.u = Date.now(); gr = [d, ...gr.filter(x => x.id !== d.id)]; grSave(); grWeek = grMon(d.tarih);
      const cu = crm.find(m => m.id === d.cid); // müşteri kartı da güncellenir; 'görüşme notu bekliyor' işareti kalkar
      if (cu) { for (const f of ['sirket', 'kaynak', 'ph']) if (!cu[f] && d[f]) cu[f] = d[f]; if (!cu.tel && d.tel) cu.tel = d.tel; cu.u = Date.now(); crmSave(); }
      if (grPend[d.cid]) { delete grPend[d.cid]; store.set('pn1', grPend); }
      renderGr(); renderCrm(); document.dispatchEvent(new Event('grchange')); close(); return;
    }
    if (t.dataset.q != null) { d.tarih = crmDay(+t.dataset.q); $s('[data-d="tarih"]').value = d.tarih; return; }
    const g = t.parentNode.dataset.g;
    if (g === 'ph') { d.ph = d.ph === t.dataset.v ? '' : t.dataset.v; [...t.parentNode.children].forEach(b => b.classList.toggle('on', b.dataset.v === d.ph)); return; }
    if (g && t.dataset.v != null) { d[g] = t.dataset.v; [...t.parentNode.children].forEach(b => b.classList.toggle('on', b === t)); }
  };
  setTimeout(() => { if (!cur) $s('[data-d="ad"]').focus(); }, 60);
}
$('#grPrev').onclick = () => { grWeek = grAdd(grWeek, -7); renderGr(); };
$('#grNext').onclick = () => { grWeek = grAdd(grWeek, 7); renderGr(); };
$('#grWeekLbl').onclick = () => { grWeek = grMon(crmDay(0)); renderGr(); };
$('#grList').onclick = e => { const o = e.target.closest('[data-gx]'); if (o) { (gx[grWeek] = gx[grWeek] || []).push(o.dataset.gx); gxSave(); renderGr(); return; } const r = e.target.closest('.gr-item'); if (!r) return; if (r.dataset.ga) { const c = crm.find(x => x.id === r.dataset.ga); if (c) grOpen(null, { ...grPre(c), tarih: grWeek === grMon(crmDay(0)) ? crmDay(0) : grWeek }); return; } grOpen(r.dataset.id); };
function grPick() { // rapora kendiliğinden girecek 'aktif görüşülen' müşterileri listeden seç
  const sh = $('#grSheet');
  const draw = () => {
    const list = [...crm].sort((p, q2) => (crmAktif(q2) - crmAktif(p)) || (crmLast(q2) || '').localeCompare(crmLast(p) || '') || (q2.u || 0) - (p.u || 0));
    sh.innerHTML = `<div class="crm-box" role="dialog" aria-modal="true" aria-label="Aktif görüşülenler"><header><h2>Aktif görüşülenler</h2><button type="button" class="crm-x" data-a="x" aria-label="Kapat">×</button></header><div class="crm-body"><p class="gr-hint">Dokununca aktif olur, tekrar dokununca kalkar. Aktif olanlar her hafta rapora girer.</p>` +
      (list.map(x => { const on = crmAktif(x), l = crmLast(x); return `<button type="button" class="gr-pk${on ? ' on' : ''}" data-pk="${esc(x.id)}" aria-pressed="${on}"><span class="gr-body"><b>${esc(x.ad || 'İsimsiz')}</b><span class="gr-sub">${esc([x.sirket, l ? 'Son görüşme ' + l.slice(8) + '.' + l.slice(5, 7) : ''].filter(Boolean).join(' · '))}</span></span><i>${on ? '✓ Aktif' : 'Aktif yap'}</i></button>`; }).join('') || '<p class="td-empty">Henüz müşteri yok.</p>') + '</div><footer><button type="button" class="crm-ok" data-a="x">Bitti</button></footer></div>';
  };
  const close = () => { sh.hidden = true; sh.innerHTML = ''; document.body.classList.remove('crm-lock'); renderGr(); renderCrm(); };
  draw(); sh.hidden = false; document.body.classList.add('crm-lock');
  sh.onclick = e => {
    if (e.target === sh) return close();
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.a === 'x') return close();
    if (t.dataset.pk) { const m = crm.find(z => z.id === t.dataset.pk); if (m) { m.akt = crmAktif(m) ? '0' : '1'; m.u = Date.now(); crmSave(); const y = sh.querySelector('.crm-body').scrollTop; draw(); sh.querySelector('.crm-body').scrollTop = y; } }
  };
}
$('#grAct').onclick = e => { if (e.target.closest('[data-gp]')) { grPick(); return; } if (e.target.closest('[data-gu]')) { delete gx[grWeek]; gxSave(); renderGr(); return; } const o = e.target.closest('[data-gx]'); if (o) { (gx[grWeek] = gx[grWeek] || []).push(o.dataset.gx); gxSave(); renderGr(); return; } const b = e.target.closest('[data-ga]'); if (!b) return; const c = crm.find(x => x.id === b.dataset.ga); if (c) grOpen(null, { ...grPre(c), tarih: grWeek === grMon(crmDay(0)) ? crmDay(0) : grWeek }); };
$('#grList').onkeydown = e => { const r = e.target.closest('.gr-item'); if (r && e.target === r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); r.click(); } };

// Excel: 1) seçili haftanın raporu  2) tüm liste (kişi başına son görüşme). Başlıklar eski görüşme listesiyle aynı.
function xlsxBook(sheets) {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', ex = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = i => String.fromCharCode(65 + i);
  const cell = (c, ref) => { if (c == null || typeof c !== 'object') c = { v: c }; const s = c.s || 0; return c.v === '' || c.v == null ? `<c r="${ref}" s="${s}"/>` : typeof c.v === 'number' ? `<c r="${ref}" s="${s}"><v>${c.v}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${ex(c.v)}</t></is></c>`; };
  const sheetXml = sh => X + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    `<sheetViews><sheetView workbookViewId="0" showGridLines="0"${sh.first ? ' tabSelected="1"' : ''}>${sh.freeze ? `<pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>` +
    `<cols>${sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>` +
    sh.rows.map((r, ri) => `<row r="${ri + 1}"${r.ht ? ` ht="${r.ht}" customHeight="1"` : ''}>${r.c.map((c, ci) => cell(c, col(ci) + (ri + 1))).join('')}</row>`).join('') + '</sheetData>' +
    (sh.filter ? `<autoFilter ref="${sh.filter}"/>` : '') + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  const bd = '<border><left style="thin"><color rgb="FFD0D3D8"/></left><right style="thin"><color rgb="FFD0D3D8"/></right><top style="thin"><color rgb="FFD0D3D8"/></top><bottom style="thin"><color rgb="FFD0D3D8"/></bottom><diagonal/></border>';
  const xf = (font, fill, border, fmt, h, v, wrap) => `<xf numFmtId="${fmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="${h}" vertical="${v}"${wrap ? ' wrapText="1"' : ''}/></xf>`;
  const styles = X + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/></numFmts>' +
    '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF5F646B"/><name val="Calibri"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF22262B"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' + bd + '</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="7">' + xf(0, 0, 0, 0, 'left', 'center') + xf(1, 2, 1, 0, 'center', 'center', 1) + xf(0, 0, 1, 0, 'left', 'top', 1) + xf(0, 0, 1, 164, 'center', 'top') + xf(0, 0, 1, 0, 'center', 'top', 1) + xf(2, 0, 0, 0, 'left', 'center') + xf(3, 0, 0, 0, 'left', 'center') + '</cellXfs></styleSheet>';
  const files = {
    '[Content_Types].xml': X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>',
    '_rels/.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': X + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => `<sheet name="${ex(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': styles };
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml({ ...s, first: i === 0 }); });
  return zipBlob(files);
}
function grExcel() {
  const H = ['No', 'İsim Soyisim', 'Şirket', 'İlk Görüşme Tarihi', 'Son Görüşülen Tarih', 'Kontak Türü', 'Tanışılıyor Olan Kontak - Firma İsmi', 'Durum', 'Telefon'];
  const serial = s => { const d = grDate(s); return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5); };
  const phl = p => p === 'sirket' ? 'Şirket telefonu' : p === 'sahsi' ? 'Şahsi telefon' : '';
  const firstOf = x => { const c = crm.find(z => z.id === x.cid); return [c && c.ilk, ...gr.filter(g => g.cid ? g.cid === x.cid : trl(g.ad) === trl(x.ad)).map(g => g.tarih)].filter(Boolean).sort()[0] || ''; };
  const lastOf = x => { const c = crm.find(z => z.id === x.cid); return x.last || x.tarih; };
  const line = (x, n) => ({ c: [{ v: n, s: 4 }, { v: x.ad, s: 2 }, { v: x.sirket || '', s: 2 }, { v: firstOf(x) ? serial(firstOf(x)) : '', s: 3 }, { v: lastOf(x) ? serial(lastOf(x)) : '', s: 3 }, { v: x.tur || '', s: 4 }, { v: x.kaynak || '', s: 2 }, { v: x.durum || '', s: 2 }, { v: x.tel || '', s: 4 }] });
  const head = { ht: 34, c: H.map(h => ({ v: h, s: 1 })) }, cols = [6, 28, 24, 18, 18, 14, 30, 64, 18];
  const S = grSet(grWeek), lastDurum = c => (gr.filter(g => g.cid === c.id).sort(grSort)[0] || {}).durum || '';
  const wk = [...S.ent.slice().sort((a, b) => (a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : (a.u || 0) - (b.u || 0))), ...S.act.map(c => ({ cid: c.id, ad: c.ad, sirket: c.sirket || '', tarih: '', last: crmLast(c), tur: '', kaynak: c.kaynak || '', durum: (c.not || '').trim() || lastDurum(c) || 'Görüşmeler devam ediyor', tel: c.tel || '' }))].map(x => (x.durum ? x : { ...x, durum: grNote(x) }));
  const kisi = new Set(wk.map(x => trl(x.ad))).size;
  const s1 = { name: 'Hafta ' + grShort(grWeek), cols, freeze: 4, filter: `A4:I${3 + wk.length}`, rows: [
    { ht: 28, c: [{ v: 'Haftalık görüşme raporu · ' + grWeekLbl(grWeek), s: 5 }] },
    { c: [{ v: `Sarp Güleray · ${S.ent.length} görüşme · ${S.act.length} devam eden · ${kisi} kişi`, s: 6 }] }, { c: [] }, head, ...wk.map((x, i) => line(x, i + 1))] };
  const by = new Map(); [...gr].sort(grSort).forEach(x => { const k = trl(x.ad); if (!by.has(k)) by.set(k, { ...x, n: 0 }); by.get(k).n++; });
  const all = [...by.values()].map(x => { const c = crm.find(z => z.id === x.cid); return c && c.son && c.son > x.tarih ? { ...x, last: c.son } : x; });
  const s2 = { name: 'Tüm liste', cols, freeze: 1, filter: `A1:I${1 + all.length}`, rows: [head, ...all.map((x, i) => line(x, i + 1))] };
  const a = document.createElement('a'); a.href = URL.createObjectURL(xlsxBook([s1, s2])); a.download = 'gorusme-raporu-' + grWeek + '.xlsx';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$('#grXl').onclick = () => { if (!gr.length) { alert('Henüz görüşme girilmemiş.'); return; } grExcel(); };
// Excel'den içe aktar: eski görüşme listesi (İsim Soyisim / Şirket / Tarih / Kontak Türü / Kaynak / Durum / Telefon). Dosya tarayıcıdan çıkmaz.
async function xlsxOku(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), td = new TextDecoder(), files = {};
  let e = buf.length - 22; while (e > 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const m = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = td.decode(buf.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    const ln = dv.getUint16(off + 26, true), lx = dv.getUint16(off + 28, true);
    files[name] = { m, d: buf.subarray(off + 30 + ln + lx, off + 30 + ln + lx + cs) };
  }
  const get = async nm => { const f = files[nm]; if (!f) return ''; if (f.m === 0) return td.decode(f.d); return td.decode(await new Response(new Blob([f.d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); };
  const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, c) => String.fromCharCode(+c)).replace(/&amp;/g, '&');
  const colN = r => { let c = 0; for (const ch of r.replace(/[0-9]/g, '')) c = c * 26 + ch.charCodeAt(0) - 64; return c - 1; };
  const ss = [...(await get('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => dec([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  const wb = await get('xl/workbook.xml'), rels = await get('xl/_rels/workbook.xml.rels'), out = [];
  for (const m of wb.matchAll(/<sheet [^>]*?name="([^"]*)"[^>]*?r:id="([^"]*)"/g)) {
    const tg = (rels.match(new RegExp('<Relationship [^>]*?Id="' + m[2] + '"[^>]*?Target="([^"]*)"')) || rels.match(new RegExp('<Relationship [^>]*?Target="([^"]*)"[^>]*?Id="' + m[2] + '"')) || [])[1];
    const x = await get('xl/' + String(tg).replace(/^\/?(xl\/)?/, '')), rows = [];
    for (const r of x.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];
      for (const c of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = (c[1].match(/r="([A-Z]+[0-9]+)"/) || [])[1], t = (c[1].match(/t="([^"]*)"/) || [])[1], v = ((c[2] || '').match(/<v>([\s\S]*?)<\/v>/) || [])[1], is = ((c[2] || '').match(/<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>/) || [])[1];
        if (ref) cells[colN(ref)] = t === 's' ? ss[+v] : t === 'inlineStr' ? dec(is || '') : v === undefined ? '' : dec(v);
      }
      rows.push(Array.from(cells, v => v == null ? '' : String(v).trim()));
    }
    out.push({ ad: dec(m[1]), rows });
  }
  return out;
}
$('#crmImp').onclick = () => $('#crmFile').click();
$('#crmFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const sheets = await xlsxOku(f), norm = s => trl(s).replace(/[^a-z0-9]/g, '');
    const find = sh => sh.rows.findIndex(r => r.some(c => norm(c) === 'isimsoyisim'));
    const ok = sheets.filter(sh => find(sh) >= 0), sh = ok.find(s => trl(s.ad) === 'sarp') || ok[0];
    if (!sh) { alert('Bu dosyada "İsim Soyisim" başlıklı bir görüşme listesi bulamadım.'); return; }
    const hi = find(sh), H = sh.rows[hi].map(norm), ix = (...k) => H.findIndex(h => k.some(x => h.startsWith(x)));
    const C = { ad: ix('isimsoyisim'), sirket: ix('sirket'), tarih: ix('songorusulentarih', 'tarih'), tur: ix('kontakturu'), kaynak: ix('tanisiliyorolan', 'tanisilan'), durum: ix('durum'), tel: ix('telefon') };
    const iso = v => { const s = String(v).trim(); if (/^\d{5}$/.test(s)) return grIso(new Date(Date.UTC(1899, 11, 30) + +s * 864e5 + 12 * 36e5)).replace(/^/, ''); const m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
    const rows = [];
    for (const r of sh.rows.slice(hi + 1)) {
      const g = k => (C[k] >= 0 ? r[C[k]] || '' : '').trim(), ad = g('ad'); if (!ad) continue;
      let tel = g('tel'); if (/^[1-9]\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}$/.test(tel)) tel = '0' + tel;
      const t = iso(g('tarih')); const tarih = t ? grIso(new Date(t + 'T12:00:00')) : crmDay(0);
      rows.push({ ad, sirket: g('sirket'), tel, tarih, tur: g('tur') || 'Telefon', kaynak: g('kaynak'), durum: g('durum'), ph: '' });
    }
    const have = new Set(gr.map(x => trl(x.ad) + '|' + x.tarih)), fresh = rows.filter(x => !have.has(trl(x.ad) + '|' + x.tarih));
    if (!fresh.length) { alert(rows.length ? 'Bu listedeki ' + rows.length + ' görüşme zaten ekli.' : 'Aktarılacak satır bulamadım.'); return; }
    if (!confirm(`"${sh.ad}" sayfasından ${fresh.length} görüşme eklensin mi?${rows.length > fresh.length ? '\n(' + (rows.length - fresh.length) + ' tanesi zaten ekli, atlanacak.)' : ''}`)) return;
    const u = Date.now(); gr = [...fresh.map((x, i) => ({ ...x, id: 'g' + (u + i).toString(36) + Math.random().toString(36).slice(2, 5), u: u + i })), ...gr]; grSave(); grLink();
    grWeek = grMon(fresh.map(x => x.tarih).sort().pop()); renderGr(); renderCrm();
    alert(fresh.length + ' görüşme eklendi; kişiler Müşteriler listesine de işlendi.');
  } catch (err) { alert('Dosya okunamadı: ' + (err && err.message || err)); }
};

grLink(); renderGr();

document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#crm').classList.contains('on')) renderCrm(); }); // aradıktan dönünce hatırlatma tazelenir

// son açık sekmeyi geri aç (tüm bölümler tanımlandıktan sonra olmalı)
const t0 = store.get('tab', 'plan');
if (t0 !== 'plan') document.querySelector(`.tabs [data-tab="${t0}"]`)?.click();

window.YK = { tile, silKind };
})();
