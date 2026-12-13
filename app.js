/* =====================================================================
   OPR UMUM — One Page Report tanpa log masuk
   ---------------------------------------------------------------------
   Semua data kekal dalam pelayar peranti ini (localStorage + IndexedDB).
   Satu-satunya data yang keluar ialah PDF + alamat emel penerima, dan
   hanya bila pengguna memilih mod e-mel serta URL_EMEL telah ditetapkan.
   Data pengguna dipapar guna textContent sahaja, bukan innerHTML.
   ===================================================================== */
'use strict';

const $ = (id) => document.getElementById(id);
const CFG = window.OPR_CONFIG || {};
const KUNCI = { jenis: 'opr_jenis', mod: 'opr_mod', emel: 'opr_emel', sekolah: 'opr_sekolah', semasa: 'opr_semasa', aiSetuju: 'opr_ai_setuju' };
const MAKS_GAMBAR = 6;
const POLA_EMEL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}$/;
const POLA_URL_BACKEND = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
const URL_BACKEND = POLA_URL_BACKEND.test(CFG.URL_BACKEND || CFG.URL_EMEL || '') ? (CFG.URL_BACKEND || CFG.URL_EMEL) : '';
/* Bila halaman dihidang oleh Apps Script sendiri (HtmlService), backend dipanggil terus
   melalui google.script.run dan URL_BACKEND tidak diperlukan. */
const DALAM_GAS = !!(window.google && window.google.script && window.google.script.run);
const ADA_BACKEND = DALAM_GAS || !!URL_BACKEND;
const MEDAN_AI = ['objektif', 'perincian', 'kekuatan', 'penambahbaikan', 'rumusan'];

/* Jenis laporan hanya menukar label; struktur data sama untuk semua. */
const JENIS = {
  KOKURIKULUM: { nama: 'Kokurikulum', tajuk: 'Nama program / pertandingan', unit: 'Unit kokurikulum', peserta: 'Murid' },
  KELAS:       { nama: 'Kelas', tajuk: 'Nama aktiviti kelas', unit: 'Kelas', peserta: 'Murid' },
  MAJLIS:      { nama: 'Majlis / Acara', tajuk: 'Nama majlis / acara', unit: 'Jawatankuasa', peserta: 'Peserta' },
  SUBJEK:      { nama: 'Mata Pelajaran', tajuk: 'Nama aktiviti / intervensi', unit: 'Mata pelajaran', peserta: 'Murid' },
  AKADEMIK:    { nama: 'Akademik', tajuk: 'Nama program akademik', unit: 'Bidang / panitia', peserta: 'Murid' },
  PENTADBIRAN: { nama: 'Pentadbiran', tajuk: 'Nama aktiviti / urusan', unit: 'Unit pentadbiran', peserta: 'Peserta' },
  HEM:         { nama: 'Hal Ehwal Murid', tajuk: 'Nama program / intervensi', unit: 'Unit HEM', peserta: 'Murid' },
  BERTUGAS:    { nama: 'Guru Bertugas Mingguan', tajuk: 'Tajuk laporan / minggu bertugas', unit: 'Minggu bertugas', peserta: 'Kehadiran murid' }
};
/* Jenis tambahan yang dicipta pengguna. Disimpan dalam peranti sebagai senarai nama;
   kodnya ialah 'S:' + nama supaya draf lama masih boleh dipapar walaupun jenis itu dibuang. */
const AWALAN_SENDIRI = 'S:';
const MAKS_JENIS_SENDIRI = 20;
let jenisSendiri = [];
function infoJenis(kod) {
  if (JENIS[kod]) return JENIS[kod];
  if (String(kod || '').indexOf(AWALAN_SENDIRI) === 0) {
    return { nama: kod.slice(AWALAN_SENDIRI.length), tajuk: 'Tajuk laporan / program', unit: 'Unit / bahagian', peserta: 'Peserta' };
  }
  return JENIS.KOKURIKULUM;
}
const MEDAN = ['jenis', 'tajuk', 'unit', 'anjuran', 'peringkat', 'tarikh', 'tarikhTamat', 'masa', 'tempat', 'lelaki', 'perempuan',
  'objektif', 'perincian', 'kekuatan', 'penambahbaikan', 'rumusan',
  'penyedia', 'jawatanPenyedia', 'penyemak', 'jawatanPenyemak'];

let draf = null;          // { id, data:{}, gambar:[{nama,dataUrl}], kemaskini }
const AKSEN_LALAI = '#e8a317';
/* Fon laporan. '' = fon peranti (berbeza antara telefon dan komputer). Yang lain dimuat dari Google Fonts
   hanya apabila dipilih, supaya PDF kelihatan sama pada semua peranti. */
const FON = {
  '': { label: 'Fon peranti (lalai)' },
  'Poppins': { label: 'Poppins — moden, bulat', berat: '400;600;700;800;900' },
  'Montserrat': { label: 'Montserrat — tegas, lebar', berat: '400;600;700;800;900' },
  'Nunito': { label: 'Nunito — mesra, lembut', berat: '400;600;700;800;900' },
  'Roboto': { label: 'Roboto — kemas, padat', berat: '400;500;700;900' },
  'Lora': { label: 'Lora — serif, formal', berat: '400;600;700', serif: true }
};
function fonSah(v) { return Object.prototype.hasOwnProperty.call(FON, v || '') ? (v || '') : ''; }
function tunggu(janji, ms) { return Promise.race([janji, new Promise(r => setTimeout(r, ms))]); }
/* Muat fon jika belum ada. Tidak pernah gagal: jika tiada internet, laporan jatuh balik ke fon peranti. */
async function muatFon(nama) {
  nama = fonSah(nama);
  if (!nama) return;
  const id = 'fon_' + nama;
  if (!document.getElementById(id)) {
    const l = document.createElement('link');
    l.id = id; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + nama + ':wght@' + FON[nama].berat + '&display=swap';
    const siap = new Promise(r => { l.onload = r; l.onerror = r; });
    document.head.appendChild(l);
    await tunggu(siap, 6000);
  }
  try {
    await tunggu(Promise.all(FON[nama].berat.split(';').map(b => document.fonts.load(b + ' 12px "' + nama + '"'))), 6000);
  } catch (e) { /* guna fon peranti */ }
}
let sekolah = { nama: '', alamat: '', logo: '', warna: '#0f5c5c', aksen: AKSEN_LALAI, fon: '' };
let pemasaSimpan = 0;

