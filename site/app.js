/* Pratik Pusulası · istemci
 * Veri: data/veri.json (program, pratik tablosu, düzeltmeler), data/liste.json (bölüm listeleri, numaralar özetli),
 * data/degisiklikler.json. Öğrenci numarası yalnızca bu cihazda saklanır.
 */
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const depo = {
  al(k, d) { try { const v = localStorage.getItem('pp:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  koy(k, v) { try { localStorage.setItem('pp:' + k, JSON.stringify(v)); } catch { } }
};

const GUN_ADI = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const GUN_KISA = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const AY_ADI = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const PROGRAM_AD = { TR: 'Türkçe Tıp', MT: 'Türkçe Tıp', EN: 'İngilizce Tıp' };

/* Pratik yerleri: okulun öğrenci portalındaki "1001 Pratikleri" bilgisi */
const kural = ders => ({ ...(VERI.kural_varsayilan || {}), ...((VERI.kurallar || {})[ders] || {}) });
const saatEkle = (s, n) => { const t = dk(s) + n; return String(t / 60 | 0).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };

function hat(ad) {
  const s = (ad || '').toLocaleLowerCase('tr');
  if (s.includes('anatomi') || s.includes('anatomy')) return 'var(--anatomi)';
  if (s.includes('biyokimya') || s.includes('biochem')) return 'var(--biyokimya)';
  if (s.includes('biyofizik') || s.includes('biophys')) return 'var(--biyofizik)';
  if (s.includes('biyoistatistik') || s.includes('biostat')) return 'var(--biyoistatistik)';
  if (s.includes('tıp tarihi') || s.includes('history')) return 'var(--tiptarihi)';
  if (s.includes('ortak ders') || s.includes('common')) return 'var(--ortak)';
  return 'var(--diger)';
}
const kisaDers = ad => ({ 'Tıbbi Biyokimya': 'Biyokimya', 'Biyoistatistik ve Tıp Bilişimi': 'Biyoistatistik', 'Tıp Tarihi ve Etik': 'Tıp Tarihi' }[ad] || ad);

/* tarih yardımcıları (yerel saat, Türkiye) */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const tarihten = s => { const [y, m, g] = s.split('-').map(Number); return new Date(y, m - 1, g); };
const ekle = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const pazartesi = d => ekle(d, -((d.getDay() + 6) % 7));
const dk = s => { const [h, m] = (s || '0:0').split(':').map(Number); return h * 60 + m; };
const insanTarih = s => { const d = tarihten(s); return `${d.getDate()} ${AY_ADI[d.getMonth()]} ${GUN_ADI[d.getDay()]}`; };

let VERI = null, LISTE = null, DEGISIM = [], KONTROL = {};
let durum = {
  sekme: 'bugun',
  gun: null,                       // seçili gün (ISO)
  numara: depo.al('numara', ''),
  program: depo.al('program', ''),
  grup: depo.al('grup', ''),
  gitmedim: depo.al('gitmedim', {}),
  sinavGorunum: depo.al('sinavGorunum', 'sinav'),
  durak: depo.al('durak', 'Cerrahpaşa'),       // T6 tren panelinde seçili durak
  benim: [],                       // numaranın listelerdeki oturumları
  istisna: {},                     // 'kurul|Ders' → bu derste geçerli grup (bölüm listesi standarttan farklıysa)
  listeGrubu: {}                   // 'kurul|Ders' → bölüm listesindeki grup; sonraki kurullarda da geçerli (yeni liste gelene kadar)
};

/* ---------- grup ve oturumlar ---------- */
function gruptan(no) {
  if (!VERI || !/^(09|48)\d{8}$/.test(no)) return '';
  const n = Number(no);
  for (const g of VERI.gruplar) {
    const bas = Number(g.bas), bit = g.bit ? Number(g.bit) : null;
    if (bit != null && n >= bas && n <= bit) return g.grup;
  }
  // "ve diğer öğrenciler": programın son grubu
  const ing = no.startsWith('0902');
  const acik = VERI.gruplar.filter(g => !g.bit && (g.program === 'EN') === ing);
  return acik.length ? acik[acik.length - 1].grup : '';
}
async function ozetle(no) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(LISTE.tuz + no));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 12);
}
async function benimOturumlar() {
  if (!LISTE || !durum.numara || !crypto.subtle) return [];
  const h = await ozetle(durum.numara);
  durum.istisna = {}; durum.listeGrubu = {};
  for (const l of LISTE.istisna || []) if (l.gruplar[h]) durum.istisna[`${l.kurul}|${l.ders}`] = durum.listeGrubu[`${l.kurul}|${l.ders}`] = l.gruplar[h];
  const benim = (LISTE.numara[h] || []).map(i => LISTE.oturumlar[i]);
  for (const o of benim) if (/^\d[ab]$/.test(o.grup)) durum.listeGrubu[`${o.kurul}|${o.ders}`] ??= o.grup;  // A-D alt grupları (biçim 2) a/b grubunu belirlemez
  return benim;
}
/* o kurulun listesi; yoksa aynı dersin önceki kuruldaki listesi (bölümler grupları kurul kurul değiştirmiyor); yoksa numara aralığı */
const dersGrubu = (kurul, ders) => {
  if (durum.istisna[`${kurul}|${ders}`]) return durum.istisna[`${kurul}|${ders}`];
  const onceki = Object.keys(durum.listeGrubu).filter(k => k.endsWith('|' + ders) && k.split('|')[0] < kurul).sort().pop();
  return onceki ? durum.listeGrubu[onceki] : durum.grup;
};

