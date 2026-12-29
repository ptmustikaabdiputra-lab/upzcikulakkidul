// 8. periode, 9. Excel & cadangan, 10. daftar mustahik, 11. WhatsApp, 12. zakat maal
const KOTAK = 'bg-white p-5 rounded-2xl border border-slate-200 shadow-sm';
const ISIAN = 'px-3 py-2 border border-gray-300 rounded-xl text-sm bg-white';
const TOMBOL = 'px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold';
const buat = (html) => Object.assign(document.createElement('div'), { innerHTML: html }).firstElementChild;

// ---- 8 & 9: periode dan ekspor
const periode = { dari: '', sampai: '' };
const dalam = d => (!periode.dari || d.tanggal >= periode.dari) && (!periode.sampai || d.tanggal <= periode.sampai);
const bar = buat(`<div class="${KOTAK} no-print hidden flex flex-wrap items-center gap-2 mb-4">
  <select id="f-cepat" class="${ISIAN}"><option value="|">Semua waktu</option><option value="2026-01-01|2026-12-31">Tahun 2026</option><option value="2027-01-01|2027-12-31">Tahun 2027</option><option value="2026-02-18|2026-03-21">Ramadan 1447 H</option><option value="2027-02-08|2027-03-11">Ramadan 1448 H (perkiraan)</option></select>
  <label class="text-sm">Bulan <input type="month" id="f-bulan" class="${ISIAN}"></label>
  <label class="text-sm">Dari <input type="date" id="f-dari" class="${ISIAN}"></label><label class="text-sm">Sampai <input type="date" id="f-sampai" class="${ISIAN}"></label>
  <button type="button" id="b-excel" class="${TOMBOL}">Ekspor Excel</button><button type="button" id="b-cadang" class="${ISIAN}">Unduh cadangan</button></div>`);
$('view-dashboard').before(bar);
const teksPeriode = buat('<p class="text-sm text-center mb-3"></p>');
$('lap-masuk').closest('.grid').before(teksPeriode);
function pakaiPeriode(dari, sampai) {
  Object.assign(periode, { dari, sampai }); $('f-dari').value = dari; $('f-sampai').value = sampai; renderTables();
}
$('f-cepat').onchange = e => pakaiPeriode(...e.target.value.split('|'));
$('f-bulan').onchange = e => { const b = e.target.value; if (!b) return pakaiPeriode('', ''); const [t, n] = b.split('-'); pakaiPeriode(b + '-01', b + '-' + new Date(t, n, 0).getDate()); };
$('f-dari').onchange = $('f-sampai').onchange = () => pakaiPeriode($('f-dari').value, $('f-sampai').value);

const renderAsli = renderTables, dashboardAsli = updateDashboard, navigasiAsli = navigate;
renderTables = () => {
  const a = dataPenerimaan, b = dataPenyaluran, fa = a.filter(dalam), fb = b.filter(dalam);
  dataPenerimaan = fa; dataPenyaluran = fb;
  try { renderAsli(); } finally { dataPenerimaan = a; dataPenyaluran = b; }
  $('lap-masuk').textContent = formatRupiah(totalUang(fa)); $('lap-keluar').textContent = formatRupiah(totalUang(fb));
  $('lap-saldo').textContent = formatRupiah(totalUang(fa) - totalUang(fb));
  $('view-laporan').querySelectorAll('[data-rinci]').forEach(el => { const d = el.dataset.rinci === 'masuk' ? fa : fb; el.textContent = `Beras: ${kg(totalBeras(d))}`; });
  teksPeriode.textContent = periode.dari || periode.sampai ? `Periode ${periode.dari || 'awal'} s.d. ${periode.sampai || 'sekarang'} (saldo = selisih pada periode ini)` : 'Semua waktu';
  document.querySelectorAll('#table-penerimaan [onclick^="printKwitansiThermal"]').forEach(t => {
    const id = t.getAttribute('onclick').match(/\d+/)[0];
    t.insertAdjacentHTML('afterend', `<button onclick="kirimWa(${id})" class="text-green-600 p-1 mr-1" title="Kirim WhatsApp"><i class="fab fa-whatsapp"></i></button>`);
  });
  renderMustahik();
};
updateDashboard = () => { dashboardAsli(); renderTables(); };
navigate = page => { navigasiAsli(page); bar.classList.toggle('hidden', !['penerimaan', 'penyaluran', 'muzakki', 'mustahik', 'laporan'].includes(page)); };

