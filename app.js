(() => {
const $ = (s, r = document) => r.querySelector(s);
const byId = Object.fromEntries(CARS.map(c => [c.id, c]));
const LS = 'yk-showroom-v1';
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(LS + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch {} }
};
const clone = o => JSON.parse(JSON.stringify(o));

// ---- state: slot yerleşimi ----
// Bölgeler: PDF'deki 3 bölge + panelde olup henüz yeri olmayan araçlar için "tray"
const ZL = [...ZONES, { id: 'tray', name: 'Yerleştirilmemiş araçlar', cols: 6, slots: [] }];
const TRAY = ZL.length - 1;
let layout = loadLayout();
function loadLayout() {
  const saved = store.get('layout2', null);
  const valid = new Set(CARS.map(c => c.id));
  const def = ZONES.map(z => ({ id: z.id, slots: [...z.slots] }));
  let lay = saved && saved.length === ZONES.length + 1 ? saved : [...def, { id: 'tray', slots: [] }];
  // panelden çıkan araçları temizle
  lay = lay.map(z => ({ id: z.id, slots: z.slots.map(id => (id && valid.has(id) ? id : null)) }));
  // yeri olmayan (yeni) araçları tray'e ekle
  const placed = new Set(lay.flatMap(z => z.slots).filter(Boolean));
  const tray = lay[TRAY].slots;
  CARS.filter(c => !placed.has(c.id)).forEach(c => { const i = tray.indexOf(null); i >= 0 ? (tray[i] = c.id) : tray.push(c.id); });
  const need = Math.max(6, Math.ceil((tray.filter(Boolean).length + 1) / 6) * 6);
  while (tray.length < need) tray.push(null);
  while (tray.length > need && tray[tray.length - 1] === null) tray.pop();
  return lay;
}
const saveLayout = () => store.set('layout2', layout);
const planOrder = () => layout.flatMap(z => z.slots).filter(Boolean);

const fmt = n => n.toLocaleString('tr-TR');
const money = c => c.priceNum ? fmt(c.priceNum) + ' ' + (c.cur === 'EUR' ? '€' : c.cur || 'TL') : 'Fiyat yok';
const kStatus = c => c.status === 'KONSİNYE';
const title = c => `${c.brand} ${c.model}`;
const tileImg = c => c.cutout ? `img/${c.cutout}.png` : c.photo;

// ---- plan ----
function renderPlan() {
  const floor = $('#floor'); floor.innerHTML = '';
  layout.forEach((zl, zi) => {
    const z = ZL[zi];
    const el = document.createElement('div'); el.className = 'zone ' + z.id;
    el.innerHTML = `<h3>${z.name}</h3><div class="slots" style="grid-template-columns:repeat(${z.cols},minmax(0,1fr))"></div>`;
    const wrap = $('.slots', el);
    zl.slots.forEach((id, si) => {
      const s = document.createElement('div'); s.className = 'slot'; s.dataset.z = zi; s.dataset.s = si;
      if (id) s.appendChild(tile(byId[id]));
      wrap.appendChild(s);
    });
    floor.appendChild(el);
  });
  $('#count').textContent = `${CARS.length} araç · ${CARS.filter(c => !kStatus(c)).length} stok · ${CARS.filter(kStatus).length} konsinye · panel: ${DATA_DATE.split('-').reverse().join('.')}`;
}
function tile(c) {
  const t = document.createElement('div'); t.className = 'tile' + (c.cutout ? '' : ' photo'); t.dataset.id = c.id;
  const img = tileImg(c);
  t.innerHTML = `<span class="dot ${kStatus(c) ? 'k' : ''}"></span><div class="pic">${img ? `<img src="${img}" alt="" loading="lazy" draggable="false">` : '<span class="nophoto">Foto yok</span>'}</div><div class="cap"><b>${c.model}</b><i>${c.year} · ${c.brand}</i></div>`;
  return t;
}

// ---- sürükle-bırak (fare + dokunmatik) ----
(() => {
  const floor = $('#floor');
  let st = null;
  floor.addEventListener('pointerdown', e => {
    const t = e.target.closest('.tile'); if (!t || e.button > 0) return;
    st = { t, id: t.dataset.id, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', on: false, pid: e.pointerId, timer: null };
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
  const up = e => {
    if (!st || e.pointerId !== st.pid) return;
    const was = st; clearTimeout(was.timer);
    if (was.on) { drop(e.clientX, e.clientY); }
    else if (e.type === 'pointerup') openCard(was.id);
    cleanup();
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', e => { if (st && st.on) { cleanup(); } else cancel(); });
  // sürükleme başlayınca sayfa kaymasın
  window.addEventListener('touchmove', e => { if (st && st.on) e.preventDefault(); }, { passive: false });
  floor.addEventListener('contextmenu', e => { if (st) e.preventDefault(); });

  function start(x, y) {
    st.on = true; navigator.vibrate && navigator.vibrate(12);
    const r = st.t.getBoundingClientRect();
    const g = st.t.cloneNode(true); g.classList.add('ghost'); g.style.cssText = `width:${r.width}px;height:${r.height}px;left:0;top:0`;
    st.dx = x - r.left; st.dy = y - r.top; st.ghost = g; document.body.appendChild(g);
    st.t.classList.add('drag'); document.body.style.userSelect = 'none';
    move(x, y);
  }
  function move(x, y) {
    st.ghost.style.transform = `translate(${x - st.dx}px,${y - st.dy}px) scale(1.06) rotate(-2deg)`;
    const s = slotAt(x, y);
    if (st.over !== s) { st.over && st.over.classList.remove('over'); st.over = s; s && s.classList.add('over'); }
    // kenara yaklaşınca sayfayı kaydır
    const m = 70; if (y < m + 60) scrollBy(0, -14); else if (y > innerHeight - m) scrollBy(0, 14);
  }
  function slotAt(x, y) {
    st.ghost.style.display = 'none';
    const el = document.elementFromPoint(x, y); st.ghost.style.display = '';
    return el && el.closest('.slot');
  }
  function drop(x, y) {
    const s = slotAt(x, y); if (!s) return;
    const [tz, ts] = [+s.dataset.z, +s.dataset.s];
    let fz, fs;
    layout.forEach((z, zi) => z.slots.forEach((id, si) => { if (id === st.id) { fz = zi; fs = si; } }));
    if (fz === tz && fs === ts) return;
    const other = layout[tz].slots[ts];
    layout[tz].slots[ts] = st.id; layout[fz].slots[fs] = other || null;
    saveLayout(); renderPlan();
  }
  function cancel() { clearTimeout(st && st.timer); st = null; }
  function cleanup() {
    if (!st) return;
    st.ghost && st.ghost.remove(); st.over && st.over.classList.remove('over');
    st.t.classList.remove('drag'); document.body.style.userSelect = ''; st = null;
  }
})();

// ---- flashcard ----
const ov = $('#overlay'), ovStage = $('#ovStage');
let ovList = [], ovIdx = 0;
function openCard(id, list) {
  ovList = list || planOrder(); ovIdx = Math.max(0, ovList.indexOf(id));
  ov.hidden = false; document.body.style.overflow = 'hidden'; showCard(false);
}
function closeCard() { ov.hidden = true; document.body.style.overflow = ''; }
function cardHTML(c) {
  const row = (k, v, w) => v ? `<div class="${w ? 'w' : ''}"><dt>${k}</dt><dd>${v}</dd></div>` : '';
  const front = c.photo || (c.cutout ? `img/${c.cutout}.png` : '');
  const pr = c.priceNum ? `${fmt(c.priceNum)}<small>${c.cur === 'EUR' ? '€' : c.cur || 'TL'}</small>` : `<span class="nop">Fiyat girilmemiş</span>`;
  const ev = c.fuel === 'Elektrik' || c.range;
  return `<div class="flip" id="flip">
    <div class="face fr"><span class="status ${kStatus(c) ? 'k' : ''}">${c.status}</span>
      <div class="pic ${c.photo ? 'ph' : ''}">${front ? `<img src="${front}" alt="${title(c)}">` : '<span class="nophoto">Foto yok</span>'}</div>
      <div class="ttl"><small>${c.brand} · ${c.year}</small><h2>${c.model}</h2><p>${c.color || ''}</p></div>
      <div class="tap">Çevirmek için dokun</div></div>
    <div class="face bk">
      <h2>${title(c)}</h2><div class="sub">${c.year}${c.extra ? ' · ' + c.extra : ''}</div>
      <div class="price">${pr}</div>
      <dl>
        ${row('Motor', c.engine, true)}${row('Güç', c.hp ? c.hp + ' HP' : '')}${row('Tork', c.torque ? c.torque + ' Nm' : '')}
        ${row('0-100', c.accel)}${row('Azami hız', c.top ? c.top + ' km/s' : '')}
        ${row('Çekiş', c.drive)}${row('Yakıt', c.fuel)}
        ${row('Şanzıman', c.gearbox, true)}${ev && c.range ? row('Menzil', c.range + ' km') : ''}
        ${row('Kilometre', c.km)}${row('Durum', c.status)}
        ${row('Renk', c.color + (c.interior ? ' / ' + c.interior : ''), true)}${row('Köken', c.origin, true)}
      </dl>
      ${c.note ? `<div class="note">⚠ ${c.note}</div>` : ''}
    </div></div>`;
}
function showCard(back) {
  const c = byId[ovList[ovIdx]];
  ovStage.innerHTML = cardHTML(c);
  $('#ovPos').textContent = `${ovIdx + 1} / ${ovList.length}`;
  const f = $('#flip'); if (back) f.classList.add('back');
  f.addEventListener('click', () => f.classList.toggle('back'));
}
const step = d => { ovIdx = (ovIdx + d + ovList.length) % ovList.length; showCard(false); };
$('#ovPrev').onclick = () => step(-1); $('#ovNext').onclick = () => step(1); $('#ovClose').onclick = closeCard;
document.addEventListener('keydown', e => {
  if (ov.hidden) return;
  if (e.key === 'Escape') closeCard();
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'ArrowRight') step(1);
  else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); $('#flip').classList.toggle('back'); }
});
let sx = null;
ovStage.addEventListener('touchstart', e => sx = e.touches[0].clientX, { passive: true });
ovStage.addEventListener('touchend', e => {
  if (sx == null) return; const d = e.changedTouches[0].clientX - sx; sx = null;
  if (Math.abs(d) > 60) step(d < 0 ? 1 : -1);
});

// ---- liste ----
let filt = 'all';
function renderList() {
  const q = $('#q').value.trim().toLocaleLowerCase('tr');
  let a = planOrder().map(id => byId[id]);
  if (filt !== 'all') a = a.filter(c => c.status === filt);
  if (q) a = a.filter(c => [c.brand, c.model, c.color, c.interior, c.engine, c.gearbox, c.year, c.origin, c.extra].join(' ').toLocaleLowerCase('tr').includes(q));
  const s = $('#sort').value;
  if (s === 'brand') a.sort((x, y) => title(x).localeCompare(title(y), 'tr'));
  if (s === 'year') a.sort((x, y) => y.year - x.year);
  if (s === 'hp') a.sort((x, y) => (y.hp || 0) - (x.hp || 0));
  if (s === 'price') a.sort((x, y) => y.priceNum - x.priceNum);
  const g = $('#grid');
  g.innerHTML = a.length ? a.map(c => { const im = c.photo || (c.cutout ? `img/${c.cutout}.png` : ''); return `<button class="card" data-id="${c.id}"><div class="pic ${c.photo ? 'ph' : ''}"><span class="dot ${kStatus(c) ? 'k' : ''}"></span>${im ? `<img src="${im}" alt="" loading="lazy">` : '<span class="nophoto">Foto yok</span>'}</div><div class="meta"><small>${c.brand} · ${c.year}</small><b>${c.model}</b><span>${money(c)}</span>${c.hp ? ` <small>· ${c.hp} HP</small>` : ''}</div></button>`; }).join('') : '<div class="empty">Sonuç yok.</div>';
  g.onclick = e => { const b = e.target.closest('.card'); if (b) openCard(b.dataset.id, a.map(c => c.id)); };
}
$('#q').oninput = renderList; $('#sort').onchange = renderList;
$('#chips').onclick = e => { const b = e.target.closest('button'); if (!b) return; filt = b.dataset.f; [...$('#chips').children].forEach(x => x.classList.toggle('on', x === b)); renderList(); };

// ---- test (flashcard) ----
let Q = null;
function newQuiz() {
  const ids = planOrder().sort(() => Math.random() - .5);
  Q = { queue: ids, total: ids.length, known: 0, miss: 0, back: false };
  drawQuiz();
}
function drawQuiz() {
  const st = $('#qstage'), bt = $('#qbtns');
  $('#qprog').textContent = `Kalan ${Q.queue.length}`; $('#qscore').textContent = `Bildim ${Q.known} · Tekrar ${Q.miss}`;
  if (!Q.queue.length) {
    st.innerHTML = `<div class="done"><b>Bitti 🎉</b>${Q.known} / ${Q.total} kartı bildin.</div>`;
    bt.innerHTML = `<button class="go" id="again">Yeniden başla</button>`; $('#again').onclick = newQuiz; return;
  }
  const c = byId[Q.queue[0]];
  st.innerHTML = cardHTML(c).replace('Çevirmek için dokun', 'Cevabı görmek için dokun');
  const f = $('#qstage #flip');
  // ön yüzde isim gizli: sadece fotoğraf
  $('#qstage .face.fr .ttl').innerHTML = '<small>Bu hangi araç?</small><h2>?</h2><p>Fiyat, motor, beygir…</p>';
  $('#qstage .status').remove();
  f.addEventListener('click', () => { f.classList.toggle('back'); showBtns(f.classList.contains('back')); });
  showBtns(false);
}
function showBtns(rev) {
  $('#qbtns').innerHTML = rev ? `<button class="no" id="qno">Tekrar</button><button class="yes" id="qyes">Bildim</button>` : `<button class="go" id="qrev">Cevabı göster</button>`;
  if (rev) { $('#qno').onclick = () => { Q.miss++; Q.queue.push(Q.queue.shift()); drawQuiz(); }; $('#qyes').onclick = () => { Q.known++; Q.queue.shift(); drawQuiz(); }; }
  else $('#qrev').onclick = () => { $('#qstage #flip').classList.add('back'); showBtns(true); };
}

// ---- sekmeler / sıfırla ----
document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  [...document.querySelectorAll('.tabs button')].forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === b.dataset.tab));
  if (b.dataset.tab === 'list') renderList();
  if (b.dataset.tab === 'quiz' && !Q) newQuiz();
  store.set('tab', b.dataset.tab);
};
$('#btnReset').onclick = () => {
  if (!confirm('Yerleşim PDF\'deki haline dönsün mü?')) return;
  try { localStorage.removeItem(LS + 'layout2'); } catch {}
  layout = loadLayout(); renderPlan(); renderList();
};

renderPlan();
const t0 = store.get('tab', 'plan');
if (t0 !== 'plan') document.querySelector(`.tabs [data-tab="${t0}"]`)?.click();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