/* bir gün için öğrencinin pratikleri: tablo + liste + temsilci düzeltmesi */
function grupUyar(deger, grup) {
  if (!deger || deger === '-') return false;
  const v = deger.replace(/\s/g, '').toLowerCase();
  return v === grup || v === grup[0];
}
function pratikler(gun) {
  const out = [];
  const g = durum.grup;
  for (const k of VERI.pratik?.kurullar || []) {
    for (const satir of k.gunler) {
      if (satir.tarih !== gun) continue;
      for (const [ders, deger] of Object.entries(satir.degerler)) {
        const dg = dersGrubu(k.kurul, ders);
        if (!grupUyar(deger, dg)) continue;
        out.push({ ders, kurul: k.kurul, deger, grup: dg, istisna: dg !== g, kaynak: 'Pratik dönüşüm tablosu', sinav: satir.notlar?.[ders] === 'sınav' });
      }
    }
  }
  // listede bu güne oturum varsa (grup tablosundan farklı da olabilir) onu esas al
  for (const o of durum.benim) {
    if (o.tarih !== gun) continue;
    let p = out.find(x => x.ders === o.ders);
    if (!p) { p = { ders: o.ders, kurul: o.kurul, kaynak: 'Bölüm listesi' }; out.push(p); }
    Object.assign(p, { bas: o.bas, bit: o.bit, altgrup: /^\d+$/.test(String(o.alt)) ? `${o.grup}-${o.alt}` : `${o.grup}${o.alt}`, deney: o.deney || '', saatKaynak: `${o.ders} bölümünün listesi` });
  }
  // bölüm listesi o derste başka bir günü gösteriyorsa tablo satırını düşür
  for (let i = out.length - 1; i >= 0; i--) {
    const p = out[i];
    if (p.kaynak === 'Pratik dönüşüm tablosu' && durum.benim.some(o => o.ders === p.ders && o.kurul === p.kurul) && !durum.benim.some(o => o.ders === p.ders && o.tarih === gun)) out.splice(i, 1);
  }
  // sohbetteki düzene göre tahmini saat (liste ya da temsilci yoksa)
  for (const p of out) {
    if (p.bas) continue;
    const k = kural(p.ders);
    if ((k.iptal || []).includes(gun)) { p.iptal = true; continue; }
    if (k.sira === 'ab_donusumlu' && p.kurul && /^\d$/.test(p.deger || '')) {
      const sira = yapilanlar(p.ders, (p.grup || durum.grup)[0]).indexOf(gun);
      if (sira >= 0) {
        const g = p.grup || durum.grup;
        const once = siraKimde(k, sira);
        p.bas = once === 'birlikte' ? k.saatler[0] : k.saatler[g.slice(1) === once ? 0 : 1];
        p.bit = saatEkle(p.bas, k.sure || 60); p.bitTahmini = true;
        p.tahmini = true;
        p.siraNotu = once === 'birlikte' ? 'İki grup birlikte girer' : `Bu sefer önce ${g[0]}${once} girer`;
      }
    } else if (k.sira === 'liste') { p.listeBekleniyor = true;
    } else if (k.bas || k.saatler) { p.bas = k.bas || k.saatler[0]; p.bit = saatEkle(p.bas, k.sure || 60); p.bitTahmini = true; p.tahmini = !(k.dogrulanan || []).includes(gun); }
  }
  for (const p of out) { const tn = kural(p.ders).tarih_notlari?.[gun]; if (tn) p.tarihNotu = tn; }
  for (const p of out) { const kn = p.kurul && kural(p.ders).kurul_notlari?.[p.kurul]; if (kn) p.kurulNotu = kn; }
  // temsilci düzeltmeleri
  for (const d of VERI.duzeltmeler || []) {
    if (d.tarih !== gun || (d.tur && d.tur !== 'pratik')) continue;
    if (d.program !== 'hepsi' && d.program !== durum.program) continue;
    let p = out.find(x => x.ders.toLocaleLowerCase('tr') === d.ders.toLocaleLowerCase('tr'));
    const dg = p?.grup || g;
    if (d.grup !== 'hepsi' && d.grup !== dg && d.grup !== dg[0]) continue;
    if (!p && (d.durum === 'ek' || d.durum === 'değişti')) { p = { ders: d.ders, kaynak: 'Temsilci', kurul: (VERI.pratik?.kurullar || []).find(k => k.gunler.some(x => x.tarih === gun))?.kurul }; out.push(p); }  // kurul: Pratiklerim'de doğru kurulun altında sayılsın
    if (!p) continue;
    if (d.bas) { p.bas = d.bas; p.bit = d.bit || saatEkle(d.bas, kural(p.ders).sure || 60); p.bitTahmini = !d.bit; p.saatKaynak = 'Temsilci'; p.tahmini = false; p.siraNotu = ''; }
    if (d.yer) p.yer = d.yer;
    if (d.durum === 'iptal') p.iptal = true;
    if (d.tasindi) p.tasindi = d.tasindi;  // başka güne alındı: o günde gösterilir ama Pratiklerim'de sayılmaz
    if (d.not) p.not = d.not;
    p.duzeltildi = true;
  }
  return out;
}
/* k.ilk: dersin ilk pratiğinde önce giren ('a') ya da 'birlikte'; sonra her pratikte sıra değişir */
function siraKimde(k, sira) {
  const ilk0 = k.ilk;
  if (ilk0 === 'birlikte') return sira === 0 ? 'birlikte' : (sira % 2 === 1 ? 'b' : 'a');
  const ilk = ilk0 || 'a', diger = ilk === 'a' ? 'b' : 'a';
  return sira % 2 === 0 ? ilk : diger;
}
/* bir derste grubun gerçekten yapılan pratik günleri (iptal ve olay günleri hariç), sıralı.
   Bütün kurullar birlikte: sıra kurul başında sıfırlanmaz, önceki kuruldan devam eder (temsilci, 10 Kasım). */
function yapilanlar(ders, rakam) {
  const k = kural(ders), out = [];
  for (const kk of VERI.pratik?.kurullar || []) {
    for (const s of kk.gunler) {
      const v = (s.degerler[ders] || '').toLowerCase();
      if (v[0] !== rakam || (k.iptal || []).includes(s.tarih)) continue;
      if (s.olay && s.olay.dersler.includes(ders)) continue;
      if ((VERI.duzeltmeler || []).some(d => d.tarih === s.tarih && d.durum === 'iptal' && d.ders.toLocaleLowerCase('tr') === ders.toLocaleLowerCase('tr'))) continue;
      out.push(s.tarih);
    }
  }
  return out.sort();
}
function olaylar(gun) {
  const out = [];
  for (const k of VERI.pratik?.kurullar || []) for (const s of k.gunler) if (s.tarih === gun && s.olay) out.push(s.olay);
  return out;
}
function dersler(gun) {
  const p = VERI.programlar?.[durum.program];
  const out = (p?.gunler?.[gun] || []).filter(x => x.tur !== 'pratik' && x.tur !== 'olay').map(x => ({ ...x }));
  // temsilci düzeltmeleri: teorik ders iptali, saat/yer değişikliği, telafi gibi ek ders
  for (const d of VERI.duzeltmeler || []) {
    if (d.tarih !== gun || d.tur !== 'teorik' || (d.program !== 'hepsi' && d.program !== durum.program)) continue;
    let x = out.find(y => y.ders.toLocaleLowerCase('tr') === d.ders.toLocaleLowerCase('tr'));
    if (!x && d.durum === 'ek' && d.bas) { x = { ders: d.ders, tur: 'teorik' }; out.push(x); }
    if (!x) continue;
    if (d.bas) { x.bas = d.bas; x.bit = d.bit || ''; }
    for (const k of ['yer', 'abd', 'hoca', 'not']) if (d[k]) x[k] = d[k];
    if (d.durum === 'iptal') x.iptal = true;
    x.duzeltildi = true;
  }
  return out;
}
function pratikSaati(gun) {
  const p = VERI.programlar?.[durum.program]?.gunler?.[gun] || [];
  const s = p.find(x => x.tur === 'pratik');
  return s ? [s.bas, s.bit] : ['13:30', '16:15'];
}