/* ------------------------------------------------------------ storan */
function simpanan(kunci, nilai) {
  try {
    if (nilai === undefined) return localStorage.getItem(kunci);
    if (nilai === null) { localStorage.removeItem(kunci); return null; }
    localStorage.setItem(kunci, nilai); return nilai;
  } catch (e) { return null; }
}

let janjiDb = null;
function bukaDb() {
  if (!janjiDb) {
    janjiDb = new Promise((ok, gagal) => {
      const r = indexedDB.open('opr-umum', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('draf', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => gagal(r.error);
    });
  }
  return janjiDb;
}
async function stor(mod, kerja) {
  const d = await bukaDb();
  return new Promise((ok, gagal) => {
    const t = d.transaction('draf', mod);
    const q = kerja(t.objectStore('draf'));
    t.oncomplete = () => ok(q ? q.result : undefined);
    t.onerror = () => gagal(t.error);
    t.onabort = () => gagal(t.error);
  });
}

/* ------------------------------------------------------------ utiliti */
function el(tag, kelas, teks) {
  const n = document.createElement(tag);
  if (kelas) n.className = kelas;
  if (teks !== undefined && teks !== null) n.textContent = String(teks);
  return n;
}
let pemasaToast = 0;
function toast(teks, ralat) {
  const t = $('toast');
  t.textContent = teks;
  t.classList.toggle('ralat', !!ralat);
  t.hidden = false;
  clearTimeout(pemasaToast);
  pemasaToast = setTimeout(() => { t.hidden = true; }, ralat ? 6000 : 3500);
}
function tabir(papar, teks) {
  $('tabir').hidden = !papar;
  if (teks) $('tabirTeks').textContent = teks;
}
/* Program berbilang hari: "13/11/2026 – 15/11/2026". Tarikh tamat yang tiada, sama atau lebih awal diabaikan
   (rentetan ISO yyyy-mm-dd boleh dibanding terus). */
function tamatSah(d) { return !!(d.tarikh && d.tarikhTamat && d.tarikhTamat > d.tarikh && tarikhDMY(d.tarikhTamat)); }
function julatTarikh(d) {
  const mula = tarikhDMY(d.tarikh);
  return mula && tamatSah(d) ? mula + ' – ' + tarikhDMY(d.tarikhTamat) : mula;
}
function tarikhDMY(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}
function idBaharu() {
  return (crypto.randomUUID ? crypto.randomUUID() : 'd' + Date.now() + Math.random().toString(16).slice(2));
}
function warnaSah(v) { return /^#[0-9a-fA-F]{6}$/.test(v || '') ? v : '#0f5c5c'; }
function aksenSah(v) { return /^#[0-9a-fA-F]{6}$/.test(v || '') ? v : AKSEN_LALAI; }

/** Kecilkan imej dalam peranti. Hasilnya sentiasa data URL JPEG/PNG yang dilukis
    semula pada kanvas, jadi metadata asal (EXIF, lokasi GPS) turut tertanggal. */
function kecilkanImej(fail, maksSisi, kualiti, kekalPng) {
  return new Promise((ok, gagal) => {
    const url = URL.createObjectURL(fail);
    const im = new Image();
    im.onload = () => {
      const skala = Math.min(1, maksSisi / Math.max(im.naturalWidth, im.naturalHeight));
      const k = document.createElement('canvas');
      k.width = Math.max(1, Math.round(im.naturalWidth * skala));
      k.height = Math.max(1, Math.round(im.naturalHeight * skala));
      const x = k.getContext('2d');
      const png = kekalPng && fail.type === 'image/png';
      if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, k.width, k.height); }
      x.drawImage(im, 0, 0, k.width, k.height);
      URL.revokeObjectURL(url);
      ok(png ? k.toDataURL('image/png') : k.toDataURL('image/jpeg', kualiti));
    };
    im.onerror = () => { URL.revokeObjectURL(url); gagal(new Error('Fail bukan imej yang sah.')); };
    im.src = url;
  });
}

/** Satu-satunya laluan keluar data. Hanya dipanggil bila URL_BACKEND ditetapkan. */
async function panggilBackend(badan, mesejGagal) {
  let json = null;
  if (DALAM_GAS) {
    json = await new Promise((ok, gagal) => {
      window.google.script.run
        .withSuccessHandler(ok)
        .withFailureHandler(() => gagal(new Error('Tidak dapat menghubungi pelayan. Cuba lagi.')))
        .api(badan);
    });
  } else {
    let res;
    try {
      res = await fetch(URL_BACKEND, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // elak preflight CORS Apps Script
        redirect: 'follow',
        body: JSON.stringify(badan)
      });
    } catch (e) { throw new Error('Tidak dapat menghubungi pelayan. Semak sambungan internet.'); }
    try { json = await res.json(); } catch (e) { /* respons bukan JSON */ }
  }
  if (!json || json.ok !== true) throw new Error((json && json.ralat) || mesejGagal || 'Permintaan gagal.');
  return json;
}

/* ------------------------------------------------------------ skrin mula */
function modDipilih() {
  const r = document.querySelector('input[name="mod"]:checked');
  return r ? r.value : '';
}
function kemasSkrinMula() {
  const emel = modDipilih() === 'EMEL';
  $('kotakEmel').hidden = !emel;
  $('notaEmel').textContent = ADA_BACKEND
    ? 'PDF akan dihantar terus ke alamat ini sebagai lampiran.'
    : 'Penghantaran automatik belum diaktifkan. PDF akan dibuka dalam aplikasi e-mel peranti anda untuk dihantar.';
}
function paparMula() {
  $('skrinTulis').hidden = true;
  $('skrinMula').hidden = false;
  $('cipMod').hidden = true;
  const mod = simpanan(KUNCI.mod);
  document.querySelectorAll('input[name="mod"]').forEach(r => { r.checked = r.value === mod; });
  $('mulaEmel').value = simpanan(KUNCI.emel) || '';
  kemasSkrinMula();
  window.scrollTo(0, 0);
}
async function mulaTulis() {
  const mod = modDipilih();
  if (!mod) return toast('Sila pilih satu destinasi laporan.', true);
  if (mod === 'EMEL') {
    const emel = $('mulaEmel').value.trim();
    if (!POLA_EMEL.test(emel) || emel.length > 254) return toast('Alamat emel tidak sah.', true);
    simpanan(KUNCI.emel, emel);
  }
  simpanan(KUNCI.mod, mod);
  if (!draf) await muatDrafSemasa();
  paparTulis();
}
function paparTulis() {
  const mod = simpanan(KUNCI.mod);
  $('skrinMula').hidden = true;
  $('skrinTulis').hidden = false;
  const cip = $('cipMod');
  cip.hidden = false;
  cip.textContent = mod === 'EMEL' ? 'E-mel: ' + (simpanan(KUNCI.emel) || '') : 'Simpan dalam peranti';
  cip.title = 'Tukar destinasi laporan';
  $('btnJana').textContent = mod === 'EMEL' ? 'Jana PDF dan e-mel' : 'Jana PDF dan simpan';
  isiBorang();
  lukis();
  window.scrollTo(0, 0);
}

/* ------------------------------------------------------------ draf */
function drafKosong() {
  return { id: idBaharu(), data: { jenis: 'KOKURIKULUM' }, gambar: [], kemaskini: Date.now() };
}
async function muatDrafSemasa() {
  const id = simpanan(KUNCI.semasa);
  let d = null;
  if (id) { try { d = await stor('readonly', s => s.get(id)); } catch (e) { d = null; } }
  draf = d || drafKosong();
  simpanan(KUNCI.semasa, draf.id);
}
function drafBerisi() {
  return draf.gambar.length > 0 || MEDAN.some(m => m !== 'jenis' && String(draf.data[m] || '').trim());
}
function jadualSimpan() {
  clearTimeout(pemasaSimpan);
  pemasaSimpan = setTimeout(simpanDraf, 600);
}
async function simpanDraf() {
  clearTimeout(pemasaSimpan);
  if (!draf || !drafBerisi()) return;
  draf.kemaskini = Date.now();
  try {
    await stor('readwrite', s => s.put(draf));
    $('statusSimpan').textContent = 'Draf disimpan dalam peranti ini.';
  } catch (e) {
    $('statusSimpan').textContent = 'Draf tidak dapat disimpan (storan pelayar penuh atau disekat).';
  }
}
function isiBorang() {
  isiPilihanJenis(draf.data.jenis);
  MEDAN.forEach(m => { if (m !== 'jenis') $('f_' + m).value = draf.data[m] || ''; });
  $('s_nama').value = sekolah.nama; $('s_alamat').value = sekolah.alamat;
  $('s_warna').value = warnaSah(sekolah.warna); $('s_aksen').value = aksenSah(sekolah.aksen);
  const pf = $('s_fon');
  if (!pf.options.length) Object.keys(FON).forEach(k => { const o = el('option', '', FON[k].label); o.value = k; pf.appendChild(o); });
  pf.value = sekolah.fon;
  muatFon(sekolah.fon).then(() => { if (sekolah.fon && !$('skrinTulis').hidden) lukis(); });
  $('btnBuangLogo').hidden = !sekolah.logo;
  $('blokSekolah').open = !sekolah.nama;
  $('akuan').checked = false;
  $('statusSimpan').textContent = '';
  document.querySelectorAll('.ai-cadangan').forEach(p => { p.hidden = true; });
  pakaiLabel();
  lukisSenaraiGambar();
}
function bacaBorang() {
  MEDAN.forEach(m => { draf.data[m] = $('f_' + m).value; });
}
/* ---- jenis laporan tersuai ---- */
function muatJenisSendiri() {
  try {
    const s = JSON.parse(simpanan(KUNCI.jenis) || '[]');
    jenisSendiri = (Array.isArray(s) ? s : []).map(x => String(x).trim().slice(0, 40)).filter(Boolean).slice(0, MAKS_JENIS_SENDIRI);
  } catch (e) { jenisSendiri = []; }
}
/** Bina semula dropdown: jenis terbina, jenis tersuai, kemudian pilihan "Tambah". */
function isiPilihanJenis(pilih) {
  const s = $('f_jenis');
  s.textContent = '';
  const tambah = (nilai, teks, induk) => { const o = el('option', '', teks); o.value = nilai; (induk || s).appendChild(o); };
  Object.keys(JENIS).forEach(k => tambah(k, JENIS[k].nama));
  const kodSendiri = jenisSendiri.map(n => AWALAN_SENDIRI + n);
  // Draf lama mungkin merujuk jenis yang sudah dibuang; papar juga supaya draf itu tidak berubah.
  if (String(pilih || '').indexOf(AWALAN_SENDIRI) === 0 && kodSendiri.indexOf(pilih) === -1) kodSendiri.push(pilih);
  if (kodSendiri.length) {
    const kump = document.createElement('optgroup'); kump.label = 'Jenis tambahan anda';
    kodSendiri.forEach(k => tambah(k, k.slice(AWALAN_SENDIRI.length), kump));
    s.appendChild(kump);
  }
  tambah('__TAMBAH', '+ Tambah jenis lain…');
  s.value = (JENIS[pilih] || kodSendiri.indexOf(pilih) !== -1) ? pilih : 'KOKURIKULUM';
  draf.data.jenis = s.value;
  $('btnBuangJenis').hidden = jenisSendiri.indexOf(s.value.slice(AWALAN_SENDIRI.length)) === -1 || s.value.indexOf(AWALAN_SENDIRI) !== 0;
}
function tambahJenis() {
  const sebelum = draf.data.jenis || 'KOKURIKULUM';
  if (jenisSendiri.length >= MAKS_JENIS_SENDIRI) {
    toast('Maksimum ' + MAKS_JENIS_SENDIRI + ' jenis tambahan. Buang satu dahulu.', true);
    return isiPilihanJenis(sebelum);
  }
  const nama = (prompt('Nama jenis laporan baharu (contoh: PIBG, Lawatan, Pusat Sumber):') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!nama) return isiPilihanJenis(sebelum);
  if (nama.length < 2) { toast('Nama terlalu pendek.', true); return isiPilihanJenis(sebelum); }
  const kecil = nama.toLowerCase();
  const terbina = Object.keys(JENIS).find(k => JENIS[k].nama.toLowerCase() === kecil);
  const sedia = jenisSendiri.find(n => n.toLowerCase() === kecil);
  let kod = terbina || (sedia ? AWALAN_SENDIRI + sedia : '');
  if (!kod) {
    jenisSendiri.push(nama);
    if (simpanan(KUNCI.jenis, JSON.stringify(jenisSendiri)) === null) toast('Jenis baharu tidak dapat disimpan dalam peranti.', true);
    else toast('"' + nama + '" ditambah dan disimpan dalam peranti ini.');
    kod = AWALAN_SENDIRI + nama;
  }
  isiPilihanJenis(kod);
  pakaiLabel(); lukis(); jadualSimpan();
}
function buangJenis() {
  const nama = $('f_jenis').value.slice(AWALAN_SENDIRI.length);
  if (!confirm('Buang "' + nama + '" daripada senarai jenis? Draf sedia ada yang menggunakannya tidak berubah.')) return;
  jenisSendiri = jenisSendiri.filter(n => n !== nama);
  simpanan(KUNCI.jenis, JSON.stringify(jenisSendiri));
  isiPilihanJenis('KOKURIKULUM');
  pakaiLabel(); lukis(); jadualSimpan();
}

function pakaiLabel() {
  const j = infoJenis($('f_jenis').value);
  $('btnBuangJenis').hidden = jenisSendiri.indexOf($('f_jenis').value.slice(AWALAN_SENDIRI.length)) === -1 || $('f_jenis').value.indexOf(AWALAN_SENDIRI) !== 0;
  $('l_tajuk').textContent = j.tajuk;
  $('l_unit').textContent = j.unit;
  $('l_lelaki').textContent = j.peserta + ' lelaki';
  $('l_perempuan').textContent = j.peserta + ' perempuan';
}
async function laporanBaharu() {
  await simpanDraf();
  draf = drafKosong();
  simpanan(KUNCI.semasa, draf.id);
  paparMula();
}

async function bukaDialogDraf() {
  await simpanDraf();
  const ul = $('senaraiDraf');
  ul.textContent = '';
  let semua = [];
  try { semua = await stor('readonly', s => s.getAll()); } catch (e) { semua = []; }
  semua.sort((a, b) => b.kemaskini - a.kemaskini);
  if (!semua.length) ul.appendChild(el('li', '', 'Tiada draf lagi.'));
  semua.forEach(d => {
    const li = el('li');
    const info = el('div', 'info');
    info.appendChild(el('b', '', d.data.tajuk || '(tanpa tajuk)'));
    info.appendChild(el('span', '', new Date(d.kemaskini).toLocaleString('ms-MY') + ' · ' + d.gambar.length + ' gambar'));
    li.appendChild(info);
    const buka = el('button', 'btn-teks', 'Buka'); buka.type = 'button';
    buka.addEventListener('click', () => {
      draf = d; simpanan(KUNCI.semasa, d.id);
      $('dlgDraf').close();
      if (simpanan(KUNCI.mod)) paparTulis(); else paparMula();
    });
    const padam = el('button', 'btn-teks kecil', 'Padam'); padam.type = 'button';
    padam.addEventListener('click', async () => {
      if (!confirm('Padam draf ini daripada peranti?')) return;
      await stor('readwrite', s => s.delete(d.id));
      if (draf && draf.id === d.id) { draf = drafKosong(); simpanan(KUNCI.semasa, draf.id); if (!$('skrinTulis').hidden) { isiBorang(); lukis(); } }
      bukaDialogDraf();
    });
    li.appendChild(buka); li.appendChild(padam);
    ul.appendChild(li);
  });
  if (!$('dlgDraf').open) $('dlgDraf').showModal();
}
async function padamSemua() {
  if (!confirm('Padam SEMUA draf, gambar, maklumat sekolah dan alamat emel daripada peranti ini? Tindakan ini tidak boleh dibatalkan.')) return;
  try { await stor('readwrite', s => s.clear()); } catch (e) { /* teruskan */ }
  Object.values(KUNCI).forEach(k => simpanan(k, null));
  sekolah = { nama: '', alamat: '', logo: '', warna: '#0f5c5c', aksen: AKSEN_LALAI, fon: '' };
  jenisSendiri = [];
  draf = drafKosong();
  $('dlgDraf').close();
  paparMula();
  toast('Semua data telah dipadam daripada peranti ini.');
}

/* ------------------------------------------------------------ sekolah */
function muatSekolah() {
  try {
    const s = JSON.parse(simpanan(KUNCI.sekolah) || '{}');
    sekolah.nama = String(s.nama || ''); sekolah.alamat = String(s.alamat || '');
    sekolah.warna = warnaSah(s.warna); sekolah.aksen = aksenSah(s.aksen); sekolah.fon = fonSah(s.fon);
    sekolah.logo = /^data:image\/(png|jpeg);base64,/.test(s.logo || '') ? s.logo : '';
  } catch (e) { /* kekal lalai */ }
}
function simpanSekolah() {
  sekolah.nama = $('s_nama').value; sekolah.alamat = $('s_alamat').value;
  sekolah.warna = warnaSah($('s_warna').value); sekolah.aksen = aksenSah($('s_aksen').value);
  sekolah.fon = fonSah($('s_fon').value);
  if (simpanan(KUNCI.sekolah, JSON.stringify(sekolah)) === null) toast('Maklumat sekolah tidak dapat disimpan.', true);
  lukis();
}

/* ------------------------------------------------------------ gambar */
async function tambahGambar(fail) {
  const baki = MAKS_GAMBAR - draf.gambar.length;
  const senarai = Array.from(fail).filter(f => f.type.indexOf('image/') === 0);
  if (senarai.length > baki) toast('Hanya ' + MAKS_GAMBAR + ' gambar dibenarkan. Lebihan diabaikan.', true);
  for (const f of senarai.slice(0, Math.max(0, baki))) {
    try { draf.gambar.push({ nama: f.name.slice(0, 80), dataUrl: await kecilkanImej(f, 1600, 0.9, false) }); }
    catch (e) { toast(e.message, true); }
  }
  lukisSenaraiGambar(); lukis(); jadualSimpan();
}
function lukisSenaraiGambar() {
  const ul = $('senaraiGambar');
  ul.textContent = '';
  draf.gambar.forEach((g, i) => {
    const li = el('li');
    const im = el('img'); im.src = g.dataUrl; im.alt = 'Gambar ' + (i + 1);
    const b = el('button', '', '×'); b.type = 'button'; b.setAttribute('aria-label', 'Buang gambar ' + (i + 1));
    b.addEventListener('click', () => { draf.gambar.splice(i, 1); lukisSenaraiGambar(); lukis(); jadualSimpan(); });
    li.appendChild(im); li.appendChild(b);
    ul.appendChild(li);
  });
  $('pilihGambar').disabled = draf.gambar.length >= MAKS_GAMBAR;
}

/* ------------------------------------------------------------ pratonton */
/* Warna terbitan dikira di sini (bukan color-mix CSS) kerana html2canvas
   tidak menyokong color-mix semasa merakam PDF. */
function campur(hex, sasaran, kadar) {
  return '#' + [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(v + (sasaran - v) * kadar).toString(16).padStart(2, '0');
  }).join('');
}
function warnaCerah(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 165;
}
function pakaiPalet(m) {
  const t = warnaSah(sekolah.warna);
  const cerah = warnaCerah(t);
  m.style.setProperty('--emas', aksenSah(sekolah.aksen));
  if (sekolah.fon) {
    m.style.setProperty('--fon-laporan', '"' + sekolah.fon + '",'
      + (FON[sekolah.fon].serif ? 'Georgia,"Times New Roman",serif' : '"Segoe UI",system-ui,Roboto,Arial,sans-serif'));
  } else m.style.removeProperty('--fon-laporan');
  m.style.setProperty('--tema', t);
  m.style.setProperty('--tema-cair', campur(t, 255, 0.9));
  m.style.setProperty('--tema-sederhana', campur(t, 255, 0.68));
  m.style.setProperty('--tema-gelap', campur(t, 0, cerah ? 0.62 : 0.32));
  m.style.setProperty('--atas-teks', cerah ? '#11161d' : '#ffffff');
  m.style.setProperty('--atas-garis', cerah ? 'rgba(17,22,29,.3)' : 'rgba(255,255,255,.4)');
}
function bahagian(label, nilai, kelas) {
  const b = el('div', 'pv-bahagian' + (kelas ? ' ' + kelas : ''));
  const k = el('div', 'pv-bhg-kepala');
  k.appendChild(el('i')); k.appendChild(el('span', '', label)); k.appendChild(el('em'));
  b.appendChild(k);
  b.appendChild(el('div', 'pv-bhg-isi', nilai));
  return b;
}
function lukis() {
  const d = draf.data;
  const j = infoJenis(d.jenis);
  const m = $('muka');
  m.textContent = '';
  pakaiPalet(m);
  const ada = (v) => String(v || '').trim();

  // ---- jalur atas: logo, sekolah, lencana OPR
  const atas = el('div', 'pv-atas');
  if (sekolah.logo) {
    const logo = el('div', 'pv-logo');
    logo.style.backgroundImage = 'url("' + sekolah.logo + '")';
    atas.appendChild(logo);
  }
  const teks = el('div', 'pv-atas-teks');
  teks.appendChild(el('div', 'pv-sekolah', ada(sekolah.nama) || 'Nama sekolah'));
  if (ada(sekolah.alamat)) teks.appendChild(el('div', 'pv-alamat', sekolah.alamat));
  atas.appendChild(teks);
  const lencana = el('div', 'pv-lencana');
  lencana.appendChild(el('b', '', 'OPR'));
  lencana.appendChild(el('span', '', 'One Page Report'));
  atas.appendChild(lencana);
  m.appendChild(atas);
  m.appendChild(el('div', 'pv-jalur'));

  const badan = el('div', 'pv-badan');
  m.appendChild(badan);

  const kaki = el('div', 'pv-kaki');
  kaki.appendChild(el('span', '', 'Laporan ' + j.nama));
  kaki.appendChild(el('span', '', julatTarikh(d) ? 'Tarikh program: ' + julatTarikh(d) : ''));
  $('amaranTarikh').hidden = !(d.tarikh && d.tarikhTamat && d.tarikhTamat < d.tarikh);
  m.appendChild(kaki);

  if (!drafBerisi()) {
    badan.appendChild(el('div', 'pv-kosong', 'Isi borang untuk melihat pratonton laporan.'));
    skalaPratonton();
    $('amaranLimpah').hidden = true;
    return;
  }

  // ---- tajuk
  const kt = el('div', 'pv-kepala-tajuk');
  kt.appendChild(el('span', 'pv-pil', j.nama));
  kt.appendChild(el('div', 'pv-tajuk', ada(d.tajuk) || 'Tajuk laporan'));
  kt.appendChild(el('div', 'pv-garis-tajuk'));
  badan.appendChild(kt);

  // ---- kad maklumat: hanya medan yang berisi
  const baris = [
    [j.unit, d.unit], ['Anjuran', d.anjuran], ['Peringkat', d.peringkat],
    ['Tarikh', julatTarikh(d)], ['Masa', d.masa], ['Tempat', d.tempat]
  ].filter(x => ada(x[1]));
  if (baris.length) {
    const grid = el('div', 'pv-grid');
    baris.forEach(x => {
      const s = el('div', 'pv-sel');
      s.appendChild(el('div', 'pv-label', x[0]));
      s.appendChild(el('div', 'pv-nilai', x[1]));
      grid.appendChild(s);
    });
    const sisa = baris.length % 3;
    if (sisa) grid.lastChild.style.gridColumn = 'span ' + (4 - sisa);
    badan.appendChild(grid);
  }

  // ---- angka penyertaan
  const l = Number(d.lelaki) || 0, p = Number(d.perempuan) || 0;
  if (l + p > 0) {
    const stat = el('div', 'pv-stat');
    [[l + p, 'Jumlah ' + j.peserta.toLowerCase()], [l, 'Lelaki'], [p, 'Perempuan']].forEach(x => {
      const k = el('div');
      k.appendChild(el('b', '', x[0])); k.appendChild(el('span', '', x[1]));
      stat.appendChild(k);
    });
    badan.appendChild(stat);
  }

  // ---- isi laporan
  if (ada(d.objektif)) badan.appendChild(bahagian('Objektif', d.objektif));
  if (ada(d.perincian)) badan.appendChild(bahagian('Perincian aktiviti', d.perincian));
  if (ada(d.kekuatan) && ada(d.penambahbaikan)) {
    const dua = el('div', 'pv-dua');
    dua.appendChild(bahagian('Kekuatan', d.kekuatan, 'pv-kad'));
    dua.appendChild(bahagian('Penambahbaikan', d.penambahbaikan, 'pv-kad emas'));
    badan.appendChild(dua);
  } else {
    if (ada(d.kekuatan)) badan.appendChild(bahagian('Kekuatan', d.kekuatan, 'pv-kad'));
    if (ada(d.penambahbaikan)) badan.appendChild(bahagian('Penambahbaikan', d.penambahbaikan, 'pv-kad emas'));
  }
  if (ada(d.rumusan)) badan.appendChild(bahagian('Rumusan', d.rumusan, 'pv-rumusan'));

  // ---- gambar mengisi baki ruang muka surat
  const n = draf.gambar.length;
  if (n) {
    const g = el('div', 'pv-gambar');
    const lajur = n === 1 ? 1 : (n === 2 || n === 4) ? 2 : 3;
    g.style.gridTemplateColumns = 'repeat(' + lajur + ',1fr)';
    g.style.gridTemplateRows = 'repeat(' + Math.ceil(n / lajur) + ',1fr)';
    draf.gambar.forEach(x => {
      const k = el('div');
      k.style.backgroundImage = 'url("' + x.dataUrl + '")';
      g.appendChild(k);
    });
    badan.appendChild(g);
  }

  // ---- tandatangan
  const slot = [['Disediakan oleh', d.penyedia, d.jawatanPenyedia], ['Disemak oleh', d.penyemak, d.jawatanPenyemak]]
    .filter(x => ada(x[1]));
  if (slot.length) {
    const t = el('div', 'pv-ttd');
    slot.forEach(x => {
      const s = el('div', 'pv-ttd-slot', x[0]);
      s.appendChild(el('b', '', x[1]));
      if (ada(x[2])) s.appendChild(el('span', '', x[2]));
      t.appendChild(s);
    });
    badan.appendChild(t);
  }

  skalaPratonton();
  // Tanpa gambar, kandungan yang terlalu panjang akan terpotong di bawah.
  // Dengan gambar, ruang gambar yang mengecil hampir ke sifar ialah petanda yang sama.
  const gEl = badan.querySelector('.pv-gambar');
  const limpah = badan.scrollHeight > badan.clientHeight + 1 || (gEl && gEl.clientHeight < 90);
  $('amaranLimpah').hidden = !limpah;
}
function skalaPratonton() {
  const b = $('bingkai');
  const k = Math.min(1, b.clientWidth / 794);
  $('muka').style.transform = 'scale(' + k + ')';
  b.style.height = Math.round(1123 * k) + 'px';
}

