// Akun demo: aktif 3 hari sejak login pertama di perangkat ini, hanya memakai data contoh.
// Dimuat setelah firebase-config.js dan SEBELUM db.js.
(() => {
  const USER = 'demo', PASS = 'demo3hari', HARI = 3;
  const MASA = HARI * 24 * 60 * 60 * 1000;
  const MULAI = 'upz-demo-mulai-' + PASS; // password baru = masa aktif baru
  const baca = (s, k) => { try { return s.getItem(k); } catch (e) { return null; } };
  const tulis = (s, k, v) => { try { s.setItem(k, v); return true; } catch (e) { return false; } };

  // sisa waktu demo (ms); 0 = habis. Jam perangkat yang dimundurkan juga dianggap habis.
  function sisa() {
    const mulai = +baca(localStorage, MULAI), akhir = +baca(localStorage, 'upz-demo-terakhir'), kini = Date.now();
    if (!mulai) return MASA;
    if (akhir && kini < akhir - 3600000) tulis(localStorage, MULAI, '1');
    else tulis(localStorage, 'upz-demo-terakhir', String(Math.max(kini, akhir)));
    return Math.max(0, +baca(localStorage, MULAI) + MASA - kini);
  }
  function keluar(pesan) {
    try { sessionStorage.removeItem('upz-demo'); if (pesan) sessionStorage.setItem('upz-demo-pesan', pesan); } catch (e) {}
    location.reload();
  }
  const HABIS = 'Masa aktif akun demo (3 hari) sudah habis. Silakan hubungi pemilik aplikasi.';
  const aktif = baca(sessionStorage, 'upz-demo') === '1' && sisa() > 0;
  // selama demo, sambungan ke database asli dimatikan
  if (aktif) window.FIREBASE_CONFIG = { ...window.FIREBASE_CONFIG, apiKey: '' };
  else if (baca(sessionStorage, 'upz-demo') === '1') { try { sessionStorage.removeItem('upz-demo'); } catch (e) {} tulis(sessionStorage, 'upz-demo-pesan', HABIS); }

  // dipasang setelah db.js selesai menyiapkan login
  window.addEventListener('load', () => {
    const loginAsli = window.handleLogin;
    window.handleLogin = e => {
      e.preventDefault();
      const u = document.getElementById('login-username').value.trim();
      const p = document.getElementById('login-password').value.trim();
      if (u.toLowerCase() !== USER) return loginAsli(e);
      if (p !== PASS) return showToast('Password demo salah.', 'error');
      if (sisa() <= 0) return showToast(HABIS, 'error');
      if (!baca(localStorage, MULAI) && !tulis(localStorage, MULAI, String(Date.now())))
        return showToast('Akun demo butuh penyimpanan browser. Matikan mode privat.', 'error');
      if (!tulis(sessionStorage, 'upz-demo', '1')) return showToast('Akun demo tidak bisa dibuka di browser ini.', 'error');
      location.reload();
    };

    // di form login, kolom boleh diisi email pengurus atau "demo"
    const isian = document.getElementById('login-username');
    if (!aktif && window.FIREBASE_CONFIG?.apiKey) isian.placeholder = 'Email pengurus atau "demo"';
    const pesan = baca(sessionStorage, 'upz-demo-pesan');
    if (pesan) { sessionStorage.removeItem('upz-demo-pesan'); showToast(pesan, 'error'); }
    if (!aktif) return;

    document.getElementById('public-screen').classList.add('hidden');
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('main-app').classList.remove('hidden');
    initDashboard();
    window.handleLogout = () => keluar();
    window.simpanPengaturan = () => showToast('Akun demo: pengaturan tidak disimpan.', 'error');
    window.unduhPengaturan = () => showToast('Akun demo: unduh pengaturan dimatikan.', 'error');

    const pita = document.createElement('div');
    pita.className = 'no-print';
    pita.style.cssText = 'position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:60;background:#fbbf24;color:#0f172a;font:600 12px sans-serif;padding:4px 12px;border-radius:0 0 10px 10px;white-space:nowrap';
    document.body.appendChild(pita);
    const perbarui = () => {
      const s = sisa();
      if (s <= 0) return keluar(HABIS);
      const j = Math.ceil(s / 3600000);
      pita.textContent = `MODE DEMO · sisa ${j >= 24 ? Math.floor(j / 24) + ' hari ' : ''}${j % 24} jam`;
    };
    perbarui();
    setInterval(perbarui, 60000);
  });
})();
