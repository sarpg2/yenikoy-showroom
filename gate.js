// Parola ekranı: veri (fiyatlar, araç listesi) AES-GCM ile şifreli gelir, burada çözülür.
(() => {
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const KEY = 'yk-showroom-pw';
  const el = document.createElement('div');
  el.id = 'gate';
  el.innerHTML = `<form><img class="mark" src="icon.svg" alt=""><h1>Yeniköy Showroom</h1><p>Devam etmek için parolayı gir.</p>
    <input type="password" id="gpw" placeholder="Parola" autocomplete="current-password" autofocus>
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
  function start(d) {
    window.CARS = d.CARS; window.ZONES = d.ZONES; window.DATA_DATE = d.DATA_DATE;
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
  const form = el.querySelector('form'), err = el.querySelector('#gerr');
  form.onsubmit = async ev => {
    ev.preventDefault(); err.textContent = '';
    const ok = await attempt(form.querySelector('#gpw').value, form.querySelector('#grem').checked);
    if (!ok) { err.textContent = 'Parola yanlış.'; form.querySelector('#gpw').select(); }
  };
  let saved = null; try { saved = localStorage.getItem(KEY); } catch {}
  if (saved) attempt(saved, false).then(ok => { if (!ok) { try { localStorage.removeItem(KEY); } catch {} } });
})();
