// İnternetten kontrol edilmiş teknik veriler (üretici / teknik veri siteleri, 2026-12-10).
// Kaynakların çeliştiği ya da bulunamayan alan boş bırakıldı: testte o soru sorulmaz.
// hp/nm: PS ve Nm · z: 0-100 sn · v: son hız km/s
(() => {
  const A = 'Dört çeker (AWD / 4x4)', R = 'Arkadan itiş (RWD)', F = 'Önden çekiş (FWD)';
  const O6 = '6 ileri otomatik', O8 = '8 ileri otomatik', O9 = '9 ileri otomatik', D7 = '7 ileri çift kavrama', D8 = '8 ileri çift kavrama', E1 = 'Elektrikli (klasik vites yok)';
  const B = 'Benzin', D = 'Dizel', E = 'Elektrik', H = 'Hibrit';
  const SUV = 'SUV', SED = 'Sedan', CPE = 'Coupe', CAB = 'Cabrio / Roadster', HB = 'Hatchback', SW = 'Station wagon';
  const S = (re, y, hp, nm, z, v, motor, litre, sanz, cek, yakit, kasa) => ({ re, y, hp, nm, z, v, motor, litre, sanz, cek, yakit, kasa });
  const n = null;
  const LIST = [
    // Aston Martin
    S(/aston.*db ?12 s volante/, n, 700, 800, 3.6, 325, 'V8', 4.0, '8 ileri ZF otomatik', R, B, CAB),
    S(/aston.*db ?12.*volante/, n, 680, 800, 3.7, 325, 'V8', 4.0, '8 ileri ZF otomatik', R, B, CAB),
    S(/aston.*db ?12/, n, 680, 800, 3.6, 325, 'V8', 4.0, '8 ileri ZF otomatik', R, B, CPE),
    S(/aston.*vanquish volante/, [2025, 2030], 835, 1000, 3.4, 345, 'V12', 5.2, '8 ileri ZF otomatik', R, B, CAB),
    S(/aston.*vanquish/, [2024, 2030], 835, 1000, 3.3, 345, 'V12', 5.2, '8 ileri ZF otomatik', R, B, CPE),
    S(/aston.*dbx ?s/, n, 727, 900, 3.3, 310, 'V8', 4.0, '9 ileri AMG ıslak kavrama (MCT)', A, B, SUV),
    S(/aston.*vantage f1/, n, 535, 685, 3.6, 314, 'V8', 4.0, '8 ileri ZF otomatik', R, B, CPE),
    S(/aston.*vantage roadster/, [2025, 2030], 665, 800, 3.6, 325, 'V8', 4.0, '8 ileri ZF otomatik', R, B, CAB),
    S(/aston.*vantage/, [2024, 2030], 665, 800, 3.5, 325, 'V8', 4.0, '8 ileri ZF otomatik', R, B, CPE),
    S(/aston.*rapide amr/, n, 603, 630, 4.4, 330, 'V12', 6.0, '8 ileri ZF otomatik', R, B, SED),
    // Ferrari / Lamborghini / Maserati
    S(/ferrari.*12 ?cilindri(?!.*spider)/, n, 830, 678, 2.9, 340, 'V12', 6.5, '8 ileri F1 çift kavrama', R, B, CPE),
    S(/ferrari.*purosangue/, n, 725, 716, 3.3, 310, 'V12', 6.5, '8 ileri F1 çift kavrama', A, B, SUV),
    S(/ferrari.*488 pista(?!.*spider)/, n, 720, 770, 2.9, 340, 'V8', 3.9, '7 ileri F1 çift kavrama', R, B, CPE),
    S(/lamborghini.*urus se(?! perf)/, [2024, 2030], 800, 950, 3.4, 312, 'V8', 4.0, O8, A, H, SUV),
    S(/lamborghini.*urus 4\.0/, [2018, 2022], 650, 850, 3.6, 305, 'V8', 4.0, '8 ileri ZF otomatik', A, B, SUV),
    S(/maserati.*granturismo 4\.2/, n, 405, 460, 5.2, 285, 'V8', 4.2, '6 ileri ZF otomatik', R, B, CPE),
    // Rolls-Royce / Bentley / Morgan
    S(/rolls.*spectre/, n, 585, 900, 4.5, 250, n, n, E1, A, E, CPE),
    S(/rolls.*phantom/, [2018, 2030], 571, 900, 5.3, 250, 'V12', 6.75, '8 ileri ZF otomatik', R, B, SED),
    S(/bentley.*bentayga s/, n, 550, 770, 4.5, 290, 'V8', 4.0, '8 ileri ZF otomatik', A, B, SUV),
    S(/morgan.*supersport(?!.*400)/, n, 340, 500, 3.9, 267, 'Sıralı 6 silindir', 3.0, '8 ileri ZF otomatik', R, B, CAB),
    S(/morgan.*plus four/, [2021, 2030], 258, 400, 4.8, 240, '4 silindir', 2.0, n, R, B, CAB),
    // Mercedes
    S(/maybach.*s ?680/, n, 612, 900, 4.5, 250, n, n, '9 ileri 9G-Tronic', A, B, SED),
    S(/mercedes.*sls amg/, n, 571, 650, 3.8, 317, 'V8', 6.2, '7 ileri AMG Speedshift DCT', R, B, CPE),
    S(/mercedes.*sl 63/, [2012, 2018], n, n, n, 250, 'V8', 5.5, n, R, B, CAB),
    S(/mercedes.*g 500/, [2015, 2023], 422, 610, 5.9, 210, 'V8', 4.0, n, A, B, SUV),
    S(/mercedes.*c 200.*cabrio/, [2018, 2023], 184, 280, 8.5, 235, '4 silindir', 1.5, '9 ileri 9G-Tronic', R, n, CAB),
    S(/mercedes.*e ?300.*cabrio/, [2017, 2019], 245, 370, 6.6, 250, '4 silindir', 2.0, '9 ileri 9G-Tronic', R, B, CAB),
    S(/mercedes.*e serisi e 200$/, [2016, 2019], 184, 300, n, n, '4 silindir', 2.0, '9 ileri 9G-Tronic', R, B, SED),
    S(/mercedes.*s 500 long/, [2021, 2026], n, n, n, 250, 'Sıralı 6 silindir', 3.0, '9 ileri 9G-Tronic', A, n, SED),
    S(/mercedes.*s 350 ?d/, [2014, 2017], 258, 620, n, 250, 'V6', 3.0, n, A, D, SED),
    S(/mercedes.*eqe 43/, n, 476, 858, 4.2, 210, n, n, E1, A, E, SED),
    S(/mercedes.*eqe 280/, n, n, n, n, 210, n, n, E1, R, E, SED),
    // Porsche
    S(/porsche.*911 gt3 rs/, [2015, 2017], 500, 460, 3.3, 310, 'Boxer 6 silindir', 4.0, '7 ileri PDK', R, B, CPE),
    S(/porsche.*panamera 4s(?!.*hybrid)/, [2021, 2023], 440, 550, 4.3, 295, 'V6', 2.9, '8 ileri PDK', A, B, SED),
    S(/porsche.*taycan turbo s cross/, [2021, 2024], 761, 1050, 2.9, 250, n, n, n, A, E, SW),
    S(/porsche.*taycan 4s(?!.*(cross|sport))/, [2020, 2024], 571, 650, 4.0, 250, n, n, n, A, E, SED),
    // Land Rover
    S(/range rover autobiography.*4\.4|range rover autobiography$/, [2023, 2030], 530, 750, 4.6, 250, 'V8', 4.4, '8 ileri ZF otomatik', A, B, SUV),
    S(/range rover autobiography 3\.0/, [2021, 2023], 350, 700, n, 234, 'Sıralı 6 silindir', 3.0, '8 ileri ZF otomatik', A, D, SUV),
    S(/range rover vogue 3\.0 tdv6/, [2013, 2017], 258, 600, 7.9, 209, 'V6', 3.0, '8 ileri ZF otomatik', A, D, SUV),
    // Audi / VW / Skoda / BMW / Volvo / Ford / Hongqi
    S(/audi.*rs ?q8(?!.*performance)/, [2020, 2024], 600, 800, 3.8, 250, 'V8', 4.0, '8 ileri Tiptronic', A, B, SUV),
    S(/audi.*a6 40 tdi quattro/, [2019, 2023], 204, 400, n, 246, '4 silindir', 2.0, '7 ileri S tronic', A, D, SED),
    S(/audi.*q3 1\.5/, [2025, 2030], 150, 250, 9.1, n, '4 silindir', 1.5, '7 ileri S tronic', F, B, SUV),
    S(/volkswagen.*t-?roc 1\.5/, n, 150, 250, n, n, '4 silindir', 1.5, '7 ileri DSG', F, B, SUV),
    S(/skoda.*kodiaq 1\.5/, [2018, 2021], 150, 250, 9.8, 198, '4 silindir', 1.5, n, F, B, SUV),
    S(/bmw.*1\.18i|bmw.*118i/, [2020, 2024], 136, 220, 8.9, 213, '3 silindir', 1.5, '7 ileri Steptronic çift kavrama', F, B, HB),
    S(/bmw.*3\.20i ed/, [2012, 2015], 170, 250, 7.6, 230, '4 silindir', 1.6, '8 ileri Steptronic', R, B, SED),
    S(/bmw.*ce ?04/, n, 42, 62, n, 120, n, n, n, R, E, n),
    S(/volvo.*v90.*cross country.*b5/, n, 235, 480, 7.5, 180, '4 silindir', 2.0, '8 ileri Geartronic', A, D, SW),
    S(/volvo.*xc ?90 d5/, [2016, 2019], 235, 480, 7.8, 220, '4 silindir', 2.0, '8 ileri Geartronic', A, D, SUV),
    S(/volvo.*xc ?60 2\.0 d4/, n, n, n, n, n, '4 silindir', 2.0, n, n, D, SUV),
    S(/ford.*puma gen-?e/, n, 168, 290, 8.0, 160, n, n, E1, F, E, SUV),
    S(/ford.*kuga 1\.5/, n, 186, 240, 9.9, n, n, 1.5, n, F, B, SUV),
    S(/hongqi.*e-?hs ?9/, n, 551, 750, 4.9, 200, n, n, n, A, E, SUV)
  ];
  const norm = s => String(s ?? '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/\s+/g, ' ').trim();
  window.specFor = c => {
    const t = norm(c.brand + ' ' + c.model);
    return LIST.find(s => s.re.test(t) && (!s.y || (c.year >= s.y[0] && c.year <= s.y[1]))) || null;
  };
})();
