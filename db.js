// Database, peran, edit + riwayat, dan saldo per jenis dana
const JENIS = ['Zakat Fitrah', 'Zakat Maal', 'Infaq / Sedekah'];
const setor = d => String(d.asnaf).startsWith('Setoran');
const fotoContoh = {};
const online = !!(window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey);
let db, auth, peran = 'ketua', akun = 'demo', sedangUbah = null, pendengar = [];
const $ = id => document.getElementById(id);
const gagal = e => showToast(e.code === 'permission-denied' ? 'Akun ini tidak berhak melakukan itu.' : 'Gagal. Periksa koneksi internet.', 'error');
const samar = n => { let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0; return n.split(' ').map((k, i) => i ? k[0] + '***' : k).join(' ') + ' (' + h.toString(36).slice(-3) + ')'; };

function segarkan() {
  renderTables(); updateDashboard(); updatePublicView();
  const ada = (a, f) => a.filter(d => (d.jenis || d.sumber) === f);
  isi('saldo-dana', tabel('Saldo per Jenis Dana', ['Jenis Dana', 'Sisa Uang', 'Sisa Beras'], JENIS.map(f => [f,
    formatRupiah(totalUang(ada(dataPenerimaan, f)) - totalUang(ada(dataPenyaluran, f))),
    kg(totalBeras(ada(dataPenerimaan, f)) - totalBeras(ada(dataPenyaluran, f)))])));
}
// tidak boleh ada dana yang minus
function cukup(masuk, keluar) {
  return JENIS.every(f => {
    const m = masuk.filter(d => d.jenis === f), k = keluar.filter(d => d.sumber === f);
    return totalUang(m) >= totalUang(k) && totalBeras(m) >= totalBeras(k) - 0.001;
  });
}

async function catat(koleksi, data, aksi, lama) {
  if (!online) return;
  const b = db.batch(), log = db.collection('log').doc(), id = String(data.id);
  b.set(log, { uid: auth.currentUser.uid, akun, aksi, koleksi, idData: id, sebelum: lama || null, sesudah: data, waktu: Date.now() });
  b.set(db.collection(koleksi).doc(id), { ...data, logId: log.id });
  const publik = db.collection(koleksi === 'penerimaan' ? 'publik_masuk' : 'publik_keluar').doc(id);
  if (data.batal) b.delete(publik);
  else { const p = { ...data, ket: '' }; if (koleksi === 'penyaluran' && !setor(p)) { p.nama = samar(p.nama); p.samar = true; } b.set(publik, p); }
  await b.commit();
}

async function simpan(koleksi, e) {
  e.preventDefault();
  const p = koleksi === 'penerimaan' ? 'in' : 'out', masuk = p === 'in';
  const daftar = masuk ? dataPenerimaan : dataPenyaluran;
  const lama = daftar.find(d => d.id === sedangUbah) || null;
  const data = { id: lama ? lama.id : Date.now(), batal: false, tanggal: $(p + '-tgl').value, nama: $(p + '-nama').value.trim(), ket: $(p + '-ket').value || '-', ...bacaJumlah(p) };
  if (masuk) { data.jenis = $('in-jenis').value; data.jiwa = data.jenis === 'Zakat Fitrah' ? parseInt($('in-jiwa').value) || 0 : 0; }
  else { data.asnaf = $('out-asnaf').value; data.sumber = $('out-sumber').value; }
  if (data.bentuk === 'barang' && data.jenis === 'Zakat Fitrah') return showToast('Zakat fitrah dicatat sebagai uang atau beras.', 'error');
  const berkas = masuk ? null : $('out-foto').files?.[0];
  if (!masuk) data.adaFoto = !!(berkas || lama?.adaFoto);
  const baru = [data, ...daftar.filter(d => d !== lama)];
  if (!cukup(masuk ? baru : dataPenerimaan, masuk ? dataPenyaluran : baru)) return showToast('Saldo jenis dana ini tidak mencukupi.', 'error');
  try { await catat(koleksi, data, lama ? 'ubah' : 'tambah', lama); } catch (err) { return gagal(err); }
  if (!online) { if (masuk) dataPenerimaan = baru; else dataPenyaluran = baru; }
  if (berkas) simpanFoto(data.id, berkas);
  batalUbah(p); segarkan(); showToast('Data tersimpan.');
}