/* ---------- görünümler ---------- */
function ustBugun() {
  const d = tarihten(durum.gun), bugun = iso(new Date());
  const pzt = pazartesi(d);
  let gunler = '';
  for (let i = 0; i < 5; i++) {
    const x = ekle(pzt, i), s = iso(x);
    const im = pratikler(s).filter(p => !p.iptal).map(p => `<i style="background:${hat(p.ders)}"></i>`).join('');
    gunler += `<button class="gun ${s === bugun ? 'bugun' : ''}" aria-pressed="${s === durum.gun}" data-gun="${s}" aria-label="${insanTarih(s)}"><span class="ad">${GUN_KISA[x.getDay()]}</span><span class="no">${x.getDate()}</span><span class="imler">${im}</span></button>`;
  }
  const baslik = durum.gun === bugun ? 'Bugün' : durum.gun === iso(ekle(new Date(), 1)) ? 'Yarın' : GUN_ADI[d.getDay()];
  const donus = durum.gun !== varsayilanGun() ? `<button class="bugune" data-bugune="1">Bugüne dön</button>` : '';
  return `<div class="basrow"><div><h1 class="gunbas">${baslik}</h1><div class="gunalt">${d.getDate()} ${AY_ADI[d.getMonth()]}${baslik === GUN_ADI[d.getDay()] ? '' : ', ' + GUN_ADI[d.getDay()]}</div></div><div class="sagust">${donus}${VERI.tren?.yonler ? `<button class="trenbtn" data-tren aria-haspopup="dialog">Tren</button>` : ''}${grupRozet()}</div></div>
  <div class="hafta"><button class="ok" data-hafta="-7" aria-label="Önceki hafta">‹</button>${gunler}<button class="ok" data-hafta="7" aria-label="Sonraki hafta">›</button></div>`;
}
/* hafta içi bugün; hafta sonu gelecek pazartesi */
function varsayilanGun() { const b = new Date(); return iso([0, 6].includes(b.getDay()) ? ekle(pazartesi(b), 7) : b); }
function grupRozet() {
  return durum.grup ? `<button class="grupbadge" data-git="ben" aria-label="Grubun ${durum.grup}. Değiştirmek için dokun" title="Grubunu değiştir"><span>Grup</span><b>${esc(durum.grup)}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>` : '';
}

function durakPratik(p, gun) {
  const [vb, ve] = pratikSaati(gun);
  const kesin = !!p.bas;
  const k = kural(p.ders);
  const bas = p.bas || vb, bit = p.bit || (p.bas ? String(Math.min(dk(p.bas) + 45, dk(ve)) / 60 | 0).padStart(2, '0') + ':' + String(Math.min(dk(p.bas) + 45, dk(ve)) % 60).padStart(2, '0') : ve);
  const yer = p.yer || k.yer || '';
  const etiket = [
    `<span class="etiket hat">${p.altgrup ? 'Alt grup ' + esc(p.altgrup) : 'Grup ' + esc(p.grup || durum.grup)}</span>`,
    !kesin ? `<span class="etiket belirsiz">${p.listeBekleniyor ? 'Liste bekleniyor' : 'Saat belli değil'}</span>` : '',
    k.onluk ? `<span class="etiket">${esc(k.onluk)}</span>` : '',
    p.sinav ? `<span class="etiket dikkat">Pratik sınavı</span>` : '',
    p.duzeltildi ? `<span class="etiket">Temsilci duyurusu</span>` : ''
  ].join('');
  return { bas, bit, tahmini: kesin && p.tahmini && !p.iptal, html: `<li class="durak pratik ${p.iptal ? 'iptal' : ''}" style="--hat:${hat(p.ders)}" data-bas="${bas}" data-bit="${bit}">
    <div class="saat">${kesin ? bas : vb}<small${kesin && p.tahmini ? ' class="tahmini-yazi"' : ''}>${kesin ? (p.tahmini ? 'tahmini' : (p.bitTahmini ? '' : (p.bit || ''))) : ve}</small></div><div class="nokta"></div>
    <div class="icerik"><div class="ders">${esc(p.ders)} pratiği${p.iptal ? ' (iptal)' : ''}</div>
    ${yer ? `<div class="alt">${esc(yer)}</div>` : ''}${p.not ? `<div class="alt">${esc(p.not)}</div>` : ''}
    <div class="etiketler">${etiket}</div>
    ${(() => { const n = [p.istisna ? `${p.ders} listesinde ${p.grup} grubundasın.` : '', p.siraNotu ? p.siraNotu + '.' : (k.not && !p.altgrup ? k.not + '.' : ''), p.tarihNotu ? p.tarihNotu + '.' : '', p.deney ? p.deney[0].toUpperCase() + p.deney.slice(1) + '.' : '', p.kurulNotu || ''].filter(Boolean).join(' '); return n ? `<div class="alt" style="margin-top:8px">${esc(n)}</div>` : ''; })()}
    </div></div></li>` };
}

