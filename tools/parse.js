// Panel HTML ayrıştırıcı. Hem Node (jsdom belgesiyle) hem tarayıcıda (DOMParser) çalışır.
(function (root) {
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();

  // Stok listesi sayfası -> satır dizisi
  function parseList(doc) {
    const rows = [];
    doc.querySelectorAll('table tbody tr').forEach(tr => {
      const cb = tr.querySelector('input.custom-checkbox'); if (!cb) return;
      const id = cb.value;
      const a = tr.querySelector('a[href*="yenikoymotors.com"]');
      const bs = a ? [...a.querySelectorAll('b')].map(b => clean(b.textContent)) : [];
      const [yil, ...rest] = (bs[1] || '').split(' / ');
      const marka = rest.shift() || '';
      const modelFull = rest.join(' / ');
      const txt = a ? clean(a.textContent) : '';
      const dc = (txt.match(/(?:^|\s)((?:2\. EL|0 KM|SIFIR)[^P]*?)(?:\s+Plaka|$)/) || [])[1] || '';
      const lokEl = tr.querySelector('.lokasyon-ro');
      const loc = lokEl ? clean(lokEl.innerHTML.replace(/<br\s*\/?>/gi, ' / ').replace(/<[^>]+>/g, '')) : '';
      const priceIn = tr.querySelector('[data-field="fiyat"] input'), priceTx = tr.querySelector('[data-field="fiyat"] .text');
      const kmIn = tr.querySelector('[data-field="km"] input');
      const side = clean([...tr.querySelectorAll('td')].find(td => /Giriş T\./.test(td.textContent))?.textContent || '');
      const img = tr.querySelector('img')?.getAttribute('src') || '';
      const plaka = ((txt.match(/Plaka\s*:\s*(.*?)\s*(?:Şase|$)/) || [])[1] || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/[^A-Z0-9]/g, '');
      const sasi = ((txt.match(/Şase[^:]{0,6}:\s*([A-Za-z0-9]{4,20})/) || [])[1] || '').toUpperCase();
      const ptxt = (txt.match(/Plaka\s*:\s*(.*?)\s*(?:Şase|$)/) || [])[1] || "";
      rows.push({
        ptxt, sasi, plaka: plaka.length >= 5 && plaka.length <= 10 ? plaka : '', id, no: bs[0] || '', yil: +yil || 0, marka, modelFull, durumRenk: clean(dc),
        loc, fiyat: +(priceIn && priceIn.value) || 0, pb: /€/.test(priceTx?.textContent || '') ? 'EUR' : 'TL',
        km: +(kmIn && kmIn.value) || 0,
        giris: (side.match(/Giriş T\.\s*([\d.]+)/) || [])[1] || '',
        ith: (side.match(/İthalat:\s*(.*?)\s*Stok D\./) || [])[1] || '',
        stok: (side.match(/Stok D\.:\s*(\S+)/) || [])[1] || '',
        img: /resimsiz/.test(img) ? '' : img,
        url: a ? a.getAttribute('href') : '',
        // paneldeki 'sahibinden ilan no' alanı (boşsa araç ilanda değil)
        sah: (tr.querySelector('[data-field="sahibinden_no"] input')?.value || '').replace(/[^0-9]/g, ''),
      });
    });
    return rows;
  }
  const lastPage = doc => Math.max(1, ...[...doc.querySelectorAll('.pagination a')].map(a => +a.textContent.trim()).filter(n => n > 0));

  // Araç düzenleme sayfası -> teknik alanlar
  function parseEdit(doc) {
    const g = n => {
      const e = doc.querySelector('[name="' + n + '"]'); if (!e) return '';
      return clean(e.tagName === 'SELECT' ? (e.selectedOptions[0]?.textContent || '') : e.value);
    };
    return {
      aciklama: g('ModelAciklama'), durum: g('durumid'), yakit: g('yakitid'), cc: g('motorhacmi'), hp: g('motorgucu'),
      tork: g('tork'), hiz: g('hizlanma'), mhiz: g('mhiz'), cekis: g('cekisid'), vites: g('vitesid'),
      dis: g('disrenkid'), ic: g('icrenkid'), menzil: g('menzil'),
    };
  }
  // yetkili irtibat (danışman) listesi: filtre kutusundaki seçenekler
  const parseReps = doc => [...(doc.querySelector('select[name="yetkiliid"]')?.options || [])].map(o => ({ v: o.value, name: clean(o.textContent) })).filter(o => +o.v > 0);
  const api = { parseReps, parseList, parseEdit, lastPage, clean };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PanelParse = api;
})(typeof self !== 'undefined' ? self : this);
