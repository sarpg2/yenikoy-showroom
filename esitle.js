// Kullanıcı girişi ve cihazlar arası eşitleme.
// Veriler cihazda kullanıcı adı + şifreden üretilen anahtarla şifrelenir; depoya sadece şifreli metin gider.
(() => {
  const SYNC_URL = 'https://script.google.com/macros/s/AKfycbx4Kq3uvpS1odeSizqxONxpGj5utarDa9sVH8yWFNThBIZGgX-wsBJk0nPbQ1WLpGjs/exec'; // Google Apps Script web uygulaması adresi; boşsa kullanıcı tuşu gizlidir
  const local = /^(localhost|127[.]0[.]0[.]1)$/.test(location.hostname);
  const URL_ = (local && localStorage.getItem('yk-sync-url')) || SYNC_URL;
  const btn = document.getElementById('btnUser');
  if (!URL_ || !btn || !window.crypto || !crypto.subtle) return;
  btn.hidden = false;
  // oturum açılmadan uygulama başlamaz (gate.js bu sözü bekler)
  let signedIn;
  window.ykUser = new Promise(done => { signedIn = done; });

  // eşitlenen ayarlar: plan, açılar, masalar, kayıtlı showroomlar, test adı/skoru, kaynak seçimleri, tema
  const P = 'yk-showroom-v1';
  const KEYS = ['layout3', 'rot1', 'deskrot3', 'deskord', 'saves1', 'me1', 'lb1', 'psrc', 'qsrc', 'crm1', 'td1', 'gr1', 'gx1', 'ph1', 'hx1'].map(k => P + k).concat('yk-theme');
  const ACC = 'yk-sync-acc', META = 'yk-sync-meta';

  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const val = k => localStorage.getItem(k);
  const b64 = u => { let s = ''; new Uint8Array(u).forEach(c => { s += String.fromCharCode(c); }); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hexOf = u => [...new Uint8Array(u)].map(c => c.toString(16).padStart(2, '0')).join('');
  const sha = async s => hexOf(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? new TextEncoder().encode(s) : s));

  // yönetici bu kullanıcıdır; cihaz kimliği eşitlenmez, engelleme bununla yapılır
  const ADMIN = 'sarpguleray', FKEY = 'yk-fkey', DEV = 'yk-dev', BAN = 'yk-banned', ADEV = 'yk-admin-dev';
  let dev = localStorage.getItem(DEV);
  if (!dev) { dev = [...crypto.getRandomValues(new Uint8Array(12))].map(c => (c % 36).toString(36)).join(''); localStorage.setItem(DEV, dev); }
  const devName = () => {
    const a = navigator.userAgent;
    const os = /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) ? 'iPad' : /Android/.test(a) ? 'Android' : /Windows/.test(a) ? 'Windows' : /Mac/.test(a) ? 'Mac' : 'Cihaz';
    const app = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    return os + ' · ' + (app ? 'uygulama' : /Edg/.test(a) ? 'Edge' : /CriOS|Chrome/.test(a) ? 'Chrome' : /Safari/.test(a) ? 'Safari' : 'tarayıcı');
  };
  function isolate(user) { // aynı cihazda başka kullanıcı girerse/açılırsa öncekinin müşteri kayıtları silinir (karışmasın)
    const LAST = 'yk-lastuser', prev = localStorage.getItem(LAST);
    if (prev !== user && !(prev == null && user === ADMIN)) ['crm1', 'td1', 'gr1', 'gx1', 'pn1'].forEach(k => localStorage.removeItem(P + k));
    localStorage.setItem(LAST, user);
  }
  const isAdmin = () => !!acc && acc.user === ADMIN;
  window.ykName = () => (acc ? acc.user : '');
  window.ykAdmin = isAdmin; // müşteri sekmesi yalnız yöneticide görünür
  let helloAt = 0, keyDone = false;

  let acc = read(ACC, null);
  let meta = read(META, { t: {}, s: {} }); // t: anahtarın son değişme zamanı, s: son bilinen değeri
  let pending = null, busy = false, signing = false, lastOk = 0, failed = false;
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
    catch { throw new Error('sifre'); }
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
  const get = () => ask('id=' + acc.id + '&u=' + acc.u + '&dev=' + dev);
  // text/plain: tarayıcı ön istek göndermez (Apps Script bunu karşılayamıyor)
  const post = async body => (await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ dev, ...body }) })).json();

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
    if (!acc || busy || signing) return;
    busy = true;
    try {
      detect();
      const r = await get();
      if (r.err === 'ban' || r.err === 'engel') lock();
      if (r.err === 'yok' || r.err === 'onay') { localStorage.removeItem(FKEY); localStorage.removeItem(ACC); localStorage.removeItem(META); location.reload(); return; }
      if (!r.ok) throw new Error(r.err);
      if (isAdmin()) { localStorage.setItem(ADEV, '1'); await adminKey(); pendingCount(); }
      if (r.eksik && Date.now() - helloAt > 600000) { helloAt = Date.now(); await hello(); }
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
        const w = await post({ op: 'save', u: acc.u, id: acc.id, data: await seal(out) });
        if (!w.ok) throw new Error(w.err);
      }
      pending = Object.keys(incoming).length ? incoming : null;
      lastOk = Date.now(); failed = false;
    } catch (e) { failed = true; }
    busy = false;
    apply();
    status();
  }

  // ---------- yönetici ve engel ----------
  const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
  // yöneticinin anahtar çifti bir kez üretilir; gizli anahtar yöneticinin veri anahtarıyla kilitli durur
  async function adminKey() {
    if (keyDone) return;
    const r = await ask('pub=1&dev=' + dev);
    if (r.ok && !r.pub) {
      const k = await crypto.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
      const priv = await seal(b64(await crypto.subtle.exportKey('pkcs8', k.privateKey)));
      const w = await admin('key', { pub: b64(await crypto.subtle.exportKey('spki', k.publicKey)), priv });
      if (!w.ok) return;
      helloAt = 0;
    }
    await fileKey();
    keyDone = !!r.ok;
  }
  // kullanıcı adını, cihazı ve yöneticinin şifre sıfırlayabilmesi için veri anahtarının kilitli kopyasını yollar
  async function hello() {
    const body = { op: 'hello', u: acc.u, id: acc.id, name: acc.user, ad: devName() };
    const r = await ask('pub=1&dev=' + dev);
    if (r.ok && r.pub) {
      const pub = await crypto.subtle.importKey('spki', unb64(r.pub), RSA, false, ['encrypt']);
      body.esc = b64(await crypto.subtle.encrypt(RSA, pub, unb64(acc.key)));
    }
    await post(body);
  }
  const admin = (act, more) => post({ op: 'admin', act, u: acc.u, id: acc.id, ...more });

  async function fileKey() {
    const r = await ask('fpub=1&dev=' + dev);
    if (!r.ok || r.pub) return;
    const k = await crypto.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
    await admin('fkey', { pub: b64(await crypto.subtle.exportKey('spki', k.publicKey)), priv: b64(await crypto.subtle.exportKey('pkcs8', k.privateKey)) });
  }
  // depo bu anahtarı yalnız onaylı hesaba verir
  async function privKey() {
    if (!acc) return null;
    let priv = localStorage.getItem(FKEY);
    if (!priv) {
      const r = await post({ op: 'fkey', u: acc.u, id: acc.id });
      if (!r.ok || !r.priv) return null;
      priv = r.priv; localStorage.setItem(FKEY, priv);
    }
    return crypto.subtle.importKey('pkcs8', unb64(priv), RSA, false, ['decrypt']);
  }
  // onaylı hesaba showroom parolası sorulmaz: kilitli kopyası anahtar.json'dadır
  window.ykPass = async () => {
    const rsa = await privKey(); if (!rsa) return null;
    const { k } = await (await fetch('anahtar.json?t=' + Date.now(), { cache: 'no-store' })).json();
    try { return new TextDecoder().decode(await crypto.subtle.decrypt(RSA, rsa, unb64(k))); }
    catch { localStorage.removeItem(FKEY); return null; }
  };
  // yalnız yönetici hesabı: kutu, yönetici anahtarıyla kilitli (başka onaylı hesap açamaz)
  window.ykAdminBox = async box => {
    if (!box || !isAdmin()) return null;
    try {
      if (!adminData) { const r = await admin('list'); if (!r.ok) return null; adminData = r; }
      const priv = await crypto.subtle.importKey('pkcs8', unb64(await unseal(adminData.priv)), RSA, false, ['decrypt']);
      const aesKey = await crypto.subtle.importKey('raw', await crypto.subtle.decrypt(RSA, priv, unb64(box.k)), 'AES-GCM', false, ['decrypt']);
      const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, aesKey, unb64(box.ct));
      return JSON.parse(box.z ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(buf));
    } catch { return null; }
  };
  window.ykFiles = async box => {
    if (!box) return null;
    const rsa = await privKey(); if (!rsa) return null;
    try {
      const aesKey = await crypto.subtle.importKey('raw', await crypto.subtle.decrypt(RSA, rsa, unb64(box.k)), 'AES-GCM', false, ['decrypt']);
      const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, aesKey, unb64(box.ct));
      // büyük listeler (arşiv) sıkıştırılmış gelir
      return JSON.parse(box.z ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(buf));
    } catch { localStorage.removeItem(FKEY); return null; }
  };
  // yöneticiye: onay bekleyen sayısı kişi simgesinde görünür
  let countAt = 0, waiting = 0;
  const bell = document.getElementById('btnBell');
  const setWaiting = n => {
    bell.hidden = !isAdmin();
    if (n > waiting) { bell.classList.remove('ringing'); void bell.offsetWidth; bell.classList.add('ringing'); } // yeni istek: çan sallanır
    waiting = n;
    if (n) bell.dataset.n = n; else delete bell.dataset.n;
  };
  async function pendingCount() {
    if (Date.now() - countAt < 30000) return;
    countAt = Date.now();
    const r = await admin('list');
    if (r.ok) adminData = r; // çana basınca liste hazır olsun
    if (r.ok) setWaiting(r.users.filter(x => x.bekliyor).length);
  }

  // engellenen cihazda uygulama kapanır ve kayıtlı showroom şifresi silinir
  function lock() {
    if (localStorage.getItem(ADEV)) return;
    localStorage.setItem(BAN, (acc && acc.u) || localStorage.getItem(BAN) || '1');
    localStorage.removeItem('yk-showroom-pw');
    localStorage.removeItem(FKEY);
    block();
  }
  function block() {
    if (document.querySelector('.acc-block')) return;
    const d = document.createElement('div'); d.className = 'acc-block';
    d.innerHTML = '<h2>Erişim kapatıldı</h2><p>Bu cihazın erişimi yönetici tarafından kapatıldı.</p>';
    document.body.appendChild(d);
  }
  async function checkBan() {
    const held = localStorage.getItem(BAN), u = (held && held.length === 64 && held) || (acc && acc.u) || '';
    try {
      const r = await ask('check=1&dev=' + dev + (u ? '&u=' + u : ''));
      if (r.err === 'ban' || r.err === 'engel') lock();
      else if (r.ok && held) { localStorage.removeItem(BAN); location.reload(); }
    } catch {}
  }

  let adminData = null, onlyWaiting = false;
  async function showAdmin(note) {
    dlg.innerHTML = '<div class="acc-box acc-wide" role="dialog" aria-label="Kullanıcılar">' + X + '<h2>Kullanıcılar</h2><p class="acc-err" role="status"></p><div class="acc-list"></div><button type="button" class="acc-link" data-a="v-me">Geri dön</button></div>';
    dlg.hidden = false;
    const msg = dlg.querySelector('.acc-err'), list = dlg.querySelector('.acc-list');
    if (adminData) drawAdmin(msg, list, note);
    else msg.textContent = 'Yükleniyor…';
    adminKey().catch(() => {});
    const seen = JSON.stringify(adminData);
    try {
      const r = await admin('list');
      if (!r.ok) throw new Error(r.err);
      adminData = r;
    } catch (e) { if (!adminData) msg.textContent = 'Liste alınamadı (' + (e.message || 'bağlantı') + ').'; return; }
    // pencere kapanmadıysa, bir şey değiştiyse ve şifre yazılmıyorsa yeniden çiz
    if (list.isConnected && !dlg.hidden && JSON.stringify(adminData) !== seen && !list.querySelector('form')) drawAdmin(msg, list, note);
  }
  function drawAdmin(msg, list, note) {
    list.textContent = '';
    msg.textContent = note || '';
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const button = (text, fn) => { const b = el('button', '', text); b.type = 'button'; b.onclick = fn; return b; };
    const run = (act, more, done) => async () => {
      msg.textContent = 'Bekle…';
      try { const r = await admin(act, more); if (!r.ok) throw 0; patch(act, more); showAdmin(done); }
      catch { msg.textContent = 'İşlem yapılamadı.'; }
    };
    const all = adminData.users.filter(x => x.u !== acc.u).sort((a, b) => b.bekliyor - a.bekliyor);
    setWaiting(all.filter(x => x.bekliyor).length);
    const others = onlyWaiting ? all.filter(x => x.bekliyor) : all;
    if (!others.length) list.appendChild(el('p', '', onlyWaiting ? 'Bekleyen üyelik isteği yok.' : 'Senden başka kayıtlı kullanıcı yok.'));
    dlg.querySelector('h2').textContent = (onlyWaiting ? 'Üyelik istekleri (' : 'Kullanıcılar (') + others.length + ')';
    const mine = (adminData.users.find(x => x.u === acc.u) || { devs: [] }).devs.map(d => d.d).concat(dev);
    for (const x of others) {
      const card = el('div', 'acc-user' + (x.ban ? ' off' : '') + (x.bekliyor ? ' wait' : ''));
      const name = x.name || 'Adı henüz gelmedi';
      card.appendChild(el('h3', '', name + (x.bekliyor ? ' · onay bekliyor' : x.ban ? ' · engelli' : '')));
      if (x.bekliyor) {
        const acts = el('div', 'acc-acts');
        const ok = button('Onayla', run('approve', { t: x.u }, name + ' onaylandı.')); ok.className = 'ok';
        acts.appendChild(ok);
        acts.appendChild(button('Reddet', run('delete', { t: x.u }, name + ' reddedildi.')));
        card.appendChild(acts); list.appendChild(card);
        continue;
      }
      if (!x.name) card.appendChild(el('p', '', 'Güncellemeden önce açılmış hesap. Sahibi uygulamayı bir kez açınca adı ve cihazı burada görünür.'));
      for (const d of x.devs.filter(d => !mine.includes(d.d))) {
        const row = el('div', 'acc-dev');
        row.appendChild(el('span', '', (d.ad || 'Cihaz') + ' · ' + new Date(d.t).toLocaleDateString('tr-TR') + (d.ban ? ' · engelli' : '')));
        row.appendChild(button(d.ban ? 'Cihazı aç' : 'Cihazı engelle', run(d.ban ? 'unbanDev' : 'banDev', { d: d.d }, d.ban ? 'Cihaz açıldı.' : 'Cihaz engellendi.')));
        card.appendChild(row);
      }
      const acts = el('div', 'acc-acts');
      acts.appendChild(button(x.ban ? 'Engeli kaldır' : 'Kullanıcıyı engelle', run(x.ban ? 'unban' : 'ban', { t: x.u }, x.ban ? name + ' açıldı.' : name + ' engellendi.')));
      if (x.esc && x.name) acts.appendChild(button('Şifre belirle', () => {
        if (card.querySelector('form')) return;
        const f = el('form', 'acc-pw');
        f.innerHTML = field('p', 'text', 'Yeni şifre (en az 6)', 'autocomplete="off" minlength="6"') + '<button>Kaydet</button>';
        f.onsubmit = e => { e.preventDefault(); resetPw(x, f.p.value, msg); };
        card.appendChild(f); f.p.focus();
      }));
      const del = button('Sil', () => {
        if (del.dataset.ok) return run('delete', { t: x.u }, name + ' silindi.')();
        del.dataset.ok = '1'; del.textContent = 'Emin misin? Sil';
      });
      acts.appendChild(del);
      card.appendChild(acts);
      list.appendChild(card);
    }
  }
  function patch(act, more) {
    if (!adminData) return;
    const x = adminData.users.find(u => u.u === more.t);
    if (act === 'delete') adminData.users = adminData.users.filter(u => u !== x);
    else if (act === 'approve' && x) x.bekliyor = false;
    else if (x && (act === 'ban' || act === 'unban')) x.ban = act === 'ban';
    else if (act === 'banDev' || act === 'unbanDev') adminData.users.forEach(u => u.devs.forEach(d => { if (d.d === more.d) d.ban = act === 'banDev'; }));
  }
  async function resetPw(x, pw, msg) {
    msg.textContent = 'Bekle…';
    try {
      const priv = await crypto.subtle.importKey('pkcs8', unb64(await unseal(adminData.priv)), RSA, false, ['decrypt']);
      const key = b64(await crypto.subtle.decrypt(RSA, priv, unb64(x.esc)));
      const r = await admin('reset', { t: x.u, w1: await wrap(x.name, pw, PW, key) });
      if (!r.ok) throw 0;
      await showAdmin(x.name + ' için yeni şifre kaydedildi.');
    } catch { msg.textContent = 'Şifre değiştirilemedi.'; }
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
  const close = () => { if (!acc) return; dlg.hidden = true; apply(); };
  const enter = () => { dlg.classList.remove('must'); dlg.hidden = true; signedIn(); };
  const X = '<button type="button" class="acc-x" aria-label="Kapat">×</button>';
  const field = (name, type, ph, extra) => `<input name="${name}" type="${type}" placeholder="${ph}" autocapitalize="none" spellcheck="false" required ${extra || ''}>`;
  const USER = () => field('u', 'text', 'Kullanıcı adı', 'autocomplete="username" minlength="3" maxlength="24"');
  const NEWPW = ph => field('p', 'password', ph, 'autocomplete="new-password" minlength="6"');
  function open(view) {
    view = view || (acc ? 'me' : 'in');
    dlg.innerHTML = {
      me: `<div class="acc-box" role="dialog" aria-label="Kullanıcı">${X}<h2></h2>
          <p>Bu kullanıcıyla girilen bütün cihazlar aynı planı ve kayıtları görür.</p><p class="acc-st"></p>
          <button type="button" class="acc-main" data-a="now">Şimdi eşitle</button>${isAdmin() ? '<button type="button" data-a="admin">Kullanıcıları yönet' + (waiting ? ' (' + waiting + ' onay bekliyor)' : '') + '</button>' : ''}<button type="button" data-a="v-pw">Şifre değiştir</button><button type="button" data-a="out">Çıkış yap</button></div>`,
      in: `<form class="acc-box" aria-label="Giriş">${X}<h2>Giriş yap</h2><p>Aynı kullanıcıyla girdiğin cihazlar aynı planı ve kayıtları görür.</p>
          ${USER()}${field('p', 'password', 'Şifre', 'autocomplete="current-password"')}<p class="acc-err" role="alert"></p>
          <button class="acc-main" value="in">Giriş yap</button><button type="button" data-a="v-new">Yeni kullanıcı oluştur</button><button type="button" class="acc-link" data-a="v-forgot">Şifremi unuttum</button></form>`,
      new: `<form class="acc-box" aria-label="Yeni kullanıcı">${X}<h2>Yeni kullanıcı</h2><p>Kullanıcı adını ve şifreni kendin belirle. Şifre en az 6 karakter. Hesap, yönetici onaylayınca açılır. Yönetici hesabını engelleyebilir, şifreni sıfırlayabilir ve kayıtlarını görebilir.</p>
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
    // şifre alanında "Göster": otomatik doldurulan yanlış şifre görülebilsin
    for (const i of dlg.querySelectorAll('input[type="password"]')) {
      const row = document.createElement('div'); row.className = 'acc-pwrow';
      const eye = document.createElement('button'); eye.type = 'button'; eye.className = 'acc-eye'; eye.textContent = 'Göster';
      eye.onclick = () => { const on = i.type === 'password'; i.type = on ? 'text' : 'password'; eye.textContent = on ? 'Gizle' : 'Göster'; };
      i.before(row); row.append(i, eye);
    }
    dlg.hidden = false;
    status();
    const f = dlg.querySelector('form');
    if (f) f.onsubmit = e => { e.preventDefault(); sign(f, view); };
  }
  let shownCode = '', awaiting = false;
  async function sign(f, view) {
    const err = f.querySelector('.acc-err'), all = f.querySelectorAll('.acc-box > button:not(.acc-x)');
    const user = f.u ? f.u.value.trim().toLocaleLowerCase('tr') : acc.user;
    const before = acc;
    err.textContent = 'Bekle…';
    all.forEach(b => { b.disabled = true; });
    signing = true;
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
        isolate(user);
        acc = next;
        const now = Date.now();
        meta = { t: {}, s: {} };
        KEYS.forEach(k => { if (val(k) != null) { meta.t[k] = now; meta.s[k] = val(k); } });
        const r = await post({ op: 'create', name: user, ad: devName(), u: next.u, id: next.id, data: await seal(localDoc()), w1: await wrap(user, f.p.value, PW, key), w2: await wrap(user, cleanCode(code), REC, key) });
        if (!r.ok) throw new Error(r.err);
        helloAt = 0;
        shownCode = code;
        awaiting = user !== ADMIN;
        if (awaiting) { acc = null; meta = read(META, { t: {}, s: {} }); }
        else { write(ACC, acc); saveMeta(); btn.classList.add('on'); lastOk = Date.now(); }
        open('code');
        return;
      }
      const box = await ask('u=' + await sha('yk-user:' + user) + '&dev=' + dev);
      if (!box.ok) throw new Error(box.err);
      const key = view === 'forgot' ? await unwrap(user, cleanCode(f.c.value), REC, box.w2) : await unwrap(user, f.p.value, PW, box.w1);
      const next = await account(user, key);
      if (view === 'forgot') {
        const w = await post({ op: 'rekey', u: next.u, id: next.id, w1: await wrap(user, f.p.value, PW, key) });
        if (!w.ok) throw new Error(w.err);
      }
      isolate(user);
      acc = next;
      helloAt = 0;
      const r = await get();
      if (!r.ok) throw new Error(r.err);
      merge(await unseal(r.data));
      write(ACC, acc); saveMeta(); btn.classList.add('on');
      signing = false;
      await cycle();
      if (window.YK) { location.reload(); return; }
      enter();
    } catch (e) {
      acc = before;
      if (e.message === 'ban') lock();
      err.textContent = { ban: 'Bu cihaz engellendi.', engel: 'Bu kullanıcı engellendi.', onay: 'Hesabın henüz onaylanmadı.', sifre: view === 'forgot' ? 'Kurtarma kodu yanlış.' : 'Şifre yanlış.', yok: 'Böyle bir kullanıcı yok.', alinmis: 'Bu kullanıcı adı alınmış.', dolu: 'Yeni kullanıcı açılamıyor.' }[e.message] || 'Bağlanılamadı, internetini kontrol et.';
      all.forEach(b => { b.disabled = false; });
    } finally { signing = false; }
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
  bell.addEventListener('click', () => { onlyWaiting = true; showAdmin(); });
  bell.hidden = !isAdmin();
  btn.classList.toggle('on', !!acc);
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('.acc-x')) return close();
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'v-me' && awaiting) { awaiting = false; open('in'); dlg.querySelector('.acc-err').textContent = 'Hesabın onaya gönderildi. Onaylanınca giriş yapabilirsin.'; return; }
    if (a.dataset.a === 'v-me' && dlg.classList.contains('must')) return enter();
    if (a.dataset.a.startsWith('v-')) return open(a.dataset.a.slice(2));
    if (a.dataset.a === 'copy') { if (navigator.clipboard) navigator.clipboard.writeText(shownCode).then(() => { a.textContent = 'Kopyalandı'; }, () => {}); return; }
    if (a.dataset.a === 'admin') { onlyWaiting = false; return showAdmin(); }
    if (a.dataset.a === 'now') { lastOk = 0; status(); cycle(); }
    if (a.dataset.a === 'out') { acc = null; pending = null; localStorage.removeItem(ACC); localStorage.removeItem(META); localStorage.removeItem(FKEY); location.reload(); }
  });

  setInterval(() => { if (acc && !busy && detect()) setTimeout(cycle, 800); else apply(); }, 2000);
  setInterval(() => { if (!document.hidden) cycle(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (acc && !busy) { detect(); cycle(); } });
  if (acc) signedIn(); else { dlg.classList.add('must'); open('in'); }
  if (localStorage.getItem(BAN)) block();
  checkBan();
  setInterval(() => { if (!document.hidden && localStorage.getItem(BAN)) checkBan(); }, 20000);
  cycle();
})();