/* ---------- T6 Sirkeci–Kazlıçeşme: çizelgeden sıradaki seferler ve trenin çizelgeye göre yeri ---------- */
function trenSeferleri(y, durak) {
  const T = VERI.tren, m = y.dakika[durak];
  if (m == null) return null;
  const n = Math.round((dk(y.son) - dk(y.ilk)) / T.aralik) + 1;
  return Array.from({ length: n }, (_, i) => ({ kalkis: dk(y.ilk) + i * T.aralik, burada: dk(y.ilk) + i * T.aralik + m }));
}
function trenKonum(y, sefer, simdi) {
  const T = VERI.tren, D = Object.fromEntries(T.duraklar.map(d => [d.ad, d]));
  const sira = Object.entries(y.dakika).sort((a, b) => a[1] - b[1]);
  const gecen = simdi - sefer.kalkis;
  if (gecen < 0) return `${D[sira[0][0]].den} kalkışı ${saatYaz(sefer.kalkis)}`;
  let i = 0; while (i + 1 < sira.length && sira[i + 1][1] <= gecen) i++;
  if (sira[i][1] === gecen || i + 1 >= sira.length) return `Tren şu an ${D[sira[i][0]].de}`;
  return `Tren ${sira[i][0]} ile ${sira[i + 1][0]} arasında`;
}
const saatYaz = t => String((t / 60 | 0) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
const kalanYaz = f => f <= 0 ? 'Şimdi' : f < 60 ? `${f} dk` : `${f / 60 | 0} sa${f % 60 ? ' ' + (f % 60) + ' dk' : ''}`;
function trenSatirlari() {
  const T = VERI.tren, simdi = new Date().getHours() * 60 + new Date().getMinutes();
  let satir = '', sonra = '';
  for (const y of T.yonler) {
    const l = trenSeferleri(y, durum.durak);
    if (!l) continue;
    const kalan = l.filter(x => x.burada >= simdi);
    if (!kalan.length) {
      satir += `<div class="tren-satir"><div><b>${esc(y.ad)}</b><span>Bugünkü seferler bitti</span></div><div class="tren-saat"><b>${saatYaz(l[0].burada)}</b><span>yarın ilk sefer</span></div></div>`;
      continue;
    }
    const s = kalan[0], ilkDurak = y.dakika[durum.durak] === 0;
    satir += `<div class="tren-satir"><div><b>${esc(y.ad)}</b><span>${ilkDurak ? 'Bu duraktan kalkar' : esc(trenKonum(y, s, simdi))}</span></div><div class="tren-saat"><b>${saatYaz(s.burada)}</b><span>${kalanYaz(s.burada - simdi)}</span></div></div>`;
    sonra += `<p><b>${esc(y.ad)}</b>, sonraki: ${kalan.slice(1, 4).map(x => saatYaz(x.burada)).join(', ') || 'bu son sefer'}${kalan.length > 1 ? `. Son sefer ${saatYaz(l[l.length - 1].burada)}` : ''}</p>`;
  }
  return { satir, sonra };
}
/* Tren paneli: üstteki "Tren" düğmesiyle alttan açılır; programın üstünde yer kaplamaz */
function trenPanelIcerik() {
  const { satir, sonra } = trenSatirlari();
  const secenek = VERI.tren.duraklar.map(d => `<option${d.ad === durum.durak ? ' selected' : ''}>${esc(d.ad)}</option>`).join('');
  return `<div class="panel-bas"><h2 id="trenBaslik"><span class="tren-hat">T6</span> Sirkeci–Kazlıçeşme</h2><button class="panel-kapat" data-panelkapat aria-label="Kapat">Kapat</button></div>
    <label class="tren-durak">Durak <select data-durak>${secenek}</select></label>
    <div class="tren-satirlar" aria-live="polite">${satir}</div>
    <div class="tren-sonra">${sonra}</div>
    <p class="ipucu">Saatler hattın sefer çizelgesinden: her gün 06:00–23:00 arası 25 dakikada bir. Tren konumu canlı değil, çizelgeye göre hesaplanır.</p>`;
}
function trenAc() {
  let d = $('#trenPanel');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'trenPanel'; d.className = 'panel'; d.setAttribute('aria-labelledby', 'trenBaslik');
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-panelkapat]')) d.close(); });
    d.addEventListener('change', e => { if (e.target.matches('[data-durak]')) { durum.durak = e.target.value; depo.koy('durak', durum.durak); trenYenile(); } });
    document.body.append(d);
  }
  d.innerHTML = trenPanelIcerik();
  d.showModal();
}
function trenYenile() {
  const k = $('#trenPanel');
  if (!k?.open) return;
  const { satir, sonra } = trenSatirlari();
  $('.tren-satirlar', k).innerHTML = satir;
  $('.tren-sonra', k).innerHTML = sonra;
}