/* ------------------------------------------------------------ PDF */
const HAD_SAIZ_PDF = 1.5 * 1024 * 1024;                  // sasaran saiz fail maksimum
const KUALITI_PDF = [0.97, 0.95, 0.92, 0.89, 0.86, 0.82]; // kualiti JPEG, dari terbaik
async function janaBlobPdf() {
  if (!window.html2canvas || !window.jspdf) throw new Error('Pustaka PDF gagal dimuatkan. Semak sambungan internet dan muat semula halaman.');
  await muatFon(sekolah.fon); lukis();
  const hos = el('div', 'hos-jana');
  const klon = $('muka').cloneNode(true);
  klon.removeAttribute('id');
  klon.style.transform = 'none';
  hos.appendChild(klon);
  document.body.appendChild(hos);
  try {
    // 3x ≈ 290 dpi pada A4; 2x ≈ 190 dpi untuk telefon / peranti bermemori rendah supaya tidak kehabisan memori.
    const skala = (window.innerWidth < 700 || (navigator.deviceMemory || 8) <= 4) ? 2 : 3;
    const kanvas = await window.html2canvas(klon, {
      scale: skala, backgroundColor: '#ffffff', logging: false, width: 794, height: 1123, windowWidth: 794
    });
    // Mula dengan kualiti tertinggi, turun selangkah demi selangkah sehingga fail muat dalam had saiz.
    let imej = '';
    for (const q of KUALITI_PDF) {
      imej = kanvas.toDataURL('image/jpeg', q);
      if (imej.length * 0.75 <= HAD_SAIZ_PDF) break;
    }
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    pdf.addImage(imej, 'JPEG', 0, 0, 210, 297);
    return pdf.output('blob');
  } finally { hos.remove(); }
}
function namaFailPdf() {
  const tajuk = (draf.data.tajuk || 'Laporan').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60) || 'Laporan';
  const t = tarikhDMY(draf.data.tarikh || new Date().toISOString().slice(0, 10)).replace(/\//g, '');
  return 'OPR_' + tajuk + '_' + t + '.pdf';
}
function muatTurun(blob, nama) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function blobKeBase64(blob) {
  return new Promise((ok, gagal) => {
    const r = new FileReader();
    r.onloadend = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => gagal(new Error('Fail PDF tidak dapat dibaca.'));
    r.readAsDataURL(blob);
  });
}

