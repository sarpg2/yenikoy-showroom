// Kullanıcı girişi ve cihazlar arası eşitleme.
// Veriler cihazda kullanıcı adı + şifreden üretilen anahtarla şifrelenir; depoya sadece şifreli metin gider.
(() => {
  const SYNC_URL = ''; // Google Apps Script web uygulaması adresi; boşsa kullanıcı tuşu gizlidir
  const local = /^(localhost|127[.]0[.]0[.]1)$/.test(location.hostname);
  const URL_ = (local && localStorage.getItem('yk-sync-url')) || SYNC_URL;
  const btn = document.getElementById('btnUser');
  if (!URL_ || !btn || !window.crypto || !crypto.subtle) return;
  btn.hidden = false;

  // eşitlenen ayarlar: plan, açılar, masalar, kayıtlı showroomlar, test adı/skoru, kaynak seçimleri, tema
  const P = 'yk-showroom-v1';
  const KEYS = ['layout3', 'rot1', 'deskrot3', 'deskord', 'saves1', 'me1', 'lb1', 'psrc', 'qsrc'].map(k => P + k).concat('yk-theme');
  const ACC = 'yk-sync-acc', META = 'yk-sync-meta';

  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const val = k => localStorage.getItem(k);
  const b64 = u => { let s = ''; new Uint8Array(u).forEach(c => { s += String.fromCharCode(c); }); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hexOf = u => [...new Uint8Array(u)].map(c => c.toString(16).padStart(2, '0')).join('');
  const sha = async s => hexOf(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? new TextEncoder().encode(s) : s));

  let acc = read(ACC, null);
  let meta = read(META, { t: {}, s: {} }); // t: anahtarın son değişme zamanı, s: son bilinen değeri
  let pending = null, busy = false, lastOk = 0, failed = false;
  const saveMeta = () => write(META, meta);

  async function derive(user, pass) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode('yk-sync:' + user), iterations: 300000, hash: 'SHA-256' }, base, 512);
    return { user, key: b64(bits.slice(0, 32)), id: await sha(bits.slice(32)), u: await sha('yk-user:' + user) };
  }
  const aes = use => crypto.subtle.importKey('raw', unb64(acc.key), 'AES-GCM', false, [use]);
  async function seal(doc) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes('encrypt'), new TextEncoder().encode(JSON.stringify(doc)));
    return b64(iv) + '.' + b64(ct);
  }
  async function unseal(s) {
    const [iv, ct] = s.split('.');
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aes('decrypt'), unb64(ct))));
  }
  const get = async () => (await fetch(URL_ + '?id=' + acc.id + '&_=' + Date.now(), { cache: 'no-store' })).json();
  // text/plain: tarayıcı ön istek göndermez (Apps Script bunu karşılayamıyor)
  const post = async body => (await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })).json();

  // bu cihazda değişen ayarları işaretle
  function detect() {
    let changed = false;
    for (const k of KEYS) {
      const v = val(k);
      if (v === (meta.s[k] ?? null)) continue;
      meta.s[k] = v; meta.t[k] = Date.now(); changed = true;
      if (pending) delete pending[k]; // burada yeni değiştiren kazanır
    }
    if (changed) saveMeta();
    return changed;
  }
  const localDoc = () => Object.fromEntries(KEYS.filter(k => val(k) != null).map(k => [k, [meta.t[k] || 0, val(k)]]));

  async function cycle() {
    if (!acc || busy) return;
    busy = true;
    try {
      detect();
      const r = await get();
      if (!r.ok) throw new Error(r.err);
      const doc = await unseal(r.data);
      let push = false;
      const incoming = {};
      for (const k of KEYS) {
        const theirs = doc[k], mine = meta.t[k] || 0;
        if (theirs && theirs[0] > mine) {
          if (theirs[1] === val(k)) { meta.t[k] = theirs[0]; meta.s[k] = theirs[1]; } else incoming[k] = theirs;
        } else if (val(k) != null && mine > (theirs ? theirs[0] : 0)) push = true;
      }
      saveMeta();
      if (push) {
        const out = localDoc();
        Object.assign(out, incoming);
        const w = await post({ id: acc.id, data: await seal(out) });
        if (!w.ok) throw new Error(w.err);
      }
      pending = Object.keys(incoming).length ? incoming : null;
      lastOk = Date.now(); failed = false;
    } catch (e) { failed = true; }
    busy = false;
    apply();
    status();
  }

  // başka cihazdan gelen değişikliği uygula: kullanıcı bir işin ortasında değilken sayfa tazelenir
  const working = () => {
    const a = document.activeElement, ov = document.getElementById('overlay');
    return !!(document.querySelector('#plan.dragging, #quiz.on .qcard .qa') || (ov && !ov.hidden) || (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) || !dlg.hidden);
  };
  function commit() {
    for (const [k, [t, v]] of Object.entries(pending)) {
      if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v);
      meta.t[k] = t; meta.s[k] = v;
    }
    pending = null; saveMeta();
  }
  function apply() {
    if (!pending) return;
    const running = !!window.YK;
    if (!running) { commit(); theme(); return; }
    detect();
    if (!pending || working()) return;
    if (val('yk-showroom-pw')) { commit(); location.reload(); return; }
    if (document.querySelector('.newver')) return;
    const b = document.createElement('div'); b.className = 'newver sync';
    b.innerHTML = '<span>Diğer cihazından değişiklik var</span><button>Yenile</button>';
    b.querySelector('button').onclick = () => { if (pending) commit(); location.reload(); };
    document.body.appendChild(b);
  }
  const theme = () => { if (val('yk-theme') === 'light') document.documentElement.setAttribute('data-theme', 'light'); else document.documentElement.removeAttribute('data-theme'); };

  // ---------- giriş penceresi ----------
  const dlg = document.createElement('div');
  dlg.className = 'acc'; dlg.hidden = true;
  document.body.appendChild(dlg);
  const status = () => {
    const el = dlg.querySelector('.acc-st'); if (!el) return;
    el.textContent = failed ? 'Şu an eşitlenemiyor, internet gelince tekrar denenecek.' : lastOk ? 'Son eşitleme: ' + new Date(lastOk).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : 'Eşitleniyor…';
  };
  const close = () => { dlg.hidden = true; apply(); };
  function open() {
    dlg.innerHTML = acc
      ? `<div class="acc-box" role="dialog" aria-label="Kullanıcı"><button type="button" class="acc-x" aria-label="Kapat">×</button>
          <h2></h2><p>Bu kullanıcıyla girilen bütün cihazlar aynı planı ve kayıtları görür.</p><p class="acc-st"></p>
          <button type="button" class="acc-main" data-a="now">Şimdi eşitle</button><button type="button" data-a="out">Çıkış yap</button></div>`
      : `<form class="acc-box" role="dialog" aria-label="Kullanıcı girişi"><button type="button" class="acc-x" aria-label="Kapat">×</button>
          <h2>Giriş yap</h2><p>Aynı kullanıcıyla girdiğin cihazlar aynı planı ve kayıtları görür.</p>
          <input name="u" placeholder="Kullanıcı adı" autocomplete="username" autocapitalize="none" spellcheck="false" required minlength="3" maxlength="24">
          <input name="p" type="password" placeholder="Şifre (en az 6 karakter)" autocomplete="current-password" required minlength="6">
          <p class="acc-err" role="alert"></p>
          <button class="acc-main" value="in">Giriş yap</button><button value="new">Yeni kullanıcı oluştur</button></form>`;
    if (acc) dlg.querySelector('h2').textContent = acc.user;
    dlg.hidden = false;
    status();
    const f = dlg.querySelector('form');
    if (f) f.onsubmit = e => { e.preventDefault(); sign(f, e.submitter && e.submitter.value === 'new'); };
  }
  async function sign(f, create) {
    const err = f.querySelector('.acc-err'), all = f.querySelectorAll('.acc-box > button:not(.acc-x)');
    const user = f.u.value.trim().toLocaleLowerCase('tr');
    err.textContent = create ? 'Oluşturuluyor…' : 'Giriş yapılıyor…';
    all.forEach(b => { b.disabled = true; });
    try {
      const next = await derive(user, f.p.value);
      acc = next;
      if (create) {
        const now = Date.now();
        meta = { t: {}, s: {} };
        KEYS.forEach(k => { if (val(k) != null) { meta.t[k] = now; meta.s[k] = val(k); } });
        const r = await post({ op: 'create', u: next.u, id: next.id, data: await seal(localDoc()) });
        if (!r.ok) throw new Error(r.err);
      } else {
        const r = await get();
        if (!r.ok) throw new Error(r.err);
        merge(await unseal(r.data));
      }
      write(ACC, acc); saveMeta();
      btn.classList.add('on');
      if (!create && window.YK) { await cycle(); location.reload(); return; }
      lastOk = Date.now();
      await cycle();
      open();
    } catch (e) {
      acc = null;
      err.textContent = { yok: 'Kullanıcı adı ya da şifre yanlış.', alinmis: 'Bu kullanıcı adı alınmış.', dolu: 'Yeni kullanıcı açılamıyor.' }[e.message] || 'Bağlanılamadı, internetini kontrol et.';
      all.forEach(b => { b.disabled = false; });
    }
  }
  // ilk girişte hesaptaki veri geçerlidir; bu cihazdaki kayıtlı showroomlar kaybolmaz, birleştirilir
  function merge(doc) {
    const now = Date.now(), sv = P + 'saves1';
    const mine = read(sv, []);
    meta = { t: {}, s: {} };
    for (const k of KEYS) {
      if (doc[k]) { localStorage.setItem(k, doc[k][1]); meta.t[k] = doc[k][0]; meta.s[k] = doc[k][1]; }
      else if (val(k) != null) { meta.t[k] = now; meta.s[k] = val(k); }
    }
    const theirs = read(sv, []);
    const extra = Array.isArray(mine) && Array.isArray(theirs) ? mine.filter(s => !theirs.some(x => x.id === s.id)) : [];
    if (extra.length) { write(sv, theirs.concat(extra).sort((a, b) => b.id - a.id)); meta.s[sv] = val(sv); meta.t[sv] = now; }
    theme();
  }

  btn.addEventListener('click', open);
  btn.classList.toggle('on', !!acc);
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('.acc-x')) return close();
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'now') { lastOk = 0; status(); cycle(); }
    if (a.dataset.a === 'out') { acc = null; pending = null; localStorage.removeItem(ACC); localStorage.removeItem(META); btn.classList.remove('on'); close(); }
  });

  setInterval(() => { if (acc && !busy && detect()) setTimeout(cycle, 800); else apply(); }, 2000);
  setInterval(() => { if (!document.hidden) cycle(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (acc && !busy) { detect(); cycle(); } });
  cycle();
})();