function gorBugun() {
  const gun = durum.gun;
  const ol = olaylar(gun);
  const pr = pratikler(gun);
  const ds = dersler(gun);
  const duraklar = [];
  for (const x of ds) {
    const bit = x.bit || saatEkle(x.bas, 40);
    duraklar.push({ bas: x.bas, bit, html: `<li class="durak ${x.tur === 'ortak' ? 'ara' : ''} ${x.iptal ? 'iptal' : ''}" style="--hat:${hat(x.abd || x.ders)}" data-bas="${x.bas}" data-bit="${bit}"><div class="saat">${x.bas}<small>${x.bit || ''}</small></div><div class="nokta"></div><div class="icerik"><div class="ders">${esc(x.ders)}${x.iptal ? ' (iptal)' : ''}</div><div class="alt">${esc([kisaDers(x.abd), x.hoca, x.yer].filter(Boolean).join(', '))}</div>${(x.not || /panel/i.test(x.ders)) ? `<div class="alt">${esc(x.not || 'Panel: yoklama alınıyor')}</div>` : ''}${x.duzeltildi ? `<div class="etiketler"><span class="etiket">Temsilci duyurusu</span></div>` : ''}</div></li>` });
  }
  for (const p of pr) duraklar.push(durakPratik(p, gun));
  duraklar.sort((a, b) => dk(a.bas) - dk(b.bas));

  let h = '';
  const gunSinav = sinavlar().filter(o => o.tarih === gun);
  for (const o of gunSinav) h += `<div class="serit${o.tur === 'tatil' || o.tur === 'toren' ? ' bilgi' : ''}" role="status">${esc(o.baslik)}${o.saat ? ', ' + esc(o.saat) : (o.tur === 'tatil' || o.tur === 'toren' ? '' : ', saat henüz duyurulmadı')}</div>`;
  for (const o of ol.filter(o => !(gunSinav.length && /SINAV|BAYRAM|TÖREN|YILBAŞI/.test(o.ad)))) h += `<div class="serit" role="status">${esc(olayAdi(o.ad))}${o.dersler?.length && o.dersler.length < 4 ? ': ' + esc(o.dersler.join(', ')) : ''}</div>`;
  if (!VERI.programlar?.[durum.program]) h += `<div class="serit bilgi">Ders programı yüklenemedi, sadece pratikler gösteriliyor.</div>`;
  if (duraklar.length) h += `<ol class="guzergah">${duraklar.map(d => d.html).join('')}</ol>`;
  else if (!ol.length) h += `<div class="bos"><b>${[0, 6].includes(tarihten(gun).getDay()) ? 'Hafta sonu' : 'Ders yok'}</b></div>`;
  if (duraklar.some(d => d.tahmini)) h += `<p class="ipucu">"Tahmini" yazan saatler önceki pratiklerin sırasına göre hesaplandı; kesin saat duyurulunca değişir.</p>`;
  h += `<p class="guncel">Program son değişti: ${zamanFark(VERI.guncelleme)}</p>`;
  return h;
}
function olayAdi(a) {
  return a.replace(/ARASINAVI/, 'ara sınavı').replace(/BİTİRME SINAVI/, 'bitirme sınavı').replace(/DOĞAL AFET/, 'Pratik iptal (doğal afet)').replace(/BAYRAMI/, 'Bayramı').replace(/YILBAŞI/, 'Yılbaşı').replace(/BEYAZ ÖNLÜK TÖRENİ/, 'Beyaz önlük töreni');
}
function siradaki(duraklar) {
  const simdi = new Date(), m = simdi.getHours() * 60 + simdi.getMinutes();
  const su = duraklar.find(d => dk(d.bas) <= m && m < dk(d.bit)) || duraklar.find(d => dk(d.bas) > m);
  if (!su) return '';
  const el = document.createElement('div'); el.innerHTML = su.html;
  const ders = el.querySelector('.ders')?.textContent || '', alt = el.querySelector('.alt')?.textContent || '';
  const hatRenk = el.firstElementChild.style.getPropertyValue('--hat');
  const fark = dk(su.bas) - m;
  const ne = fark > 0 ? (fark < 60 ? `${fark} dk sonra` : `${Math.floor(fark / 60)} sa ${fark % 60 ? (fark % 60) + ' dk ' : ''}sonra`) : 'Şimdi';
  return `<section class="siradaki" style="--hat:${hatRenk}" aria-label="Sıradaki"><div class="ne">${ne}, ${su.bas}</div><div class="baslik">${esc(ders)}</div>${alt ? `<div class="ayrinti"><span>${esc(alt)}</span></div>` : ''}</section>`;
}
function zamanFark(isoz) {
  if (!isoz) return 'bilinmiyor';
  const f = Math.round((Date.now() - new Date(isoz)) / 60000);
  if (f < 2) return 'az önce';
  if (f < 60) return `${f} dakika önce`;
  if (f < 1440) return `${Math.round(f / 60)} saat önce`;
  return new Date(isoz).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

/* Pratiklerim: ders ders bütün oturumlar + devamsızlık hakkı */
/* ders başına en fazla 1 hak; tek pratiği olan derste hak yok. Kurul toplamında her 5 pratik için 1 hak. */
function hakHesap(n) { return n <= 1 ? 0 : n < 5 ? 1 : Math.floor(n / 5); }  // temsilci: 5'ten azsa 1 hak, 5 ve fazlasında %80 devam; tek pratikte hak yok
function gorPratik() {
  const bugun = iso(new Date());
  const gruplu = {};
  const tum = new Set();
  for (const k of VERI.pratik?.kurullar || []) for (const s of k.gunler) tum.add(s.tarih);
  for (const o of durum.benim) tum.add(o.tarih);
  for (const t of [...tum].sort()) for (const p of pratikler(t)) {
    if (p.tasindi) continue;
    const a = `${p.kurul || ''}|${p.ders}`;
    (gruplu[a] = gruplu[a] || []).push({ ...p, tarih: t });
  }
  const kurullar = [...new Set(Object.keys(gruplu).map(k => k.split('|')[0]))];
  const aktif = kurullar.find(k => Object.entries(gruplu).some(([a, l]) => a.startsWith(k + '|') && l.some(p => p.tarih >= bugun))) || kurullar[kurullar.length - 1];
  let h = '';
  for (const kurul of kurullar.sort((a, b) => (a === aktif ? -1 : b === aktif ? 1 : (b > aktif) - (a > aktif) || a.localeCompare(b)))) {
    const satirlar = Object.entries(gruplu).filter(([a]) => a.startsWith(kurul + '|'));
    const kurulToplam = satirlar.reduce((t, [, l]) => t + l.length, 0);  // iptal edilenin telafisi olacak, toplamda sayılır
    const kurulHak = Math.floor(kurulToplam / 5);  // kuruldaki bütün pratiklerin %80'ine katılmak gerekir
    const kurulKullanilan = satirlar.reduce((t, [, l]) => t + l.filter(p => !p.iptal && durum.gitmedim[`${p.tarih}|${p.ders}`]).length, 0);
    const kurulBitti = satirlar.every(([, l]) => l.every(p => p.tarih < bugun));
    h += `<details class="bolum kurul" ${kurul === aktif ? 'open' : ''}><summary><h2>${esc(kurul)} kurulu${kurul === aktif ? '' : kurulBitti ? ' <small>bitti</small>' : ' <small>yaklaşan</small>'}</h2></summary><p>${kurulToplam} pratik, kurulda toplam ${kurulHak} devamsızlık hakkı${kurulKullanilan ? `, ${kurulKullanilan} kullandın, ${Math.max(kurulHak - kurulKullanilan, 0)} kaldı` : ''}.</p>`;
    for (const [a, l] of satirlar) {
      const ders = a.split('|')[1];
      const gecerli = l;  // iptaller de sayılır (telafi yapılacak)
      const hak = hakHesap(gecerli.length);
      const kullanilan = gecerli.filter(p => durum.gitmedim[`${p.tarih}|${p.ders}`]).length;
      const kalan = Math.min(hak - kullanilan, kurulHak - kurulKullanilan);
      h += `<div class="kart" style="--hat:${hat(ders)}"><div class="hak"><div class="say">${Math.max(kalan, 0)}<small>hak</small></div><div><b>${esc(ders)}</b><div class="ipucu">${gecerli.length} pratik, ${hak ? 'bu derste en fazla ' + hak + ' hak' : 'hak yok, gitmek zorunlu'}${kalan < 0 ? '. Hakkın bitti' : ''}</div></div></div>
      <div class="cubuk">${gecerli.map(p => `<i class="${durum.gitmedim[`${p.tarih}|${p.ders}`] ? 'gitmedi' : p.tarih < bugun ? 'gitti' : p.tarih === bugun ? 'bugun' : ''}"></i>`).join('')}</div>
      <div style="margin-top:6px">${l.map(p => { const anahtar = `${p.tarih}|${p.ders}`; const [vb, ve] = pratikSaati(p.tarih); return `<div class="satir"><div class="tarih">${tarihten(p.tarih).getDate()} ${AY_ADI[tarihten(p.tarih).getMonth()].slice(0, 3)}<small>${GUN_KISA[tarihten(p.tarih).getDay()]}</small></div><div class="ne"><b>${p.iptal ? 'İptal' : (p.bas ? (p.bit && !p.bitTahmini ? p.bas + '–' + p.bit : p.bas + (p.tahmini ? ', tahmini' : '')) : vb + '–' + ve)}</b><span>${[p.altgrup ? 'Alt grup ' + esc(p.altgrup) : '', p.sinav ? 'Pratik sınavı' : ''].filter(Boolean).join(', ')}</span></div>${p.tarih <= bugun && !p.iptal ? `<button class="secim" data-gitmedim="${esc(anahtar)}" aria-pressed="${!!durum.gitmedim[anahtar]}">Gitmedim</button>` : '<span></span>'}</div>`; }).join('')}</div></div>`;
    }
    h += `</details>`;
  }
  h += `<p class="ipucu">Devamsızlık (temsilci): bir derste 5 ya da daha fazla pratik varsa %80 devam zorunlu, 5'ten azsa 1 hak var. Kuruldaki bütün pratiklerin de %80'ine katılmak gerekir. İptal edilen pratiğin telafisi yapılır, toplamda sayılır. Tek pratiği olan derse gitmek zorunlu. Raporlu gün devamsızlıktan sayılmaz; rapor pratiğin asistanına verilir. Pratik sınavı olan ders kendi kuralını koyabilir. Panel derslerde de resmi yoklama alınıyor; devam pratikler gibi takip ediliyor.</p>`;
  return h;
}

/* ---------- sınavlar ve önemli tarihler ---------- */
const TUR_AD = { ara: 'ara sınavı', final: 'final sınavı', butunleme: 'bütünleme sınavı', sinav: 'sınavı' };
function tatilAdi(m) {
  const p = m.match(/\(([^)]+)\)/);
  let t = p ? p[1] : m.replace(/^\s*\d{1,2}\s+\S+(\s+20\d\d)?(\s+(PAZARTES[İI]|SALI|ÇARŞAMBA|PERŞEMBE|CUMA|CUMARTES[İI]|PAZAR))?\s*:?\s*/i, '');
  const kucukKal = new Set(['ve', 'and', 'of', 'the']);
  return t.toLocaleLowerCase('tr').split(/\s+/).map((w, i) => i && kucukKal.has(w) ? w : w.charAt(0).toLocaleUpperCase('tr') + w.slice(1)).join(' ');
}
/* ardışık günlerdeki aynı tatili tek satırda topla: "8–12 Mart Ramazan Bayramı" */
function tatilGrupla(liste) {
  const kok = b => b.toLocaleLowerCase('tr').replace(/\s*(arifesi|eve)\b/g, '').replace(/\s*\d+\.\s*gün.*$/, '').replace(/\s*day\s*\d.*$/, '').replace(/\s*\/.*$/, '').trim();
  const out = [];
  for (const o of liste) {
    const son = out[out.length - 1];
    if (son && son.tur === o.tur && kok(son.baslik) === kok(o.baslik) && (tarihten(o.tarih) - tarihten(son.bitis || son.tarih)) / 86400000 <= 3) {
      son.bitis = o.tarih;
      if (!/arife|eve/i.test(o.baslik)) son.baslik = o.baslik.replace(/\s*\d+\.\s*Gün.*$|\s*Day\s*\d.*$|\s*\/.*$/i, '');
    } else out.push({ ...o });
  }
  // arife gününde ders varsa yalnızca öğleden sonra tatildir
  for (const g of out) {
    const arife = liste.find(o => o.tarih >= g.tarih && o.tarih <= (g.bitis || g.tarih) && /arife|eve/i.test(o.baslik));
    if (arife && dersler(arife.tarih).length) { const d = tarihten(arife.tarih); g.not = `${d.getDate()} ${AY_ADI[d.getMonth()]} yalnızca öğleden sonra`; }
  }
  return out;
}
function sinavlar() {
  const out = [];
  const prog = VERI.programlar?.[durum.program];
  for (const o of prog?.onemli || []) {
    if (o.tur === 'tatil' || o.tur === 'toren') {
      out.push({ tarih: o.tarih, tur: o.tur, baslik: o.tur === 'toren' ? 'Beyaz Önlük Töreni' : tatilAdi(o.metin), kaynak: 'Ders programı' });
    } else {
      out.push({ tarih: o.tarih, tur: 'kurul', baslik: `${o.kurul ? o.kurul + ' kurulu ' : ''}${TUR_AD[o.tur] || 'sınavı'}`, saat: o.saat,
                 saatNotu: o.saat ? 'Programdaki saat; son hafta kesinleşir' : '', kaynak: 'Ders programı' });
    }
  }
  for (const o of VERI.ortak_sinavlar || []) {
    out.push({ tarih: o.tarih, tur: 'ortak', baslik: `${o.ders} ${TUR_AD[o.tur] || 'sınavı'}`, saat: o.saat, not: o.secmeli ? 'Seçmeli ders' : '', kaynak: 'Ortak Dersler Bölümü' });
  }
  // grubun pratik sınavları (okulun pratik tablosu)
  for (const k of VERI.pratik?.kurullar || []) for (const g of k.gunler) for (const [ders, n] of Object.entries(g.notlar || {})) {
    if (n === 'sınav' && grupUyar(g.degerler[ders], dersGrubu(k.kurul, ders))) out.push({ tarih: g.tarih, tur: 'pratik', baslik: `${ders} pratik sınavı`, kaynak: 'Pratik dönüşüm tablosu' });
  }
  // temsilci: Düzeltmeler tablosunda "sınav" geçen satırlar saati/yeri günceller ya da yeni sınav ekler
  for (const d of VERI.duzeltmeler || []) {
    if (!/s[ıi]nav/i.test(d.ders) || (d.program !== 'hepsi' && d.program !== durum.program)) continue;
    let o = out.find(x => x.tarih === d.tarih && x.tur !== 'tatil' && x.tur !== 'toren' && (x.tur === 'kurul' || x.baslik.toLocaleLowerCase('tr').includes(d.ders.toLocaleLowerCase('tr').replace(/\s*s[ıi]nav[ıi]?/i, ''))));
    if (!o) { o = { tarih: d.tarih, tur: 'kurul', baslik: d.ders, kaynak: 'Temsilci' }; out.push(o); }
    if (d.durum === 'iptal') o.iptal = true;
    if (d.bas) { o.saat = d.bas; o.saatNotu = 'Temsilci duyurdu'; }
    if (d.yer) o.yer = d.yer;
    if (d.not) o.not = d.not;
  }
  return out.sort((a, b) => (a.tarih + (a.saat || '')).localeCompare(b.tarih + (b.saat || '')));
}
function kalanGun(t) { return Math.round((tarihten(t) - tarihten(iso(new Date()))) / 86400000); }
function kalanYazi(n) { return n === 0 ? 'Bugün' : n === 1 ? 'Yarın' : n < 0 ? `${-n} gün önce` : `${n} gün kaldı`; }
function sinavSatiri(o) {
  const d = tarihten(o.tarih), n = kalanGun(o.tarih);
  const alt = [o.saat ? o.saat : (o.tur === 'tatil' || o.tur === 'toren' ? '' : 'Saat henüz duyurulmadı'), o.yer, o.saatNotu, o.not, n >= 0 && n <= 90 ? kalanYazi(n) : ''].filter(Boolean).join(', ');
  const b = o.bitis ? tarihten(o.bitis) : null;
  const tarihMetni = b ? `${d.getDate()}–${b.getDate()} ${AY_ADI[b.getMonth()].slice(0, 3)}` : `${d.getDate()} ${AY_ADI[d.getMonth()].slice(0, 3)}`;
  return `<div class="satir sinav ${o.tur} ${n < 0 ? 'gecti' : ''}"><div class="tarih">${tarihMetni}<small>${b ? (b - d) / 86400000 + 1 + ' gün' : GUN_KISA[d.getDay()]}</small></div>
    <div class="ne"><b>${esc(o.baslik)}${o.iptal ? ' (iptal)' : ''}</b>${alt ? `<span>${esc(alt)}</span>` : ''}</div>
    </div>`;
}
function gorSinavlar() {
  const tum = sinavlar(), bugun = iso(new Date());
  const gorunum = durum.sinavGorunum || 'sinav';
  let h = `<div class="ikili-sec" role="tablist" aria-label="Görünüm">
    <button role="tab" data-sinavgor="sinav" aria-selected="${gorunum === 'sinav'}">Sınavlar</button>
    <button role="tab" data-sinavgor="tatil" aria-selected="${gorunum === 'tatil'}">Tatil ve törenler</button></div>`;
  const kart = (o, ust) => {
    const n = kalanGun(o.tarih), d = tarihten(o.tarih), b = o.bitis ? tarihten(o.bitis) : null;
    const tarihMetni = b ? `${d.getDate()}–${b.getDate()} ${AY_ADI[b.getMonth()]}` : `${d.getDate()} ${AY_ADI[d.getMonth()]} ${GUN_ADI[d.getDay()]}`;
    const ikinci = o.tur === 'tatil' || o.tur === 'toren' ? (o.not || '') : (o.saat || 'Saat henüz duyurulmadı');
    return `<section class="siradaki sinavkart ${o.tur === 'tatil' || o.tur === 'toren' ? 'tatilkart' : ''}"><div class="ne">${ust}</div><div class="baslik">${esc(o.baslik)}</div>
      <div class="ayrinti"><span>${tarihMetni}</span>${ikinci ? `<span>${esc(ikinci)}</span>` : ''}</div>
      <div class="sayac">${n === 0 ? 'Bugün' : n === 1 ? 'Yarın' : `<b>${n}</b> gün`}</div></section>`;
  };
  if (gorunum === 'sinav') {
    const sinav = tum.filter(o => o.tur !== 'tatil' && o.tur !== 'toren');
    const but = sinav.filter(o => o.tarih >= bugun && !o.iptal && /bütünleme/.test(o.baslik));
    const gelecek = sinav.filter(o => o.tarih >= bugun && !o.iptal && !/bütünleme/.test(o.baslik));
    if (gelecek[0]) h += kart(gelecek[0], 'Sıradaki sınav');
    if (VERI.ortak_gorsel_degisti) h += `<div class="serit bilgi">Ortak ders sınav tarihleri görseli güncellendi; aşağıdaki ortak ders tarihleri kontrol edilene kadar eski olabilir.</div>`;
    h += `<section class="bolum"><h2>Yaklaşan sınavlar</h2><div class="kart">${gelecek.map(sinavSatiri).join('') || '<div class="bos"><b>Yaklaşan sınav yok</b></div>'}</div></section>`;
    if (but.length) h += `<details class="bolum gecmis"><summary>Bütünleme sınavları (${but.length})</summary><div class="kart">${but.map(sinavSatiri).join('')}</div></details>`;
    const gecmis = sinav.filter(o => o.tarih < bugun).reverse();
    if (gecmis.length) h += `<details class="bolum gecmis"><summary>Geçmiş sınavlar (${gecmis.length})</summary><div class="kart">${gecmis.map(sinavSatiri).join('')}</div></details>`;
    h += `<p class="ipucu">Kurul sınavlarının saati önce yaklaşık verilir, son hafta kesinleşir. Kesin saat duyurulunca burada görünür.</p>`;
  } else {
    const tatil = tatilGrupla(tum.filter(o => o.tur === 'tatil' || o.tur === 'toren')).filter(o => (o.bitis || o.tarih) >= bugun);
    if (tatil[0]) h += kart(tatil[0], tatil[0].tur === 'toren' ? 'Sıradaki tören' : 'Sıradaki tatil');
    h += `<section class="bolum"><h2>Tatiller ve törenler</h2><div class="kart">${tatil.map(sinavSatiri).join('') || '<div class="bos"><b>Yaklaşan tatil yok</b></div>'}</div></section>`;
  }
  return h;
}