/** Hantar PDF ke emel. Pulangkan mesej untuk dipaparkan kepada pengguna. */
async function emelPdf(blob, nama) {
  const kepada = simpanan(KUNCI.emel) || '';
  const tajuk = 'OPR: ' + (draf.data.tajuk || 'Laporan');

  if (ADA_BACKEND) {
    await panggilBackend({ action: 'EMEL_PDF', kepada: kepada, tajuk: tajuk, namaFail: nama, pdfBase64: await blobKeBase64(blob) },
      'Pelayan e-mel menolak permintaan.');
    return 'PDF telah dihantar ke ' + kepada + '.';
  }

  // Tiada pelayan e-mel: serahkan fail kepada aplikasi e-mel peranti.
  const fail = new File([blob], nama, { type: 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [fail] })) {
    try {
      await navigator.share({ files: [fail], title: tajuk, text: 'Laporan OPR dilampirkan. Hantar ke: ' + kepada });
      return 'PDF diserahkan kepada aplikasi yang anda pilih.';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'Perkongsian dibatalkan. PDF tidak dihantar.';
    }
  }
  muatTurun(blob, nama);
  location.href = 'mailto:' + encodeURIComponent(kepada) + '?subject=' + encodeURIComponent(tajuk)
    + '&body=' + encodeURIComponent('Laporan OPR dilampirkan (' + nama + ').');
  return 'PDF dimuat turun. Lampirkan fail itu pada e-mel yang baru dibuka.';
}