function batalUbah(p) {
  sedangUbah = null;
  $(p === 'in' ? 'form-penerimaan' : 'form-penyaluran').reset();
  aturBentuk(p); setDefaultDates();
}
function ubah(koleksi, id) {
  const p = koleksi === 'penerimaan' ? 'in' : 'out';
  const d = (p === 'in' ? dataPenerimaan : dataPenyaluran).find(x => x.id === id);
  batalUbah(p); sedangUbah = id;
  $(p + '-bentuk').value = d.bentuk; aturBentuk(p);
  const isian = p === 'in' ? { jenis: d.jenis, jiwa: d.jiwa || '' } : { asnaf: d.asnaf, sumber: d.sumber };
  Object.entries({ tgl: d.tanggal, nama: d.nama, ket: d.ket, dusun: d.dusun, ...isian, nominal: d.bentuk === 'beras' ? d.beras : d.bentuk === 'barang' ? d.barang : d.nominal })
    .forEach(([k, v]) => $(p + '-' + k).value = v);
  if (d.satuan) $('in-satuan').value = d.satuan;
  $(p + '-nama').scrollIntoView({ block: 'center' });
  showToast('Mode ubah: perbaiki isian lalu tekan Simpan.');
}
async function batalkan(koleksi, id) {
  if (peran !== 'ketua') return showToast('Hanya ketua yang dapat menghapus.', 'error');
  const masuk = koleksi === 'penerimaan', daftar = masuk ? dataPenerimaan : dataPenyaluran;
  const d = daftar.find(x => x.id === id), sisa = daftar.filter(x => x !== d);
  if (!cukup(masuk ? sisa : dataPenerimaan, masuk ? dataPenyaluran : sisa)) return showToast('Tidak bisa dihapus: dananya sudah disalurkan.', 'error');
  if (!confirm(`Hapus data ${d.nama}? Riwayatnya tetap tersimpan.`)) return;
  try { await catat(koleksi, { ...d, batal: true }, 'hapus', d); } catch (err) { return gagal(err); }
  if (!online) { if (masuk) dataPenerimaan = sisa; else dataPenyaluran = sisa; }
  segarkan();
}
tambahPenerimaan = e => simpan('penerimaan', e);
tambahPenyaluran = e => simpan('penyaluran', e);
hapusPenerimaan = id => batalkan('penerimaan', id);
hapusPenyaluran = id => batalkan('penyaluran', id);

function dengar(ref, pakai) { pendengar.push(ref.onSnapshot(pakai, gagal)); }
function dengarData(a, b) {
  pendengar.forEach(f => f()); pendengar = [];
  const ambil = s => s.docs.map(x => x.data()).filter(d => !d.batal).sort((x, y) => y.id - x.id);
  dengar(db.collection(a), s => { dataPenerimaan = ambil(s); segarkan(); });
  dengar(db.collection(b), s => { dataPenyaluran = ambil(s); segarkan(); });
}

window.addEventListener('DOMContentLoaded', () => {
  if (!online) return segarkan();
  firebase.initializeApp(window.FIREBASE_CONFIG);
  db = firebase.firestore(); auth = firebase.auth();
  dataPenerimaan = []; dataPenyaluran = []; segarkan();
  document.querySelector('label[for="login-username"]')?.replaceChildren('Email');
  $('login-username').placeholder = 'Email pengurus';

  handleLogin = e => { e.preventDefault(); auth.signInWithEmailAndPassword($('login-username').value.trim(), $('login-password').value).catch(() => showToast('Email atau password salah.', 'error')); };
  handleLogout = () => auth.signOut().then(() => location.reload());
  simpanPengaturan = async () => {
    KUNCI.forEach(k => atur[k] = $('atur-' + k).value.trim());
    ['tarif', 'kg', 'mustahik', 'desa', 'kecamatan', 'kabupaten'].forEach(k => atur['set_' + k] = $('set-' + k).value);
    atur.waktu = Date.now();
    if (atur.qris.length > 700000) return showToast('Gambar QRIS terlalu besar. Pakai di bawah 500 KB.', 'error');
    try { await db.doc('pengaturan/utama').set(atur); showToast('Pengaturan tersimpan untuk semua.'); } catch (e) { gagal(e); }
  };
  // pendengar ini tidak lewat dengar(), agar tidak ikut diputus saat status login berubah
  db.doc('pengaturan/utama').onSnapshot(s => {
    if (!s.exists) return;
    Object.assign(atur, s.data());
    Object.keys(atur).filter(k => k.startsWith('set_')).forEach(k => $(k.replace('_', '-')).value = atur[k]);
    tampilPengaturan(); segarkan();
  });
  auth.onAuthStateChanged(async u => {
    if (!u) return dengarData('publik_masuk', 'publik_keluar');
    const profil = await db.doc('users/' + u.uid).get();
    if (!profil.exists) { showToast('Akun belum diberi peran pengurus.', 'error'); return auth.signOut(); }
    peran = profil.data().peran; akun = u.email;
    $('login-screen').classList.add('hidden'); $('public-screen').classList.add('hidden'); $('main-app').classList.remove('hidden');
    dengarData('penerimaan', 'penyaluran');
    dengar(db.doc('pengaturan/utama'), s => { if (s.exists) { Object.assign(atur, s.data()); tampilPengaturan(); } });
    dengar(db.collection('log').orderBy('waktu', 'desc').limit(50), s => isi('riwayat', tabel('Riwayat Perubahan', ['Waktu', 'Akun', 'Aksi', 'Data'],
      s.docs.map(x => { const l = x.data(), rinci = d => d ? `${aman(d.nama)} ${jumlah(d)}` : ''; return [new Date(l.waktu).toLocaleString('id-ID'), aman(l.akun), l.aksi, l.aksi === 'ubah' ? rinci(l.sebelum) + ' → ' + rinci(l.sesudah) : rinci(l.sesudah)]; }))));
  });
});