/* aynı güncellemede bir ders bir yerden çıkıp başka yere eklendiyse tek satır: "taşındı" */
function degisimGrupla(liste) {
  const cikan = /^(\d\d:\d\d) (.+) programdan çıktı$/, eklenen = /^(\d\d:\d\d) (.+?) eklendi(?: \((.*)\))?$/;
  const kullanildi = new Set(), out = [];
  liste.forEach((d, i) => {
    if (kullanildi.has(i)) return;
    const c = d.ne.match(cikan);
    if (c) {
      const j = liste.findIndex((e, k) => !kullanildi.has(k) && k !== i && e.zaman === d.zaman && e.program === d.program && (e.ne.match(eklenen) || [])[2] === c[2]);
      if (j >= 0) {
        const e = liste[j].ne.match(eklenen); kullanildi.add(j);
        const a = tarihten(d.tarih), b = tarihten(liste[j].tarih);
        out.push({ ...d, tarih: null, ne: `${c[2]} taşındı: ${a.getDate()} ${AY_ADI[a.getMonth()]} ${c[1]} → ${b.getDate()} ${AY_ADI[b.getMonth()]} ${e[1]}` });
        return;
      }
    }
    out.push(d);
  });
  return out;
}
function gorDegisen() {
  const liste = degisimGrupla(DEGISIM.filter(d => !d.program || d.program === durum.program));
  let h = '';
  if (!liste.length) h += `<div class="kart bos"><b>Henüz değişiklik yok</b></div>`;
  else h += `<div class="kart">${liste.slice(0, 80).map(d => `<div class="degisim" style="--hat:${hat(d.ders || '')}"><i></i><div><div>${d.tarih ? '<b>' + esc(insanTarih(d.tarih)) + '</b>, ' : ''}${esc(d.ne)}</div><div class="zaman">${esc(zamanFark(d.zaman))}, ${esc(d.kaynak)}</div></div></div>`).join('')}</div>`;
  return h;
}

