// Galeri foto kegiatan penyaluran: diunggah pengurus, dilihat warga
(() => {
  let daftar = [];
  const el = id => document.getElementById(id);

  function gambar() {
    const sah = daftar.filter(d => /^data:image\//.test(d.foto)).sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id - a.id);
    const kartu = (d, hapus) => `<figure class="rounded-2xl overflow-hidden border border-slate-200 bg-white">
      <button type="button" data-lihat="${d.id}" class="block w-full"><img src="${aman(d.foto)}" alt="${aman(d.judul)}" loading="lazy" class="w-full h-40 object-cover"></button>
      <figcaption class="p-3 text-sm"><p class="font-semibold text-slate-900">${aman(d.judul)}</p><p class="text-xs text-slate-500">${tanggalIndo(d.tanggal)}</p>
      ${hapus ? `<button type="button" data-hapus="${d.id}" class="mt-2 text-sm text-red-600">Hapus foto</button>` : ''}</figcaption></figure>`;
    el('galeri-warga').innerHTML = sah.length ? sah.map(d => kartu(d)).join('') : '<p class="col-span-full text-sm text-slate-500">Belum ada foto kegiatan.</p>';
    el('galeri-atur').innerHTML = sah.map(d => kartu(d, true)).join('');
  }

  async function kecilkan(berkas) {
    const g = await createImageBitmap(berkas), k = Math.min(1, 1000 / Math.max(g.width, g.height));
    const c = Object.assign(document.createElement('canvas'), { width: g.width * k, height: g.height * k });
    c.getContext('2d').drawImage(g, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  }

  async function unggah() {
    const berkas = [...el('g-foto').files], judul = el('g-judul').value.trim(), tanggal = el('g-tgl').value;
    if (!berkas.length || !judul || !tanggal) return showToast('Isi judul, tanggal, dan pilih foto.', 'error');
    el('g-unggah').disabled = true;
    try {
      for (const [i, f] of berkas.entries()) {
        const d = { id: Date.now() + i, judul, tanggal, foto: await kecilkan(f) };
        if (online) await db.doc('galeri/' + d.id).set(d); else { daftar.push(d); gambar(); }
      }
      el('g-foto').value = ''; el('g-judul').value = '';
      showToast(online ? 'Foto sudah tampil di halaman warga.' : 'Mode demo: foto hanya tampil sementara.');
    } catch (e) { showToast('Foto gagal diunggah. Cek koneksi dan aturan Firestore.', 'error'); }
    el('g-unggah').disabled = false;
  }

  document.addEventListener('click', async e => {
    const lihat = e.target.closest('[data-lihat]'), hapus = e.target.closest('[data-hapus]');
    if (lihat) {
      const d = daftar.find(x => String(x.id) === lihat.dataset.lihat), layar = el('g-layar');
      layar.querySelector('img').src = d.foto; layar.querySelector('img').alt = d.judul; layar.showModal();
    }
    if (hapus && confirm('Hapus foto ini dari halaman warga?')) {
      if (!online) { daftar = daftar.filter(x => String(x.id) !== hapus.dataset.hapus); return gambar(); }
      try { await db.doc('galeri/' + hapus.dataset.hapus).delete(); } catch (err) { showToast('Gagal menghapus foto.', 'error'); }
    }
  });

  window.addEventListener('DOMContentLoaded', () => {
    el('g-unggah').onclick = unggah;
    el('g-tgl').value = new Date().toLocaleDateString('en-CA');
    gambar();
    if (online) db.collection('galeri').orderBy('id', 'desc').limit(24).onSnapshot(s => { daftar = s.docs.map(x => x.data()); gambar(); }, () => {});
  });
})();
