(() => {
const $ = (s, r = document) => r.querySelector(s);
const byId = Object.fromEntries(CARS.map(c => [c.id, c]));
const LS = 'yk-showroom-v1';
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(LS + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch {} }
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const fmt = n => n.toLocaleString('tr-TR');
const money = c => c.priceNum ? fmt(c.priceNum) + ' ' + (c.cur === 'EUR' ? '€' : c.cur || 'TL') : 'Fiyat yok';
const kStatus = c => c.status === 'KONSİNYE';
const title = c => `${c.brand} ${c.model}`;
const isShow = c => c.loc === 'İstanbul / Showroom';
const isIzm = c => /izmir showroom|yenikoy showroom/i.test((c.loc || '').replace(/İ/g, 'I').replace(/ı/g, 'i'));
const cutoutSrc = c => c.cutout ? `img/${c.cutout}.png` : '';
const photoOf = c => c.photo || cutoutSrc(c);
const imgTag = (src, cls = '') => src ? `<img ${cls ? `class="${cls}" ` : ''}src="${esc(src)}" alt="" loading="lazy" draggable="false" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'nophoto',textContent:'Foto yok'}))">` : '<span class="nophoto">Foto yok</span>';

// ---------- plan: 3 bölge, her bölgede sabit sayıda slot ----------
let layout = loadLayout();
function loadLayout() {
  const saved = store.get('layout3', null);
  const valid = new Set(CARS.map(c => c.id)), used = new Set();
  return ZONES.map((z, zi) => {
    const src = saved && saved[zi] ? saved[zi].slots : z.slots;
    const slots = z.slots.map((_, i) => { const id = src[i]; if (id && valid.has(id) && !used.has(id)) { used.add(id); return id; } return null; });
    return { id: z.id, slots };
  });
}
const saveLayout = () => store.set('layout3', layout);
// her slotun açısı (derece): showroomda araçlar yamuk durur; açı araca değil yere bağlı
let rots = store.get('rot1', {});
const rotOf = (z, s) => +rots[z + ':' + s] || 0;
function setRot(z, s, d) { d = ((Math.round(d) % 360) + 360) % 360; if (d > 180) d -= 360; if (d) rots[z + ':' + s] = d; else delete rots[z + ':' + s]; store.set('rot1', rots); renderPlan(); }
const placed = () => new Set(layout.flatMap(z => z.slots).filter(Boolean));
const planOrder = () => layout.flatMap(z => z.slots).filter(Boolean);
function findSlot(id) { for (let z = 0; z < layout.length; z++) { const i = layout[z].slots.indexOf(id); if (i >= 0) return [z, i]; } return null; }

// Showroom'daki gerçek yerler: sıra etiketleri (orta bölge 3 sıra x 7) ve işaretler.
const SIRALAR = ['ÖN SIRA · giriş kapısı & resepsiyon tarafı', 'ORTA SIRA', 'ARKA SIRA · cam cepheli arka duvar'];
const MARK = { orta: { top: 'Giriş kapısı · Resepsiyon', bottom: 'Arka duvar' } };
function renderPlan() {
  const floor = $('#floor'); floor.innerHTML = '';
  layout.forEach((zl, zi) => {
    const z = ZONES[zi];
    const el = document.createElement('div'); el.className = 'zone ' + z.id;
    const n = zl.slots.filter(Boolean).length;
    el.innerHTML = `<h3>${esc(z.name)} <span>${n}/${zl.slots.length}</span></h3><div class="slots" style="grid-template-columns:repeat(${z.cols},minmax(0,1fr))"></div>`;
    const wrap = $('.slots', el);
    zl.slots.forEach((id, si) => {
      if (z.id === 'orta' && si % z.cols === 0) { const l = document.createElement('div'); l.className = 'rowlbl'; l.textContent = SIRALAR[si / z.cols] || ''; wrap.appendChild(l); }
      const s = document.createElement('div'); s.className = 'slot'; s.dataset.z = zi; s.dataset.s = si;
      if (id) { const t = tile(byId[id]); const r = rotOf(zi, si); if (r) t.style.setProperty('--rot', r + 'deg'); t.classList.toggle('rotd', !!r); s.appendChild(t); }
      wrap.appendChild(s);
    });
    const mk = MARK[z.id] || {};
    if (mk.top) { const m = document.createElement('div'); m.className = 'yerlbl pl-in'; m.textContent = mk.top; el.insertBefore(m, el.children[1]); }
    if (mk.bottom) { const m = document.createElement('div'); m.className = 'yerlbl pl-out'; m.textContent = mk.bottom; el.appendChild(m); }
    floor.appendChild(el);
  });
  $('#count').textContent = `${CARS.length} araç panelde · ${CARS.filter(isShow).length} showroom · ${planOrder().length} planda`;
  renderPalette();
}
function tile(c) {
  const t = document.createElement('div'); t.className = 'tile' + (c.cutout ? '' : ' photo'); t.dataset.id = c.id;
  t.innerHTML = `<span class="dot ${kStatus(c) ? 'k' : ''}"></span><div class="pic">${imgTag(photoOf(c))}</div><div class="cap"><b>${esc(c.model)}</b><i>${c.year} · ${esc(c.brand)}</i></div><div class="rot"><button data-d="-15" title="Sola çevir">↺</button><button data-d="0" title="Düzelt">⟂</button><button data-d="15" title="Sağa çevir">↻</button></div>`;
  return t;
}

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
    (!q || [c.brand, c.model, c.color, c.year, c.loc, c.no].join(' ').toLocaleLowerCase('tr').includes(q)));
}
function renderPalette() {
  const list = paletteList(), box = $('#palGrid');
  $('#palCount').textContent = `${list.length} araç`;
  box.innerHTML = list.slice(0, pal.n).map(c => `<div class="pcard" data-id="${c.id}"><span class="dot ${kStatus(c) ? 'k' : ''}"></span><div class="pic">${imgTag(photoOf(c))}</div><div class="cap"><b>${esc(c.model)}</b><i>${c.year} · ${esc(c.brand)}</i></div></div>`).join('') || '<div class="empty">Bu filtrede araç yok.</div>';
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
    const g = st.t.cloneNode(true); g.classList.add('ghost'); g.style.cssText = `width:${r.width}px;height:${r.height}px;left:0;top:0`;
    st.dx = x - r.left; st.dy = y - r.top; st.ghost = g; document.body.appendChild(g);
    st.t.classList.add('drag'); document.body.style.userSelect = 'none'; $('#plan').classList.add('dragging');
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
  }
  function cancel() { st && clearTimeout(st.timer); st = null; }
  function cleanup() {
    if (!st) return;
    st.ghost && st.ghost.remove(); st.over && st.over.classList.remove('over');
    st.t.classList.remove('drag'); document.body.style.userSelect = ''; $('#plan').classList.remove('dragging'); st = null;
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
    for (const z of bestZones(byId[id])) { const i = layout[z].slots.indexOf(null); if (i >= 0) { layout[z].slots[i] = id; ok = true; break; } }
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
function cardHTML(c) {
  const row = (k, v, w) => v ? `<div class="${w ? 'w' : ''}"><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
  const front = photoOf(c);
  const pr = c.priceNum ? `${fmt(c.priceNum)}<small>${c.cur === 'EUR' ? '€' : c.cur || 'TL'}</small>` : `<span class="nop">Fiyat girilmemiş</span>`;
  return `<div class="flip" id="flip">
    <div class="face fr"><span class="status ${kStatus(c) ? 'k' : ''}">${c.status}</span>
      <div class="pic ${c.photo ? 'ph' : ''}">${imgTag(front)}</div>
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
        ${row('Renk', c.color + (c.interior ? ' / ' + c.interior : ''), true)}${row('Konum', c.loc)}${row('Köken', c.origin)}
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
  f.addEventListener('click', () => f.classList.toggle('back'));
}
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
let sx = null;
ovStage.addEventListener('touchstart', e => sx = e.touches[0].clientX, { passive: true });
ovStage.addEventListener('touchend', e => {
  if (sx == null) return; const d = e.changedTouches[0].clientX - sx; sx = null;
  if (Math.abs(d) > 60) step(d < 0 ? 1 : -1);
});

// ---------- liste ----------
let filt = 'all';
function renderList() {
  const q = $('#q').value.trim().toLocaleLowerCase('tr'), p = placed();
  let a = [...CARS];
  if (filt === 'show') a = a.filter(isShow); else if (filt === 'izm') a = a.filter(isIzm); else if (filt !== 'all') a = a.filter(c => c.status === filt);
  if (q) a = a.filter(c => [c.brand, c.model, c.color, c.interior, c.engine, c.gearbox, c.year, c.origin, c.loc, c.no].join(' ').toLocaleLowerCase('tr').includes(q));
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

// ---------- test (flashcard) ----------
let Q = null;
function newQuiz() {
  let ids = planOrder(); if (!ids.length) ids = CARS.filter(isShow).map(c => c.id);
  ids = ids.sort(() => Math.random() - .5);
  Q = { queue: ids, total: ids.length, known: 0, miss: 0 };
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

// ---------- sekmeler / sıfırla ----------
document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  [...document.querySelectorAll('.tabs button')].forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === b.dataset.tab));
  if (b.dataset.tab === 'list') renderList();
  if (b.dataset.tab === 'quiz') newQuiz();
  store.set('tab', b.dataset.tab);
};
$('#btnReset').onclick = () => {
  if (!confirm('Plan varsayılan yerleşime dönsün mü? (PDF\'deki yerler)')) return;
  try { localStorage.removeItem(LS + 'layout3'); } catch {}
  layout = loadLayout(); renderPlan(); renderList();
};

renderPlan();
const t0 = store.get('tab', 'plan');
if (t0 !== 'plan') document.querySelector(`.tabs [data-tab="${t0}"]`)?.click();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