async function jana() {
  bacaBorang();
  if (!String(draf.data.tajuk || '').trim()) return toast('Sila isi tajuk laporan dahulu.', true);
  if (!$('akuan').checked) return toast('Sila tanda kotak pengesahan sebelum menjana PDF.', true);
  if (!$('amaranLimpah').hidden && !confirm('Kandungan melebihi satu muka surat dan akan terpotong. Jana juga?')) return;

  $('btnJana').disabled = true;
  try {
    tabir(true, 'Menjana PDF…');
    await simpanDraf();
    lukis();
    const blob = await janaBlobPdf();
    const nama = namaFailPdf();
    if (simpanan(KUNCI.mod) === 'EMEL') {
      tabir(true, 'Menghantar e-mel…');
      const mesej = await emelPdf(blob, nama);
      tabir(false); toast(mesej);
    } else {
      muatTurun(blob, nama);
      tabir(false); toast('PDF disimpan: ' + nama);
    }
  } catch (e) {
    tabir(false); toast(e.message || 'PDF gagal dijana.', true);
  } finally { $('btnJana').disabled = false; }
}

/* ------------------------------------------------------------ baiki ayat (AI) */
/* Butang hanya dipaparkan selepas backend mengesahkan kunci Gemini telah ditetapkan.
   Cadangan AI tidak pernah menimpa teks asal secara automatik: pengguna mesti menekan "Guna". */