$('b-excel').onclick = () => {
  if (!window.XLSX) return showToast('Ekspor butuh internet. Muat ulang halaman.', 'error');
  const buku = XLSX.utils.book_new();
  [['Penerimaan', dataPenerimaan, 'jenis'], ['Penyaluran', dataPenyaluran, 'asnaf']].forEach(([nama, data, k]) => XLSX.utils.book_append_sheet(buku, XLSX.utils.json_to_sheet(data.filter(dalam).map(d => ({
    Tanggal: d.tanggal, Nama: d.nama, Wilayah: d.dusun, [nama === 'Penerimaan' ? 'Jenis' : 'Asnaf']: d[k], 'Sumber Dana': d.sumber || d.jenis, 'Uang (Rp)': d.nominal, 'Beras (kg)': d.beras || 0, Barang: d.barang ? d.barang + ' ' + d.satuan : '', Jiwa: d.jiwa || '', Keterangan: d.ket }))), nama));
  XLSX.writeFile(buku, 'UPZ-Cikulak-Kidul.xlsx');
};
$('b-cadang').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ dibuat: new Date().toISOString(), penerimaan: dataPenerimaan, penyaluran: dataPenyaluran, mustahik: daftar, pengaturan: atur })], { type: 'application/json' }));
  a.download = 'cadangan-upz-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
};

// ---- 10: daftar mustahik per dusun
let daftar = [];
const kunci = d => (d.nama + '|' + d.dusun).toLowerCase().replace(/\s+/g, ' ').trim();
const panel = buat(`<div class="${KOTAK} space-y-3"><h3 class="font-bold">Daftar Calon Penerima per Dusun</h3>
  <form id="f-mus" class="flex flex-wrap gap-2"><input id="m-nama" required placeholder="Nama" class="${ISIAN}">
  <select id="m-dusun" class="${ISIAN}">${DUSUN.slice(0, 4).map(d => `<option>${d}</option>`).join('')}</select>
  <select id="m-asnaf" class="${ISIAN}">${Object.keys(ARTI_ASNAF).map(a => `<option>${a}</option>`).join('')}</select><button class="${TOMBOL}">Tambah</button></form>
  <p class="text-sm text-slate-500">Status mengikuti periode yang dipilih di atas.</p><div id="m-hasil"></div></div>`);
$('view-mustahik').prepend(panel);
function renderMustahik() {
  const terima = dataPenyaluran.filter(d => !setor(d) && dalam(d));
  $('m-hasil').innerHTML = DUSUN.slice(0, 4).map(ds => {
    const orang = daftar.filter(m => m.dusun === ds);
    const baris = orang.map(m => { const n = terima.filter(d => kunci(d) === kunci(m)).length;
      return [aman(m.nama), m.asnaf, n === 0 ? '<b style="color:#b45309">Belum menerima</b>' : n === 1 ? 'Sudah' : `<b style="color:#dc2626">${n} kali</b>`,
        `<button onclick="salurkan('${m.id}')" class="text-blue-700 mr-3">Salurkan</button><button onclick="hapusCalon('${m.id}')" class="text-red-600">Hapus</button>`]; });
    return tabel(`Dusun ${ds} (${orang.length})`, ['Nama', 'Asnaf', 'Status', ''], baris);
  }).join('<div class="mt-4"></div>');
}
$('f-mus').onsubmit = async e => {
  e.preventDefault();
  const m = { id: String(Date.now()), nama: $('m-nama').value.trim(), dusun: $('m-dusun').value, asnaf: $('m-asnaf').value };
  if (daftar.some(x => kunci(x) === kunci(m))) return showToast('Nama ini sudah ada di dusun tersebut.', 'error');
  try { if (online) await db.doc('mustahik/' + m.id).set(m); else daftar.push(m); } catch (err) { return gagal(err); }
  $('m-nama').value = ''; renderMustahik();
};
async function hapusCalon(id) {
  if (peran !== 'ketua') return showToast('Hanya ketua yang dapat menghapus.', 'error');
  if (!confirm('Hapus dari daftar?')) return;
  try { if (online) await db.doc('mustahik/' + id).delete(); else daftar = daftar.filter(m => m.id !== id); } catch (err) { return gagal(err); }
  renderMustahik();
}
function salurkan(id) {
  const m = daftar.find(x => x.id === id);
  navigate('penyaluran'); batalUbah('out');
  $('out-nama').value = m.nama; $('out-dusun').value = m.dusun; $('out-asnaf').value = m.asnaf;
}
const salurAsli = tambahPenyaluran;
tambahPenyaluran = e => {
  e.preventDefault();
  const d = { nama: $('out-nama').value, dusun: $('out-dusun').value, asnaf: $('out-asnaf').value }, bulan = $('out-tgl').value.slice(0, 7);
  const dobel = !setor(d) && dataPenyaluran.some(x => x.id !== sedangUbah && kunci(x) === kunci(d) && x.tanggal.startsWith(bulan));
  if (dobel && !confirm(`${d.nama} sudah menerima pada bulan ini. Tetap simpan?`)) return;
  return salurAsli(e);
};