function KAYNAKLAR() { let h = '';
  h += `<section class="bolum"><h2>Kaynaklar</h2><div class="kart">${(VERI.kaynaklar || []).map(k => `<div class="satir iki"><div class="ne"><b>${esc(k.ad)}</b><span>Son değişiklik: ${esc(zamanFark(k.degisti))}</span></div>${k.url ? `<a href="${esc(k.url)}" target="_blank" rel="noopener">Aç</a>` : '<span></span>'}</div>`).join('')}</div></section>`;
  return h; }
function gorBen() {
  const takvim = durum.grup ? new URL(`data/takvim/${durum.program}-${durum.grup}.ics`, location.href).href : '';
  return `<section class="bolum"><h2>Numaran</h2>
  <div class="kart" style="display:grid;gap:14px">${formNumara()}</div></section>
  ${takvim ? `<section class="bolum"><h2>Takvime ekle</h2><p>Program değişince takvimin de güncellenir.</p><div class="kart" style="display:grid;gap:10px">
  <a class="dugme" style="text-align:center;text-decoration:none" href="${esc(takvim.replace(/^https?:/, 'webcal:'))}">Takvime ekle</a>
  <div class="kopya"><input readonly value="${esc(takvim)}" aria-label="Takvim adresi"><button class="dugme ikincil" data-kopyala="${esc(takvim)}">Kopyala</button></div>
  <div class="ipucu">Android: Google Takvim → Ayarlar → Takvim ekle → URL ile.</div></div></section>` : ''}
  ${KAYNAKLAR()}
  <section class="bolum"><h2>Hakkında</h2><p>Okulun pratik tablosu, Drive'daki ders programı, bölüm listeleri ve temsilcinin düzeltmeleri 15 dakikada bir kontrol edilir. Numaran sadece bu telefonda kalır.</p></section>`;
}
function formNumara(ilk) {
  return `<form id="numform" class="alan" novalidate>
    <label for="no">Öğrenci numaran</label>
    <input id="no" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="0901260…" value="${esc(durum.numara)}">
    <div class="ipucu">Numaran sadece bu telefonda kalır.</div>
    <div class="hata" id="nohata" hidden></div>
    <button class="dugme" type="submit">${ilk ? 'Devam' : 'Kaydet'}</button></form>`;
}
function gorKarsilama() {
  return `<div class="karsilama"><div><h1>Ders ve pratik programın</h1></div>
  <p>Cerrahpaşa Tıp 1. sınıf. Numaranı gir, grubunun programını gör.</p>
  <div class="kart" style="display:grid;gap:14px">${formNumara(true)}</div></div>`;
}