/* Panjang sasaran (aksara) bagi "Kembangkan idea": kira-kira 2–3 baris bagi setiap bahagian dalam laporan.
   Tanpa gambar, ada lebih ruang pada muka surat, jadi sasaran dinaikkan sedikit. */
const SASARAN_AI = { objektif: 240, perincian: 320, kekuatan: 170, penambahbaikan: 170, rumusan: 240 };
function sasaranAi(medan, had) {
  const asas = SASARAN_AI[medan] || 220;
  return Math.min(had, Math.round(asas * (draf.gambar.length === 0 ? 1.4 : 1)));
}
/* Jika cadangan melebihi had medan, potong pada hujung ayat terakhir yang muat, bukan di tengah perkataan. */
function potongAyat(teks, had) {
  if (teks.length <= had) return teks;
  const p = teks.slice(0, had);
  const hujung = Math.max(p.lastIndexOf('. '), p.lastIndexOf('.\n'), p.lastIndexOf('\n'));
  return (hujung > had * 0.5 ? p.slice(0, hujung + 1) : p).trim();
}
function binaKawalanAi() {
  MEDAN_AI.forEach(m => {
    const kotak = $('f_' + m);
    const bar = el('div', 'ai-bar'); bar.id = 'ai_' + m; bar.hidden = true;
    const btnKembang = el('button', 'btn-ai utama', 'Kembangkan idea'); btnKembang.type = 'button';
    const btnBaiki = el('button', 'btn-ai', 'Baiki ayat sahaja'); btnBaiki.type = 'button';
    const status = el('span', 'nota');
    bar.appendChild(btnKembang); bar.appendChild(btnBaiki); bar.appendChild(status);

    const panel = el('div', 'ai-cadangan'); panel.hidden = true;
    panel.appendChild(el('div', 'pv-label', 'Cadangan AI'));
    const isi = el('p', 'ai-teks');
    const peringatan = el('p', 'nota', 'Semak dahulu. Huraian ini ditulis oleh AI dan mungkin tidak tepat dengan apa yang sebenarnya berlaku.');
    const guna = el('button', 'btn-ai utama', 'Guna'); guna.type = 'button';
    const batal = el('button', 'btn-ai', 'Batal'); batal.type = 'button';
    const tindak = el('div', 'ai-tindak'); tindak.appendChild(guna); tindak.appendChild(batal);
    panel.appendChild(isi); panel.appendChild(peringatan); panel.appendChild(tindak);

    kotak.after(bar, panel);

    const minta = async (kembang) => {
      const teks = kotak.value.trim();
      if (teks.length < 5) return toast('Tulis sekurang-kurangnya beberapa perkataan dahulu.', true);
      if (!simpanan(KUNCI.aiSetuju)) {
        if (!confirm('Teks dalam kotak ini, bersama jenis laporan, tajuk dan unit, akan dihantar ke Google Gemini. '
          + 'Gambar tidak dihantar. Elakkan nama penuh murid atau maklumat sensitif dalam teks.\n\nTeruskan?')) return;
        simpanan(KUNCI.aiSetuju, '1');
      }
      const had = kotak.maxLength > 0 ? kotak.maxLength : 900;
      btnKembang.disabled = btnBaiki.disabled = true; panel.hidden = true;
      status.textContent = kembang ? 'Sedang mengembangkan…' : 'Sedang membaiki…';
      try {
        const d = draf.data;
        const sasaran = sasaranAi(m, had);
        const r = await panggilBackend({
          action: 'BAIKI_AYAT', mod: kembang ? 'KEMBANG' : 'BAIKI', medan: m, teks: teks,
          sasaran: sasaran,
          konteks: { jenis: infoJenis(d.jenis).nama, tajuk: d.tajuk || '', unit: d.unit || '' }
        }, 'Cadangan tidak dapat dijana.');
        // Jika AI tetap terlebih, potong pada hujung ayat (dengan sedikit kelonggaran supaya ayat tidak tergantung).
        const cadangan = potongAyat(String(r.cadangan || '').trim(), kembang ? Math.min(had, Math.round(sasaran * 1.3)) : had);
        if (!cadangan) throw new Error('Tiada cadangan diterima.');
        if (cadangan === teks) { status.textContent = 'Ayat sudah baik. Tiada perubahan dicadangkan.'; return; }
        isi.textContent = cadangan;
        peringatan.hidden = !kembang;
        panel.hidden = false; status.textContent = '';
      } catch (e) { status.textContent = ''; toast(e.message, true); }
      finally { btnKembang.disabled = btnBaiki.disabled = false; }
    };
    btnKembang.addEventListener('click', () => minta(true));
    btnBaiki.addEventListener('click', () => minta(false));
    guna.addEventListener('click', () => {
      kotak.value = isi.textContent;
      kotak.dispatchEvent(new Event('input', { bubbles: true }));
      panel.hidden = true;
    });
    batal.addEventListener('click', () => { panel.hidden = true; });
  });
}
async function semakAi() {
  if (!ADA_BACKEND) return;
  try {
    const r = await panggilBackend({ action: 'STATUS' });
    if (r.ai === true) MEDAN_AI.forEach(m => { $('ai_' + m).hidden = false; });
  } catch (e) { /* backend tidak dapat dihubungi: butang kekal tersembunyi */ }
}