// ---- 11: bukti lewat WhatsApp
function kirimWa(id) {
  const d = dataPenerimaan.find(x => x.id === id);
  const teks = `*TANDA BUKTI UPZ DESA CIKULAK KIDUL*\nNo: UPZ-${d.tanggal.replace(/-/g, '')}-${String(d.id).slice(-5)}\nTanggal: ${tanggalIndo(d.tanggal)}\nNama: ${d.nama}\nAsal: ${asal(d)}\nJenis: ${d.jenis}${d.jiwa ? ' (' + d.jiwa + ' jiwa)' : ''}\nDiterima: ${d.bentuk === 'barang' ? d.barang + ' ' + d.satuan : jumlah(d)}\nBendahara: ${atur.bendahara}\nJl. Siliwangi No. 96 Desa Cikulak Kidul\n\nJazakumullah khairan katsiran.`;
  window.open('https://wa.me/?text=' + encodeURIComponent(teks), '_blank', 'noopener');
}

// ---- 12: kalkulator zakat maal
atur.emas = ''; KUNCI.push('emas');
$('atur-atasnama').closest('label').after(buat(`<label class="block text-xs font-medium text-gray-600">Harga emas per gram (Rp), untuk kalkulator<input id="atur-emas" type="number" class="w-full ${ISIAN} mt-1"></label>`));
const angkaKal = (id, l) => `<label class="text-sm">${l}<input type="number" min="0" id="${id}" class="w-full ${ISIAN} mt-1" inputmode="numeric"></label>`;
const kal = buat(`<div class="bg-white p-6 rounded-3xl border border-slate-200"><h3 class="text-lg font-bold">Hitung Zakat Maal</h3><p class="text-sm text-slate-600 mb-3">Untuk harta yang sudah dimiliki 1 tahun.</p>
  <div class="grid sm:grid-cols-2 gap-3">${angkaKal('k-uang', 'Uang dan tabungan')}${angkaKal('k-emas', 'Nilai emas dan perak simpanan')}${angkaKal('k-usaha', 'Modal dagang dan piutang lancar')}${angkaKal('k-utang', 'Utang jatuh tempo')}${angkaKal('k-harga', 'Harga emas per gram hari ini')}</div>
  <p id="k-hasil" class="mt-4 font-semibold" aria-live="polite"></p></div>`);
$('bayar').before(kal);
kal.oninput = () => {
  const harga = angka('k-harga') || +atur.emas || 0, harta = angka('k-uang') + angka('k-emas') + angka('k-usaha') - angka('k-utang');
  $('k-hasil').textContent = !harga ? 'Isi harga emas per gram dulu.' : harta >= 85 * harga
    ? `Wajib zakat: ${formatRupiah(Math.ceil(harta * 0.025))} (2,5% dari ${formatRupiah(harta)})`
    : `Belum mencapai nisab ${formatRupiah(85 * harga)} (85 gram emas). Tetap bisa berinfaq.`;
};

window.addEventListener('DOMContentLoaded', () => {
  renderTables();
  if (online) auth.onAuthStateChanged(u => { if (u) dengar(db.collection('mustahik'), s => { daftar = s.docs.map(x => x.data()); renderMustahik(); }); });
});