async function simpanFoto(id, berkas) {
  try {
    const g = await createImageBitmap(berkas), k = Math.min(1, 900 / Math.max(g.width, g.height));
    const c = Object.assign(document.createElement('canvas'), { width: g.width * k, height: g.height * k });
    c.getContext('2d').drawImage(g, 0, 0, c.width, c.height);
    const foto = c.toDataURL('image/jpeg', 0.7);
    if (online) await db.doc('bukti/' + id).set({ foto }); else fotoContoh[id] = foto;
  } catch (e) { showToast('Data tersimpan, tetapi foto gagal. Unggah ulang lewat tombol ubah.', 'error'); }
}

async function tandaTerima(id) {
  const d = dataPenyaluran.find(x => x.id === id);
  let foto = fotoContoh[id];
  if (online && d.adaFoto) try { foto = (await db.doc('bukti/' + id).get()).data()?.foto; } catch (e) { gagal(e); }
  const baris = [['No. Bukti', 'KLR-' + d.tanggal.replace(/-/g, '') + '-' + String(d.id).slice(-5)], ['Tanggal', tanggalIndo(d.tanggal)], ['Penerima', aman(d.nama)], ['Wilayah', asal(d)], [setor(d) ? 'Keperluan' : 'Asnaf', d.asnaf], ['Sumber Dana', d.sumber], ['Jumlah', '<b>' + jumlah(d) + '</b>'], ['Keterangan', aman(d.ket)]];
  $('bukti-a4').innerHTML = `<div style="text-align:center;border-bottom:3px double #000;padding-bottom:8px"><b style="font-size:18px">UPZ DESA CIKULAK KIDUL</b><br>Jl. Siliwangi No. 96, Desa Cikulak Kidul, Kec. Waled, Kab. Cirebon 45187<br>${atur.wa ? 'HP Bendahara: ' + aman(atur.wa) : ''}</div>
    <h2 style="text-align:center;font-weight:bold;margin:14px 0">TANDA TERIMA ${setor(d) ? 'SETORAN' : 'PENYALURAN'}</h2>
    <table style="width:100%">${baris.map(([k, v]) => `<tr><td style="width:30%">${k}</td><td>: ${v}</td></tr>`).join('')}</table>
    <div style="display:flex;justify-content:space-between;text-align:center;margin-top:28px"><div>Penerima,<br><br><br><br>(..............................)</div><div>Bendahara UPZ,<br><br><br><br>( ${aman(atur.bendahara)} )</div></div>
    ${foto && foto.startsWith('data:image/') ? `<img id="foto-bukti" src="${aman(foto)}" alt="Foto serah terima" style="max-width:100%;max-height:90mm;margin:20px auto 0;display:block">` : ''}`;
  await $('foto-bukti')?.decode?.().catch(() => {});
  document.body.classList.add('print-bukti');
  window.addEventListener('afterprint', () => document.body.classList.remove('print-bukti'), { once: true });
  window.print();
}

// cocokkan hak pembagian zakat fitrah dengan yang sudah keluar
function renderCocok() {
  const masuk = dataPenerimaan.filter(d => d.jenis === 'Zakat Fitrah'), keluar = dataPenyaluran.filter(d => d.sumber === 'Zakat Fitrah');
  const unsur = [['Desa', 'set-desa'], ['Kecamatan', 'set-kecamatan'], ['Kabupaten / BAZNAS', 'set-kabupaten'], ['Mustahik', 'set-mustahik']];
  // hitungan sama dengan tabel Pembagian: sisa pembulatan masuk ke Mustahik (baris terakhir)
  const tu = totalUang(masuk), tb = totalBeras(masuk);
  let su0 = tu, sb0 = tb;
  const hak = unsur.map(([, id], i) => {
    const akhir = i === unsur.length - 1;
    const u = akhir ? su0 : Math.floor(tu * angka(id) / 100);
    const b = akhir ? Math.round(sb0 * 100) / 100 : Math.floor(tb * angka(id)) / 100;
    su0 -= u; sb0 -= b;
    return [u, b];
  });
  isi('cocok', tabel('Zakat Fitrah: Hak dan Realisasi', ['Unsur', 'Hak', 'Sudah keluar', 'Sisa'], unsur.map(([n, id]) => {
    const [hu, hb] = hak[unsur.findIndex(x => x[1] === id)];
    const a = keluar.filter(d => n === 'Mustahik' ? !setor(d) : d.asnaf === 'Setoran ' + n);
    const su = hu - totalUang(a), sb = Math.round((hb - totalBeras(a)) * 100) / 100;
    const sisa = (su < 0 || sb < 0) ? '<b style="color:#dc2626">Melebihi hak</b>' : formatRupiah(su) + ' · ' + kg(sb);
    return [n, `${formatRupiah(hu)} · ${kg(hb)}`, `${formatRupiah(totalUang(a))} · ${kg(totalBeras(a))}`, sisa];
  })));
}