/* ------------------------------------------------------------ mula */
function pasangAcara() {
  $('btnBuangJenis').addEventListener('click', buangJenis);

  document.querySelectorAll('input[name="mod"]').forEach(r => r.addEventListener('change', kemasSkrinMula));
  $('btnMula').addEventListener('click', mulaTulis);
  $('cipMod').addEventListener('click', async () => { bacaBorang(); await simpanDraf(); paparMula(); });
  $('btnBaharu').addEventListener('click', laporanBaharu);
  $('btnDraf').addEventListener('click', bukaDialogDraf);
  $('btnTutupDraf').addEventListener('click', () => $('dlgDraf').close());
  $('btnPadamSemua').addEventListener('click', padamSemua);
  $('btnJana').addEventListener('click', jana);

  MEDAN.forEach(m => $('f_' + m).addEventListener('input', () => {
    if (m === 'jenis' && $('f_jenis').value === '__TAMBAH') return tambahJenis();
    bacaBorang(); if (m === 'jenis') pakaiLabel(); lukis(); jadualSimpan();
  }));
  ['s_nama', 's_alamat', 's_warna', 's_aksen'].forEach(id => $(id).addEventListener('input', simpanSekolah));
  // Lukis sekali lagi selepas fon tiba: lebar teks berubah, jadi semakan limpahan perlu diulang.
  $('s_fon').addEventListener('change', () => { simpanSekolah(); muatFon(sekolah.fon).then(lukis); });
  $('s_logo').addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    try { sekolah.logo = await kecilkanImej(f, 300, 0.9, true); $('btnBuangLogo').hidden = false; simpanSekolah(); }
    catch (e) { toast(e.message, true); }
  });
  $('btnBuangLogo').addEventListener('click', () => { sekolah.logo = ''; $('btnBuangLogo').hidden = true; simpanSekolah(); });
  $('pilihGambar').addEventListener('change', (ev) => { const f = ev.target.files; tambahGambar(f).then(() => { ev.target.value = ''; }); });

  window.addEventListener('resize', () => { if (!$('skrinTulis').hidden) skalaPratonton(); });
  window.addEventListener('pagehide', () => { if (draf && !$('skrinTulis').hidden) { bacaBorang(); simpanDraf(); } });
}

pasangAcara();
binaKawalanAi();
semakAi();
muatSekolah();
muatJenisSendiri();
muatDrafSemasa().then(paparMula);