/* ---------- çizim ve olaylar ---------- */
function ciz() {
  const ust = $('#ust'), ana = $('#ana'), alt = $('#alt');
  if (!VERI || !VERI.gruplar) { ust.innerHTML = ''; alt.hidden = true; ana.innerHTML = `<div class="bos"><b>Program alınamadı</b>Sunucuya ulaşılamadı. İnternet açıksa farklı bir ağ (Wi-Fi yerine mobil veri ya da tersi) dene.<br><button class="dugme" id="tekrar">Tekrar dene</button></div>`; $('#tekrar').onclick = () => { ana.innerHTML = '<div class="bos">Yükleniyor…</div>'; yukle(); }; return; }
  if (!durum.grup) { ust.innerHTML = ''; alt.hidden = true; ana.innerHTML = gorKarsilama(); bagla(); return; }
  alt.hidden = false;
  alt.querySelectorAll('button').forEach(b => b.dataset.sekme === durum.sekme ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  ust.innerHTML = durum.sekme === 'bugun' ? ustBugun() : `<div class="basrow"><div><h1 class="gunbas">${{ pratik: 'Pratiklerim', sinav: 'Sınavlar', degisen: 'Değişenler', ben: 'Ben' }[durum.sekme]}</h1><div class="gunalt">${esc(PROGRAM_AD[durum.program] || '')}</div></div>${grupRozet()}</div>`;
  ana.innerHTML = (navigator.onLine === false ? `<div class="serit bilgi">İnternet yok; son kaydedilen program gösteriliyor.</div>` : '') + { bugun: gorBugun, pratik: gorPratik, sinav: gorSinavlar, degisen: gorDegisen, ben: gorBen }[durum.sekme]();
  isaretleSimdi();
  bagla();
}
function isaretleSimdi() {
  document.querySelectorAll('.sonraki-etiket').forEach(e => e.remove());
  if (durum.gun !== iso(new Date())) return;
  const m = new Date().getHours() * 60 + new Date().getMinutes();
  let isaretli = false;
  document.querySelectorAll('.durak').forEach(d => {
    const b = dk(d.dataset.bas), e = dk(d.dataset.bit);
    d.classList.toggle('gecti', e <= m);
    d.classList.toggle('simdi', b <= m && m < e);
    if (!isaretli && e > m && !d.classList.contains('iptal')) {
      isaretli = true;
      const fark = b - m;
      const metin = fark <= 0 ? 'Şimdi' : fark < 60 ? `${fark} dk sonra` : `${Math.floor(fark / 60)} sa ${fark % 60 ? (fark % 60) + ' dk ' : ''}sonra`;
      d.querySelector('.icerik')?.insertAdjacentHTML('afterbegin', `<div class="sonraki-etiket">${metin}</div>`);
    }
  });
}
function bagla() {
  document.querySelectorAll('[data-gun]').forEach(b => b.onclick = () => { durum.gun = b.dataset.gun; ciz(); });
  document.querySelectorAll('[data-bugune]').forEach(b => b.onclick = () => { durum.gun = varsayilanGun(); ciz(); window.scrollTo({ top: 0 }); });
  document.querySelectorAll('[data-sinavgor]').forEach(b => b.onclick = () => { durum.sinavGorunum = b.dataset.sinavgor; depo.koy('sinavGorunum', durum.sinavGorunum); ciz(); window.scrollTo({ top: 0 }); });
  document.querySelectorAll('[data-hafta]').forEach(b => b.onclick = () => { durum.gun = iso(ekle(tarihten(durum.gun), +b.dataset.hafta)); ciz(); });
  document.querySelectorAll('[data-tren]').forEach(b => b.onclick = trenAc);
  document.querySelectorAll('[data-git]').forEach(b => b.onclick = () => sekmeyeGit(b.dataset.git));
  document.querySelectorAll('[data-gitmedim]').forEach(b => b.onclick = () => {
    const k = b.dataset.gitmedim; if (durum.gitmedim[k]) delete durum.gitmedim[k]; else durum.gitmedim[k] = 1;
    depo.koy('gitmedim', durum.gitmedim); ciz();
  });
  document.querySelectorAll('[data-program]').forEach(b => b.onclick = () => {
    durum.program = b.dataset.program; b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  });
  document.querySelectorAll('[data-kopyala]').forEach(b => b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.dataset.kopyala); b.textContent = 'Kopyalandı'; } catch { b.previousElementSibling.select(); }
  });
  const f = $('#numform');
  if (f) f.onsubmit = async e => {
    e.preventDefault();
    const no = $('#no').value.replace(/\D/g, '');
    const hata = $('#nohata');
    if (no.length !== 10) { hata.hidden = false; hata.textContent = 'Numara 10 haneli olmalı.'; return; }
    const g = gruptan(no);
    if (!g) { hata.hidden = false; hata.textContent = 'Bu numara 1. sınıf listesinde yok.'; return; }
    durum.numara = no; durum.grup = g;
    durum.program = no.startsWith('0902') ? 'EN' : 'TR';
    depo.koy('numara', no); depo.koy('grup', g); depo.koy('program', durum.program);
    durum.benim = await benimOturumlar();
    durum.sekme = 'bugun'; ciz(); window.scrollTo({ top: 0 });
  };
}
function sekmeyeGit(s) { if (s === 'bugun' && durum.sekme === 'bugun') durum.gun = varsayilanGun(); durum.sekme = s; ciz(); window.scrollTo({ top: 0 }); }
$('#alt').addEventListener('click', e => { const b = e.target.closest('[data-sekme]'); if (b) sekmeyeGit(b.dataset.sekme); });

async function yukle() {
  // Yavaş ya da kararsız bağlantıda 3 deneme; hepsi olmazsa telefondaki son kayıt
  const al = async (y, d) => {
    for (let k = 0; k < 3; k++) {
      try {
        const ip = new AbortController(), t = setTimeout(() => ip.abort(), 12000);
        const r = await fetch(y, { cache: 'no-cache', signal: ip.signal }); clearTimeout(t);
        if (r.ok) return await r.json();
      } catch {}
      await new Promise(c => setTimeout(c, 1500 * (k + 1)));
    }
    try { const m = await caches.match(y, { ignoreSearch: true }); if (m) return await m.json(); } catch {}
    return d;
  };
  [VERI, LISTE, DEGISIM] = await Promise.all([al('data/veri.json', {}), al('data/liste.json', { numara: {}, oturumlar: [] }), al('data/degisiklikler.json', [])]);
  durum.gun = durum.gun || varsayilanGun();
  if (durum.numara) durum.benim = await benimOturumlar();
  ciz();
}
yukle();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
addEventListener('online', () => ciz()); addEventListener('offline', () => ciz());
setInterval(() => { if (durum.sekme === 'bugun') isaretleSimdi(); }, 60000);
setInterval(() => { if (!document.hidden) trenYenile(); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) yukle(); });
