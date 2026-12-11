// Kullanıcı girişi ve cihazlar arası eşitleme.
// Veriler cihazda kullanıcı adı + şifreden üretilen anahtarla şifrelenir; depoya sadece şifreli metin gider.
(() => {
  const SYNC_URL = 'https://script.google.com/macros/s/AKfycbx4Kq3uvpS1odeSizqxONxpGj5utarDa9sVH8yWFNThBIZGgX-wsBJk0nPbQ1WLpGjs/exec'; // Google Apps Script web uygulaması adresi; boşsa kullanıcı tuşu gizlidir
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

  // Her hesabın rastgele bir veri anahtarı vardır. Bu anahtar iki kez kilitlenip depoya konur:
  // biri şifreyle, biri kurtarma koduyla. "Şifremi unuttum" kodla açıp yeni şifreyle yeniden kilitler.
  async function lockKey(user, secret, tag) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: new TextEncoder().encode(tag + user), iterations: 300000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function wrap(user, secret, tag, key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockKey(user, secret, tag), unb64(key)));
  }
  async function unwrap(user, secret, tag, box) {
    const [iv, ct] = box.split('.');
    try { return b64(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await lockKey(user, secret, tag), unb64(ct))); }
    catch { throw new Error('yok'); }
  }
  const PW = 'yk-sync:', REC = 'yk-rec:';
  const account = async (user, key) => ({ user, key, id: await sha('yk-id:' + key), u: await sha('yk-user:' + user) });
  const newCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return [...crypto.getRandomValues(new Uint8Array(12))].map((n, i) => (i && i % 4 === 0 ? '-' : '') + A[n % 32]).join(''); };
  const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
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
  const ask = async q => (await fetch(URL_ + '?' + q + '&_=' + Date.now(), { cache: 'no-store' })).json();
  const get = () => ask('id=' + acc.id);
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
  const X = '<button type="button" class="acc-x" aria-label="Kapat">×</button>';
  const field = (name, type, ph, extra) => `<input name="${name}" type="${type}" placeholder="${ph}" autocapitalize="none" spellcheck="false" required ${extra || ''}>`;
  const USER = () => field('u', 'text', 'Kullanıcı adı', 'autocomplete="username" minlength="3" maxlength="24"');
  const NEWPW = ph => field('p', 'password', ph, 'autocomplete="new-password" minlength="6"');
  function open(view) {
    view = view || (acc ? 'me' : 'in');
    dlg.innerHTML = {
      me: `<div class="acc-box" role="dialog" aria-label="Kullanıcı">${X}<h2></h2>
          <p>Bu kullanıcıyla girilen bütün cihazlar aynı planı ve kayıtları görür.</p><p class="acc-st"></p>
          <button type="button" class="acc-main" data-a="now">Şimdi eşitle</button><button type="button" data-a="v-pw">Şifre değiştir</button><button type="button" data-a="out">Çıkış yap</button></div>`,
      in: `<form class="acc-box" aria-label="Giriş">${X}<h2>Giriş yap</h2><p>Aynı kullanıcıyla girdiğin cihazlar aynı planı ve kayıtları görür.</p>
          ${USER()}${field('p', 'password', 'Şifre', 'autocomplete="current-password" minlength="6"')}<p class="acc-err" role="alert"></p>
          <button class="acc-main" value="in">Giriş yap</button><button type="button" data-a="v-new">Yeni kullanıcı oluştur</button><button type="button" class="acc-link" data-a="v-forgot">Şifremi unuttum</button></form>`,
      new: `<form class="acc-box" aria-label="Yeni kullanıcı">${X}<h2>Yeni kullanıcı</h2><p>Kullanıcı adını ve şifreni kendin belirle. Şifre en az 6 karakter.</p>
          ${USER()}${NEWPW('Şifre')}<p class="acc-err" role="alert"></p>
          <button class="acc-main" value="new">Kullanıcı oluştur</button><button type="button" class="acc-link" data-a="v-in">Hesabım var, giriş yap</button></form>`,
      forgot: `<form class="acc-box" aria-label="Şifremi unuttum">${X}<h2>Şifremi unuttum</h2><p>Hesabı açarken verilen kurtarma kodunu yaz ve yeni şifre belirle.</p>
          ${USER()}${field('c', 'text', 'Kurtarma kodu (XXXX-XXXX-XXXX)', 'autocomplete="off"')}${NEWPW('Yeni şifre')}<p class="acc-err" role="alert"></p>
          <button class="acc-main" value="forgot">Şifreyi yenile</button><button type="button" class="acc-link" data-a="v-in">Geri dön</button></form>`,
      pw: `<form class="acc-box" aria-label="Şifre değiştir">${X}<h2>Şifre değiştir</h2><p>Diğer cihazlarda açık oturumlar açık kalır.</p>
          ${NEWPW('Yeni şifre')}<p class="acc-err" role="alert"></p>
          <button class="acc-main" value="pw">Kaydet</button><button type="button" class="acc-link" data-a="v-me">Vazgeç</button></form>`,
      code: `<div class="acc-box" role="dialog" aria-label="Kurtarma kodu">${X}<h2>Kurtarma kodun</h2><p>Şifreni unutursan bununla yenilersin. Ekran görüntüsü al ya da bir yere yaz: bir daha gösterilmez.</p>
          <output class="acc-code"></output><button type="button" data-a="copy">Kopyala</button><button type="button" class="acc-main" data-a="v-me">Kaydettim</button></div>`,
    }[view];
    if (view === 'me') dlg.querySelector('h2').textContent = acc.user;
    if (view === 'code') dlg.querySelector('.acc-code').textContent = shownCode;
    dlg.hidden = false;
    status();
    const f = dlg.querySelector('form');
    if (f) f.onsubmit = e => { e.preventDefault(); sign(f, view); };
  }
  let shownCode = '';
  async function sign(f, view) {
    const err = f.querySelector('.acc-err'), all = f.querySelectorAll('.acc-box > button:not(.acc-x)');
    const user = f.u ? f.u.value.trim().toLocaleLowerCase('tr') : acc.user;
    const before = acc;
    err.textContent = 'Bekle…';
    all.forEach(b => { b.disabled = true; });
    try {
      if (view === 'pw') {
        const r = await post({ op: 'rekey', u: acc.u, id: acc.id, w1: await wrap(user, f.p.value, PW, acc.key) });
        if (!r.ok) throw new Error(r.err);
        open('me');
        dlg.querySelector('.acc-st').textContent = 'Şifren değişti.';
        return;
      }
      if (view === 'new') {
        const key = b64(crypto.getRandomValues(new Uint8Array(32))), code = newCode();
        const next = await account(user, key);
        acc = next;
        const now = Date.now();
        meta = { t: {}, s: {} };
        KEYS.forEach(k => { if (val(k) != null) { meta.t[k] = now; meta.s[k] = val(k); } });
        const r = await post({ op: 'create', u: next.u, id: next.id, data: await seal(localDoc()), w1: await wrap(user, f.p.value, PW, key), w2: await wrap(user, cleanCode(code), REC, key) });
        if (!r.ok) throw new Error(r.err);
        write(ACC, acc); saveMeta(); btn.classList.add('on'); lastOk = Date.now();
        shownCode = code;
        open('code');
        return;
      }
      const box = await ask('u=' + await sha('yk-user:' + user));
      if (!box.ok) throw new Error(box.err);
      const key = view === 'forgot' ? await unwrap(user, cleanCode(f.c.value), REC, box.w2) : await unwrap(user, f.p.value, PW, box.w1);
      const next = await account(user, key);
      if (view === 'forgot') {
        const w = await post({ op: 'rekey', u: next.u, id: next.id, w1: await wrap(user, f.p.value, PW, key) });
        if (!w.ok) throw new Error(w.err);
      }
      acc = next;
      const r = await get();
      if (!r.ok) throw new Error(r.err);
      merge(await unseal(r.data));
      write(ACC, acc); saveMeta(); btn.classList.add('on');
      await cycle();
      if (window.YK) { location.reload(); return; }
      open('me');
    } catch (e) {
      acc = before;
      err.textContent = { yok: view === 'forgot' ? 'Kullanıcı adı ya da kurtarma kodu yanlış.' : 'Kullanıcı adı ya da şifre yanlış.', alinmis: 'Bu kullanıcı adı alınmış.', dolu: 'Yeni kullanıcı açılamıyor.' }[e.message] || 'Bağlanılamadı, internetini kontrol et.';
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

  btn.addEventListener('click', () => open());
  btn.classList.toggle('on', !!acc);
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('.acc-x')) return close();
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a.startsWith('v-')) return open(a.dataset.a.slice(2));
    if (a.dataset.a === 'copy') { if (navigator.clipboard) navigator.clipboard.writeText(shownCode).then(() => { a.textContent = 'Kopyalandı'; }, () => {}); return; }
    if (a.dataset.a === 'now') { lastOk = 0; status(); cycle(); }
    if (a.dataset.a === 'out') { acc = null; pending = null; localStorage.removeItem(ACC); localStorage.removeItem(META); btn.classList.remove('on'); close(); }
  });

  setInterval(() => { if (acc && !busy && detect()) setTimeout(cycle, 800); else apply(); }, 2000);
  setInterval(() => { if (!document.hidden) cycle(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (acc && !busy) { detect(); cycle(); } });
  cycle();
})();
