// Parola ekranı: veri (fiyatlar, araç listesi) AES-GCM ile şifreli gelir, burada çözülür.
(() => {
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const KEY = 'yk-showroom-pw';
  const el = document.createElement('div');
  el.id = 'gate';
  el.innerHTML = `<form><img class="mark" src="icon.svg" alt=""><h1>Yeniköy Showroom</h1><p>Bu, hesap şifren değil. <b>Showroom parolasını</b> yaz (bu cihazda bir kez sorulur).</p>
    <div class="gpwrow"><input type="password" id="gpw" placeholder="Showroom parolası" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" autofocus><button type="button" id="gshow" aria-pressed="false">Göster</button></div>
    <label><input type="checkbox" id="grem" checked> Bu cihazda hatırla</label>
    <button type="submit">Aç</button><div id="gerr" role="alert"></div></form>`;
  document.body.appendChild(el);
  document.body.classList.add('locked');

  async function open(pw, e) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(e.salt), iterations: e.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(e.iv) }, key, b64(e.ct));
    return new TextDecoder().decode(buf);
  }
  // ikinci parola (alt), ana parolanın şifreli kopyasını açar
  async function decrypt(pw) {
    const e = window.ENC;
    try { return JSON.parse(await open(pw, e)); }
    catch (err) { if (!e.alt) throw err; return JSON.parse(await open(await open(pw, e.alt), e)); }
  }
  async function start(d) {
    await window.ykUser; // kullanıcı oturumu olmadan uygulama yüklenmez
    window.CARS = d.CARS; window.ZONES = d.ZONES; window.DATA_DATE = d.DATA_DATE; window.FILES = d.FILES; window.PLATES = d.PLATES; window.VINS = d.VINS;
    el.remove(); document.body.classList.remove('locked');
    const s = document.createElement('script'); s.src = 'app.js?v=' + Date.now(); document.body.appendChild(s);
  }
  async function attempt(pw, remember) {
    try {
      const d = await decrypt(pw);
      if (remember) { try { localStorage.setItem(KEY, pw); } catch {} }
      start(d); return true;
    } catch { return false; }
  }
  // veri dosyasını önbelleği atlayarak yeniden al; değiştiyse true
  async function refreshData() {
    try {
      const r = await fetch('data.enc.js?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return false;
      const t = await r.text(), fresh = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
      if (!fresh.ct || JSON.stringify(fresh) === JSON.stringify(window.ENC)) return false;
      window.ENC = fresh; return true;
    } catch { return false; }
  }
  const form = el.querySelector('form'), err = el.querySelector('#gerr');
  const show = el.querySelector('#gshow');
  show.onclick = () => {
    const i = el.querySelector('#gpw'), on = i.type === 'password';
    i.type = on ? 'text' : 'password'; show.textContent = on ? 'Gizle' : 'Göster'; show.setAttribute('aria-pressed', String(on)); i.focus();
  };
  form.onsubmit = async ev => {
    ev.preventDefault(); err.textContent = '';
    const raw = form.querySelector('#gpw').value, remember = form.querySelector('#grem').checked;
    // telefon klavyesi boşluk ya da büyük harf eklerse de açılsın
    const tries = [...new Set([raw, raw.trim(), raw.trim().toLocaleLowerCase('tr')])];
    const tryAll = async () => { for (const p of tries) if (await attempt(p, remember)) return true; return false; };
    let ok = await tryAll();
    if (!ok && await refreshData()) ok = await tryAll(); // tarayıcıda eski veri dosyası kalmış olabilir
    if (!ok) { err.textContent = 'Showroom parolası yanlış. Hesap şifreni değil, showroom parolasını yaz.'; form.querySelector('#gpw').select(); }
  };
  // kayıtlı parola varsa onunla; yoksa onaylı hesaptan gelen parolayla açılır. İkisi de olmazsa form kalır.
  const tryOpen = async (pw, remember) => (await attempt(pw, remember)) || (await refreshData() && await attempt(pw, remember));
  (async () => {
    let saved = null; try { saved = localStorage.getItem(KEY); } catch {}
    if (saved) {
      if (await tryOpen(saved, false)) return;
      try { localStorage.removeItem(KEY); } catch {}
    }
    if (!window.ykPass) return;
    el.classList.add('wait');
    await window.ykUser;
    const pw = await window.ykPass().catch(() => null);
    if (pw && await tryOpen(pw, true)) return;
    el.classList.remove('wait');
  })();
})();
