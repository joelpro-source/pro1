/* =====================================================================
 *  WEBSITE LAPORAN EKSKUL — logika tampilan
 *  Data disimpan di Google Sheets melalui Google Apps Script (config.js)
 * ===================================================================== */
(function () {
  'use strict';

  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const PERAN = { admin: 'Admin', guru: 'Guru', kepsek: 'Kepala Sekolah' };
  const MAKS_FOTO = 3;

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const app = $('#app');

  /* ------------------------- penyimpanan lokal ------------------------- */
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('eskul_' + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('eskul_' + k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { localStorage.removeItem('eskul_' + k); } catch (e) { } }
  };

  const S = {
    token: store.get('token'),
    user: store.get('user'),
    sekolah: store.get('sekolah') || { namaSekolah: 'Laporan Ekskul' },
    ekskul: null // cache daftar ekskul user
  };

  /* ------------------------------ helper ------------------------------ */
  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hariIniLokal() {
    // tanggal hari ini menurut WIB
    const d = new Date(Date.now() + (7 * 60 + new Date().getTimezoneOffset()) * 60000);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function parseTgl(t) { const p = t.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2] || 1); }
  function namaHari(t) { return HARI[parseTgl(t).getDay()]; }
  function fmtTgl(t, opt) {
    if (!t) return '';
    const d = parseTgl(t);
    const s = d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
    return opt === 'pendek' ? s : HARI[d.getDay()] + ', ' + s;
  }
  function fmtBulan(ym) { const p = ym.split('-'); return BULAN[Number(p[1]) - 1] + ' ' + p[0]; }
  function fotoUrl(id, w) { return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + (w || 800); }
  function fotoBesar(id) { return 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view'; }
  function inisial(s) { return String(s || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase(); }

  function toast(msg, jenis) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show ' + (jenis || '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.className = 'toast'; }, 3800);
  }
  let loadingCount = 0;
  function loading(on, teks) {
    loadingCount += on ? 1 : -1;
    if (loadingCount < 0) loadingCount = 0;
    $('#loading-text').textContent = teks || 'Memuat…';
    $('#loading').classList.toggle('hidden', loadingCount === 0);
  }

  /* -------------------------------- API -------------------------------- */
  async function api(action, data, teks) {
    if (!window.CONFIG || !CONFIG.API_URL || CONFIG.API_URL.indexOf('GANTI_DENGAN') >= 0) {
      throw new Error('URL Apps Script belum diatur di config.js. Lihat PANDUAN.md.');
    }
    if (teks !== false) loading(true, teks);
    try {
      const res = await fetch(CONFIG.API_URL, {
        method: 'POST',
        body: JSON.stringify(Object.assign({ action: action, token: S.token }, data || {}))
      });
      let j;
      try { j = await res.json(); } catch (e) { throw new Error('Server tidak merespons dengan benar. Periksa deployment Apps Script.'); }
      if (!j.ok) {
        if (j.code === 'AUTH') { keluarLokal(); location.hash = '#/login'; }
        throw new Error(j.error || 'Terjadi kesalahan.');
      }
      return j.data;
    } catch (e) {
      if (e instanceof TypeError) throw new Error('Gagal terhubung ke server. Periksa koneksi internet Anda.');
      throw e;
    } finally {
      if (teks !== false) loading(false);
    }
  }

  function keluarLokal() {
    S.token = null; S.user = null; S.ekskul = null;
    store.del('token'); store.del('user');
  }

  async function daftarEkskul(paksa) {
    if (!S.ekskul || paksa) S.ekskul = await api('daftarEkskul', {}, false);
    return S.ekskul;
  }

  /* ------------------------------ modal ------------------------------ */
  function bukaModal(judul, isi, foot, lebar) {
    const card = $('#modal-card');
    card.style.maxWidth = lebar || '';
    card.innerHTML =
      '<div class="modal-head"><h2>' + esc(judul) + '</h2><button class="modal-close" data-close aria-label="Tutup">×</button></div>' +
      '<div class="modal-body">' + isi + '</div>' + (foot ? '<div class="modal-foot">' + foot + '</div>' : '');
    $('#modal').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    return card;
  }
  function tutupModal() {
    $('#modal').classList.add('hidden');
    document.body.style.overflow = '';
  }
  $('#modal').addEventListener('click', e => {
    if (e.target.id === 'modal' || e.target.closest('[data-close]')) tutupModal();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') tutupModal(); });

  /* ----------------------------- header ----------------------------- */
  function menuUntuk(peran) {
    if (peran === 'guru') return [['#/lapor', 'Isi Laporan'], ['#/riwayat', 'Riwayat'], ['#/bulanan', 'Laporan Bulanan'], ['#/akun', 'Akun']];
    if (peran === 'kepsek') return [['#/dasbor', 'Dasbor'], ['#/riwayat', 'Riwayat'], ['#/bulanan', 'Laporan Bulanan'], ['#/akun', 'Akun']];
    if (peran === 'admin') return [['#/dasbor', 'Dasbor'], ['#/lapor', 'Isi Laporan'], ['#/riwayat', 'Riwayat'], ['#/bulanan', 'Laporan Bulanan'], ['#/kelola/Users', 'Kelola Data'], ['#/akun', 'Akun']];
    return [];
  }
  function berandaUntuk(peran) { return peran === 'guru' ? '#/lapor' : '#/dasbor'; }

  function renderHeader() {
    const sek = S.sekolah || {};
    $('#brand-school').textContent = sek.namaSekolah || 'Laporan Ekskul';
    document.title = 'Laporan Ekskul' + (sek.namaSekolah ? ' – ' + sek.namaSekolah : '');
    const mark = $('#brand-mark');
    if (sek.logoUrl) { mark.style.backgroundImage = 'url("' + sek.logoUrl.replace(/"/g, '') + '")'; mark.textContent = ''; }
    else { mark.style.backgroundImage = ''; mark.textContent = inisial(sek.namaSekolah || 'LE'); }

    const h = location.hash || '#/';
    if (S.user) {
      $('#nav').innerHTML = menuUntuk(S.user.peran).map(m =>
        '<a href="' + m[0] + '" class="' + (h.indexOf(m[0].split('/').slice(0, 2).join('/')) === 0 ? 'active' : '') + '">' + m[1] + '</a>').join('');
      $('#user-box').innerHTML =
        '<div class="user-chip"><strong>' + esc(S.user.nama) + '</strong><span class="role-badge">' + esc(PERAN[S.user.peran]) + '</span></div>' +
        '<button class="btn btn-ghost-light btn-sm" id="btn-logout">Keluar</button>';
      $('#btn-logout').onclick = async () => {
        try { await api('logout', {}, 'Keluar…'); } catch (e) { }
        keluarLokal(); location.hash = '#/'; toast('Anda telah keluar.');
      };
    } else {
      $('#nav').innerHTML = '';
      $('#user-box').innerHTML = h.indexOf('#/login') === 0 ? '' : '<a class="btn btn-gold btn-sm" href="#/login">Masuk</a>';
    }
    $('#topbar').classList.remove('open');
    $('#nav-toggle').setAttribute('aria-expanded', 'false');
  }
  $('#nav-toggle').onclick = () => {
    const open = $('#topbar').classList.toggle('open');
    $('#nav-toggle').setAttribute('aria-expanded', String(open));
  };

  /* ============================== ROUTER ============================== */
  const RUTE = {
    '': halAwal,
    login: halLogin,
    lapor: halLapor,
    riwayat: halRiwayat,
    bulanan: halBulanan,
    dasbor: halDasbor,
    kelola: halKelola,
    akun: halAkun
  };
  const BUTUH_LOGIN = { lapor: ['guru', 'admin'], riwayat: 1, bulanan: 1, dasbor: ['admin', 'kepsek'], kelola: ['admin'], akun: 1 };

  async function router() {
    const parts = (location.hash || '#/').replace(/^#\/?/, '').split('/');
    const nama = parts[0] || '';
    const fn = RUTE[nama];
    tutupModal();
    if (!fn) { location.hash = '#/'; return; }
    const syarat = BUTUH_LOGIN[nama];
    if (syarat && !S.user) { location.hash = '#/login'; return; }
    if (Array.isArray(syarat) && syarat.indexOf(S.user.peran) < 0) { location.hash = berandaUntuk(S.user.peran); return; }
    renderHeader();
    window.scrollTo(0, 0);
    try {
      await fn(parts.slice(1));
    } catch (e) {
      app.innerHTML = '<div class="container"><div class="alert alert-err"><span class="ico">⚠️</span><div><strong>Gagal memuat halaman</strong>' + esc(e.message) + '</div></div></div>';
    }
  }
  window.addEventListener('hashchange', router);

  /* ============================ HALAMAN AWAL ============================ */
  async function halAwal() {
    const sek = S.sekolah || {};
    app.innerHTML =
      '<section class="hero"><div class="hero-inner"><div>' +
      '<span class="eyebrow" id="h-eyebrow">' + esc(sek.namaSekolah || '') + '</span>' +
      '<h1>Laporan Kegiatan <em>Ekstrakurikuler</em></h1>' +
      '<p class="lead">Catat presensi siswa, materi, dan dokumentasi foto setiap pertemuan ekskul, lalu cetak laporan bulanan hanya dengan beberapa klik.</p>' +
      '<div class="row">' + (S.user
        ? '<a class="btn btn-gold btn-lg" href="' + berandaUntuk(S.user.peran) + '">Buka Halaman Saya →</a>'
        : '<a class="btn btn-gold btn-lg" href="#/login">Masuk ke Sistem →</a>') +
      '<span class="muted" style="color:rgba(255,255,255,.7)" id="h-ta">' + (sek.tahunAjaran ? 'Tahun Ajaran ' + esc(sek.tahunAjaran) : '') + '</span></div>' +
      '</div><div class="hero-card"><h3>Jadwal Ekskul</h3><ul class="sched-list" id="h-jadwal"><li><small>Memuat jadwal…</small></li></ul></div></div></section>' +
      '<section class="features">' +
      fitur('👥', 'Login per peran', 'Akun terpisah untuk Guru pembina, Admin, dan Kepala Sekolah.') +
      fitur('✅', 'Presensi cepat', 'Centang kehadiran siswa atau gunakan tombol “Tandai Semua Hadir”.') +
      fitur('📅', 'Sesuai jadwal', 'Laporan hanya bisa diisi pada hari jadwal, kecuali ada izin khusus dari admin.') +
      fitur('🖨️', 'Laporan bulanan', 'Rekap kegiatan & kehadiran siap cetak atau disimpan sebagai PDF.') +
      '</section>';

    try {
      const info = await api('info', {}, false);
      S.sekolah = info.sekolah; store.set('sekolah', info.sekolah);
      renderHeader();
      $('#h-eyebrow').textContent = info.sekolah.namaSekolah || '';
      $('#h-ta').textContent = info.sekolah.tahunAjaran ? 'Tahun Ajaran ' + info.sekolah.tahunAjaran : '';
      const hari = namaHari(info.hariIni);
      const urut = HARI.slice(1).concat(['Minggu']);
      const list = info.ekskul.slice().sort((a, b) => {
        const ia = Math.min.apply(null, a.hari.split(', ').map(h => urut.indexOf(h)).concat([9]));
        const ib = Math.min.apply(null, b.hari.split(', ').map(h => urut.indexOf(h)).concat([9]));
        return ia - ib || a.nama.localeCompare(b.nama);
      });
      $('#h-jadwal').innerHTML = list.length ? list.map(e => {
        const today = e.hari.split(', ').indexOf(hari) >= 0;
        return '<li class="' + (today ? 'today' : '') + '"><span><strong>' + esc(e.nama) + '</strong>' +
          (e.tempat ? '<br><small>' + esc(e.tempat) + '</small>' : '') + '</span><span style="text-align:right">' +
          esc(e.hari || '-') + (e.jam ? '<br><small>' + esc(e.jam) + '</small>' : '') +
          (today ? '<br><small style="color:var(--gold)">● Hari ini</small>' : '') + '</span></li>';
      }).join('') : '<li><small>Belum ada data ekskul.</small></li>';
    } catch (e) {
      const el = $('#h-jadwal');
      if (el) el.innerHTML = '<li><small>' + esc(e.message) + '</small></li>';
    }
  }
  function fitur(ico, j, p) {
    return '<div class="feature"><div class="f-ico">' + ico + '</div><h3>' + j + '</h3><p>' + p + '</p></div>';
  }

  /* =============================== LOGIN =============================== */
  async function halLogin() {
    if (S.user) { location.hash = berandaUntuk(S.user.peran); return; }
    app.innerHTML =
      '<div class="login-wrap"><div class="login-card"><div class="card">' +
      '<h1>Masuk</h1><p class="muted small" style="margin:6px 0 0">' + esc(S.sekolah.namaSekolah || '') + '</p>' +
      '<div class="role-row"><span class="badge b-info">Guru</span><span class="badge b-warn">Admin</span><span class="badge b-ok">Kepala Sekolah</span></div>' +
      '<form id="f-login" class="grid" autocomplete="on">' +
      '<label class="field"><span>Username</span><input type="text" name="username" autocomplete="username" required autofocus></label>' +
      '<label class="field"><span>Password</span><input type="password" name="password" autocomplete="current-password" required></label>' +
      '<div id="login-err"></div>' +
      '<button class="btn btn-primary btn-lg btn-block" type="submit">Masuk</button>' +
      '<p class="muted small" style="margin:0;text-align:center">Peran (Guru / Admin / Kepala Sekolah) dikenali otomatis dari akun Anda.</p>' +
      '</form></div><p style="text-align:center"><a href="#/">← Kembali ke halaman awal</a></p></div></div>';

    $('#f-login').onsubmit = async ev => {
      ev.preventDefault();
      const f = ev.target;
      $('#login-err').innerHTML = '';
      try {
        const r = await api('login', { username: f.username.value, password: f.password.value }, 'Memeriksa akun…');
        S.token = r.token; S.user = r.user; S.sekolah = r.sekolah; S.ekskul = null;
        store.set('token', r.token); store.set('user', r.user); store.set('sekolah', r.sekolah);
        toast('Selamat datang, ' + r.user.nama + '!', 'ok');
        location.hash = berandaUntuk(r.user.peran);
      } catch (e) {
        $('#login-err').innerHTML = '<div class="alert alert-err"><span class="ico">⚠️</span><div>' + esc(e.message) + '</div></div>';
      }
    };
  }

  /* ============================ ISI LAPORAN ============================ */
  async function halLapor() {
    app.innerHTML = '<div class="container"><div class="page-head"><div><h1>Isi Laporan Ekskul</h1>' +
      '<p>Pilih ekskul dan tanggal kegiatan, tandai kehadiran, tulis materi, lalu unggah foto bukti.</p></div></div>' +
      '<div class="card"><div class="grid grid-2">' +
      '<label class="field"><span>Ekskul</span><select id="l-eks"><option>Memuat…</option></select></label>' +
      '<label class="field"><span>Tanggal kegiatan</span><input type="date" id="l-tgl"></label>' +
      '</div><div id="l-jadwal" class="small muted" style="margin-top:8px"></div></div>' +
      '<div id="l-isi"></div></div>';

    const data = await daftarEkskul(true);
    const sel = $('#l-eks');
    if (!data.ekskul.length) {
      sel.innerHTML = '<option value="">—</option>';
      $('#l-isi').innerHTML = '<div class="card"><div class="empty"><span class="big">📭</span>Anda belum terdaftar sebagai pembina ekskul mana pun.<br>Hubungi admin sekolah.</div></div>';
      return;
    }
    const tgl = $('#l-tgl');
    tgl.value = data.hariIni;
    tgl.max = data.hariIni;
    sel.innerHTML = data.ekskul.map(e => '<option value="' + esc(e.id) + '">' + esc(e.nama) +
      (e.jadwalHariIni ? ' — jadwal hari ini' : '') + '</option>').join('');
    const hariIni = data.ekskul.filter(e => e.jadwalHariIni)[0];
    const terakhir = store.get('eksTerakhir');
    const bukaTgl = store.get('bukaTanggal'); // dari tombol "Buka di form" di Riwayat
    store.del('bukaTanggal');
    const adaTerakhir = terakhir && data.ekskul.some(e => e.id === terakhir);
    if (bukaTgl && adaTerakhir) { sel.value = terakhir; tgl.value = bukaTgl; }
    else if (hariIni) sel.value = hariIni.id;
    else if (adaTerakhir) sel.value = terakhir;

    const muat = () => { store.set('eksTerakhir', sel.value); muatFormLaporan(sel.value, tgl.value); };
    sel.onchange = muat;
    tgl.onchange = () => { if (tgl.value) muat(); };
    muat();
  }

  let nomorMuat = 0;
  async function muatFormLaporan(ekskulId, tanggal) {
    const nomor = ++nomorMuat;
    const eks = S.ekskul.ekskul.filter(e => e.id === ekskulId)[0];
    $('#l-jadwal').innerHTML = eks ? '📅 Jadwal: <b>' + esc(eks.hari.join(', ') || 'belum diatur') + '</b>' +
      (eks.jam ? ' · ' + esc(eks.jam) : '') + (eks.tempat ? ' · ' + esc(eks.tempat) : '') + ' · Pembina: ' + esc(eks.pembina || '-') : '';
    const box = $('#l-isi');
    box.innerHTML = '';
    let d;
    try {
      d = await api('formLaporan', { ekskulId: ekskulId, tanggal: tanggal }, 'Memeriksa jadwal…');
      if (nomor !== nomorMuat || !document.body.contains(box)) return; // sudah ada permintaan yang lebih baru
    } catch (e) {
      if (nomor !== nomorMuat) return;
      box.innerHTML = '<div class="card"><div class="alert alert-err"><span class="ico">⚠️</span><div>' + esc(e.message) + '</div></div></div>';
      return;
    }
    const st = d.status;
    const lap = d.laporan;
    let banner;
    if (!st.boleh) banner = '<div class="alert alert-err"><span class="ico">🔒</span><div><strong>Laporan belum bisa diisi</strong>' + esc(st.alasan) + '</div></div>';
    else if (st.mode === 'jadwal') banner = '<div class="alert alert-ok"><span class="ico">✅</span><div><strong>' + esc(fmtTgl(tanggal)) + '</strong>' + esc(st.pesan) + '</div></div>';
    else if (st.mode === 'izin') banner = '<div class="alert alert-warn"><span class="ico">🔓</span><div><strong>Pengisian di luar jadwal</strong>' + esc(st.pesan) + '</div></div>';
    else banner = '<div class="alert alert-info"><span class="ico">🛠️</span><div><strong>' + esc(fmtTgl(tanggal)) + '</strong>' + esc(st.pesan) + '</div></div>';

    if (lap) {
      banner += '<div class="alert alert-info" style="margin-top:10px"><span class="ico">📝</span><div><strong>Laporan untuk tanggal ini sudah ada</strong>' +
        (st.boleh ? 'Anda sedang mengubah laporan yang sudah tersimpan. ' : '') + 'Terakhir disimpan: ' + esc(lap.diubah || '-') + '</div></div>';
    }

    const kunci = !st.boleh;
    const hadirAwal = lap ? lap.hadir : [];
    const siswaHtml = d.siswa.length ? d.siswa.map(s => {
      const on = hadirAwal.indexOf(s.id) >= 0;
      return '<label class="att-item' + (on ? ' on' : '') + '"><input type="checkbox" value="' + esc(s.id) + '"' + (on ? ' checked' : '') + (kunci ? ' disabled' : '') + '>' +
        '<span class="tick">' + (on ? '✓' : '') + '</span><span class="who"><strong>' + esc(s.nama) + '</strong><small>' + esc(s.kelas || '') + '</small></span>' +
        '<span class="state">' + (on ? 'HADIR' : 'TIDAK HADIR') + '</span></label>';
    }).join('') : '<div class="empty" style="grid-column:1/-1"><span class="big">👥</span>Belum ada siswa terdaftar di ekskul ini. Hubungi admin.</div>';

    $('#l-isi').innerHTML =
      '<div class="card" style="margin-top:16px">' + banner + '</div>' +
      (kunci && !lap ? '' :
        '<form id="f-lapor">' +
        '<div class="card"><h2>1. Kehadiran Siswa</h2>' +
        '<div class="att-toolbar">' +
        (kunci ? '' : '<button type="button" class="btn btn-green btn-sm" id="b-semua">✓ Tandai Semua Hadir</button><button type="button" class="btn btn-light btn-sm" id="b-kosong">Kosongkan</button>') +
        '<span class="spacer"></span><span class="att-count" id="att-count"></span></div>' +
        '<div class="att-list' + (kunci ? ' disabled' : '') + '" id="att-list">' + siswaHtml + '</div></div>' +
        '<div class="card"><h2>2. Materi Kegiatan</h2>' +
        '<label class="field"><span>Materi / kegiatan hari ini <b style="color:var(--red)">*</b></span><textarea id="l-materi" required placeholder="Contoh: Latihan baris-berbaris dan pengenalan sandi morse."' + (kunci ? ' disabled' : '') + '>' + esc(lap ? lap.materi : '') + '</textarea></label>' +
        '<label class="field" style="margin-top:12px"><span>Catatan (opsional)</span><input type="text" id="l-catatan" placeholder="Contoh: Persiapan lomba bulan depan" value="' + esc(lap ? lap.catatan : '') + '"' + (kunci ? ' disabled' : '') + '></label></div>' +
        '<div class="card"><h2>3. Foto Bukti Kegiatan</h2>' +
        '<p class="small muted" style="margin:-6px 0 12px">Minimal 1, maksimal ' + MAKS_FOTO + ' foto. Foto otomatis dikompres agar unggah lebih cepat.</p>' +
        '<div class="photo-grid" id="foto-grid"></div>' +
        '<input type="file" id="foto-input" accept="image/*" multiple hidden></div>' +
        (kunci ? '' : '<div class="card"><div class="row"><span class="small muted" id="ringkas"></span><span class="spacer"></span>' +
          '<button type="submit" class="btn btn-primary btn-lg">' + (lap ? 'Simpan Perubahan' : 'Kirim Laporan') + '</button></div></div>') +
        '</form>');

    if (kunci && !lap) return;

    // ---- kehadiran ----
    const list = $('#att-list');
    const hitung = () => {
      const cb = $$('input[type=checkbox]', list);
      const n = cb.filter(c => c.checked).length;
      $('#att-count').innerHTML = 'Hadir: <b>' + n + '</b> / ' + cb.length + (cb.length ? ' · Tidak hadir: ' + (cb.length - n) : '');
      if ($('#ringkas')) $('#ringkas').textContent = n + ' hadir dari ' + cb.length + ' siswa';
    };
    const setItem = (c, on) => {
      c.checked = on;
      const item = c.closest('.att-item');
      item.classList.toggle('on', on);
      item.querySelector('.tick').textContent = on ? '✓' : '';
      item.querySelector('.state').textContent = on ? 'HADIR' : 'TIDAK HADIR';
    };
    list.addEventListener('change', e => { if (e.target.type === 'checkbox') { setItem(e.target, e.target.checked); hitung(); } });
    if (!kunci) {
      $('#b-semua').onclick = () => { $$('input[type=checkbox]', list).forEach(c => setItem(c, true)); hitung(); toast('Semua siswa ditandai hadir.'); };
      $('#b-kosong').onclick = () => { $$('input[type=checkbox]', list).forEach(c => setItem(c, false)); hitung(); };
    }
    hitung();

    // ---- foto ----
    const foto = { lama: lap ? lap.foto.slice() : [], baru: [] };
    const grid = $('#foto-grid');
    const input = $('#foto-input');
    const renderFoto = () => {
      const total = foto.lama.length + foto.baru.length;
      grid.innerHTML =
        foto.lama.map((id, i) => '<div class="photo"><img src="' + fotoUrl(id, 400) + '" alt="Foto kegiatan ' + (i + 1) + '" loading="lazy">' +
          (kunci ? '' : '<button type="button" class="rm" data-lama="' + i + '" aria-label="Hapus foto">×</button>') + '<span class="tag">tersimpan</span></div>').join('') +
        foto.baru.map((src, i) => '<div class="photo"><img src="' + src + '" alt="Foto baru ' + (i + 1) + '">' +
          '<button type="button" class="rm" data-baru="' + i + '" aria-label="Hapus foto">×</button><span class="tag">baru</span></div>').join('') +
        (!kunci && total < MAKS_FOTO ? '<label class="upload-box" for="foto-input"><span><span class="big">📷</span>Tambah foto<br><small class="muted">' + total + '/' + MAKS_FOTO + '</small></span></label>' : '') +
        (kunci && !total ? '<p class="muted small">Tidak ada foto.</p>' : '');
    };
    grid.addEventListener('click', e => {
      const b = e.target.closest('.rm');
      if (!b) return;
      if (b.dataset.lama !== undefined) foto.lama.splice(Number(b.dataset.lama), 1);
      else foto.baru.splice(Number(b.dataset.baru), 1);
      renderFoto();
    });
    input.onchange = async () => {
      const files = Array.from(input.files || []);
      input.value = '';
      const sisa = MAKS_FOTO - foto.lama.length - foto.baru.length;
      if (files.length > sisa) toast('Maksimal ' + MAKS_FOTO + ' foto. Hanya ' + sisa + ' foto pertama yang dipakai.', 'err');
      loading(true, 'Menyiapkan foto…');
      try {
        for (const f of files.slice(0, sisa)) foto.baru.push(await kompresFoto(f));
      } catch (e) { toast(e.message, 'err'); }
      loading(false);
      renderFoto();
    };
    renderFoto();

    if (kunci) return;

    // ---- kirim ----
    $('#f-lapor').onsubmit = async ev => {
      ev.preventDefault();
      const hadir = $$('input[type=checkbox]', list).filter(c => c.checked).map(c => c.value);
      const materi = $('#l-materi').value.trim();
      if (!materi) { toast('Materi kegiatan wajib diisi.', 'err'); $('#l-materi').focus(); return; }
      if (!foto.lama.length && !foto.baru.length) { toast('Unggah minimal 1 foto bukti kegiatan.', 'err'); return; }
      if (!hadir.length && !confirm('Belum ada siswa yang ditandai hadir. Tetap kirim laporan?')) return;
      try {
        const r = await api('simpanLaporan', {
          ekskulId: ekskulId, tanggal: tanggal, materi: materi, catatan: $('#l-catatan').value,
          hadir: hadir, fotoLama: foto.lama, fotoBaru: foto.baru.map(src => ({ data: src }))
        }, foto.baru.length ? 'Mengunggah foto & menyimpan…' : 'Menyimpan laporan…');
        toast((r.diperbarui ? 'Laporan diperbarui' : 'Laporan terkirim') + ' · ' + r.jumlahHadir + '/' + r.jumlahSiswa + ' hadir', 'ok');
        muatFormLaporan(ekskulId, tanggal);
      } catch (e) {
        toast(e.message, 'err');
      }
    };
  }

  function kompresFoto(file, maks, mutu) {
    maks = maks || 1280; mutu = mutu || 0.78;
    return new Promise((resolve, reject) => {
      if (!/^image\//.test(file.type)) { reject(new Error('"' + file.name + '" bukan file gambar.')); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, maks / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * s);
        c.height = Math.round(img.naturalHeight * s);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', mutu));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gambar "' + file.name + '" tidak bisa dibaca. Coba format JPG/PNG.')); };
      img.src = url;
    });
  }

  /* ============================== RIWAYAT ============================== */
  async function halRiwayat() {
    const bulanAwal = store.get('bulanRiwayat') || hariIniLokal().slice(0, 7);
    app.innerHTML = '<div class="container"><div class="page-head"><div><h1>Riwayat Laporan</h1>' +
      '<p>Daftar laporan kegiatan yang sudah dikirim. Klik untuk melihat detail & foto.</p></div></div>' +
      '<div class="card"><div class="grid grid-2">' +
      '<label class="field"><span>Ekskul</span><select id="r-eks"><option value="">Semua ekskul</option></select></label>' +
      '<label class="field"><span>Bulan</span><input type="month" id="r-bln" value="' + esc(bulanAwal) + '"></label>' +
      '</div></div><div id="r-isi" style="margin-top:16px"></div></div>';
    const data = await daftarEkskul();
    $('#r-eks').innerHTML += data.ekskul.map(e => '<option value="' + esc(e.id) + '">' + esc(e.nama) + '</option>').join('');
    const muat = async () => {
      const bln = $('#r-bln').value;
      if (!bln) return;
      store.set('bulanRiwayat', bln);
      const box = $('#r-isi');
      try {
        const rows = await api('daftarLaporan', { ekskulId: $('#r-eks').value, bulan: bln });
        if (!rows.length) { box.innerHTML = '<div class="card"><div class="empty"><span class="big">🗂️</span>Belum ada laporan pada ' + esc(fmtBulan(bln)) + '.</div></div>'; return; }
        box.innerHTML = '<p class="small muted">' + rows.length + ' laporan pada ' + esc(fmtBulan(bln)) + '</p><div class="report-list">' + rows.map((r, i) => {
          const p = r.jumlahSiswa ? Math.round(r.jumlahHadir * 100 / r.jumlahSiswa) : 0;
          return '<button class="report-item" data-i="' + i + '"><span class="thumb" style="background-image:url(\'' + (r.foto[0] ? fotoUrl(r.foto[0], 300) : '') + '\')"></span>' +
            '<span><h3>' + esc(r.ekskul) + ' <span class="muted small" style="font-weight:600">· ' + esc(fmtTgl(r.tanggal)) + '</span></h3>' +
            '<p>' + esc(r.materi) + '</p></span>' +
            '<span class="meta"><span class="badge ' + (p >= 75 ? 'b-ok' : p >= 50 ? 'b-warn' : 'b-err') + '">' + r.jumlahHadir + '/' + r.jumlahSiswa + ' hadir</span></span></button>';
        }).join('') + '</div>';
        $$('.report-item', box).forEach(b => b.onclick = () => detailLaporan(rows[Number(b.dataset.i)], muat));
      } catch (e) {
        box.innerHTML = '<div class="alert alert-err"><span class="ico">⚠️</span><div>' + esc(e.message) + '</div></div>';
      }
    };
    $('#r-eks').onchange = muat;
    $('#r-bln').onchange = muat;
    muat();
  }

  function detailLaporan(r, setelahHapus) {
    const isi =
      '<p style="margin:0 0 4px"><span class="badge b-info">' + esc(fmtTgl(r.tanggal)) + '</span></p>' +
      '<table class="tbl" style="margin:10px 0 16px"><tbody>' +
      '<tr><td class="muted" style="width:130px">Pembina</td><td>' + esc(r.guru) + '</td></tr>' +
      '<tr><td class="muted">Materi</td><td style="white-space:pre-wrap">' + esc(r.materi) + '</td></tr>' +
      (r.catatan ? '<tr><td class="muted">Catatan</td><td>' + esc(r.catatan) + '</td></tr>' : '') +
      '<tr><td class="muted">Kehadiran</td><td><b>' + r.jumlahHadir + '</b> dari ' + r.jumlahSiswa + ' siswa</td></tr>' +
      '<tr><td class="muted">Disimpan</td><td class="small">' + esc(r.dibuat) + (r.diubah ? ' (diubah ' + esc(r.diubah) + ')' : '') + '</td></tr>' +
      '</tbody></table>' +
      '<div class="photo-grid" style="margin-bottom:16px">' + r.foto.map(id =>
        '<a class="photo" href="' + fotoBesar(id) + '" target="_blank" rel="noopener"><img src="' + fotoUrl(id, 600) + '" alt="Foto kegiatan" loading="lazy"></a>').join('') + '</div>' +
      '<div class="grid grid-2"><div><h3 style="font-size:14px;margin-bottom:6px;color:var(--green)">Hadir (' + r.hadir.length + ')</h3><ol class="small" style="margin:0;padding-left:20px">' +
      r.hadir.map(n => '<li>' + esc(n) + '</li>').join('') + '</ol></div>' +
      '<div><h3 style="font-size:14px;margin-bottom:6px;color:var(--red)">Tidak hadir (' + r.tidakHadir.length + ')</h3><ol class="small" style="margin:0;padding-left:20px">' +
      r.tidakHadir.map(n => '<li>' + esc(n) + '</li>').join('') + '</ol></div></div>';
    const foot = (S.user.peran === 'admin' ? '<button class="btn btn-danger" id="d-hapus">Hapus laporan</button><span class="spacer"></span>' : '') +
      (S.user.peran !== 'kepsek' ? '<button class="btn btn-light" id="d-ubah">Buka di form</button>' : '') +
      '<button class="btn btn-primary" data-close>Tutup</button>';
    bukaModal(r.ekskul, isi, foot, '720px');
    const ubah = $('#d-ubah');
    if (ubah) ubah.onclick = () => {
      store.set('eksTerakhir', r.ekskulId);
      store.set('bukaTanggal', r.tanggal);
      location.hash = '#/lapor';
    };
    const hapus = $('#d-hapus');
    if (hapus) hapus.onclick = async () => {
      if (!confirm('Hapus laporan ' + r.ekskul + ' tanggal ' + fmtTgl(r.tanggal) + '? Foto juga akan dihapus.')) return;
      try {
        await api('dataHapus', { sheet: 'Laporan', id: r.id }, 'Menghapus…');
        tutupModal(); toast('Laporan dihapus.', 'ok'); setelahHapus();
      } catch (e) { toast(e.message, 'err'); }
    };
  }

  /* ========================== LAPORAN BULANAN ========================== */
  async function halBulanan() {
    const bisaRekap = S.user.peran !== 'guru';
    app.innerHTML = '<div class="container">' +
      '<div class="no-print"><div class="page-head"><div><h1>Laporan Bulanan</h1>' +
      '<p>Rekap kegiatan dan kehadiran siswa per bulan, siap dicetak atau disimpan sebagai PDF.</p></div></div>' +
      '<div class="card"><div class="grid grid-3">' +
      '<label class="field"><span>Ekskul</span><select id="b-eks">' + (bisaRekap ? '<option value="*">📊 Rekap semua ekskul</option>' : '') + '</select></label>' +
      '<label class="field"><span>Bulan</span><input type="month" id="b-bln" value="' + esc(store.get('bulanCetak') || hariIniLokal().slice(0, 7)) + '"></label>' +
      '<div class="field"><span>&nbsp;</span><button class="btn btn-primary btn-block" id="b-tampil">Tampilkan Laporan</button></div>' +
      '</div><div class="row" style="margin-top:12px">' +
      '<label class="check-pill"><input type="checkbox" id="b-foto" checked><span>Sertakan foto dokumentasi</span></label>' +
      '<label class="check-pill"><input type="checkbox" id="b-matriks" checked><span>Sertakan rekap per pertemuan</span></label>' +
      '</div></div></div>' +
      '<div id="b-isi" style="margin-top:16px"></div></div>';
    const data = await daftarEkskul();
    $('#b-eks').innerHTML += data.ekskul.map(e => '<option value="' + esc(e.id) + '">' + esc(e.nama) + '</option>').join('');
    if (!data.ekskul.length && !bisaRekap) {
      $('#b-isi').innerHTML = '<div class="card"><div class="empty"><span class="big">📭</span>Anda belum terdaftar sebagai pembina ekskul.</div></div>';
      return;
    }
    const pilihan = store.get('eksCetak');
    if (pilihan && $$('#b-eks option').some(o => o.value === pilihan)) $('#b-eks').value = pilihan;

    let terakhir = null;
    const render = () => {
      if (!terakhir) return;
      const opsi = { foto: $('#b-foto').checked, matriks: $('#b-matriks').checked };
      const docHtml = terakhir.rekap ? docRekap(terakhir.data) : docBulanan(terakhir.data, opsi);
      $('#b-isi').innerHTML =
        '<div class="doc-toolbar no-print"><div class="row"><span class="small muted">Pratinjau ukuran A4. Gunakan <b>Cetak</b> lalu pilih printer atau <b>Simpan sebagai PDF</b>.</span><span class="spacer"></span>' +
        '<button class="btn btn-gold" id="b-cetak">🖨️ Cetak / Simpan PDF</button></div></div>' +
        '<div class="doc-scroll"><div class="doc">' + docHtml + '</div></div>';
      $('#b-cetak').onclick = () => window.print();
    };
    const tampil = async () => {
      const eks = $('#b-eks').value, bln = $('#b-bln').value;
      if (!bln) { toast('Pilih bulan terlebih dahulu.', 'err'); return; }
      store.set('eksCetak', eks); store.set('bulanCetak', bln);
      try {
        if (eks === '*') terakhir = { rekap: true, data: await api('rekapBulanan', { bulan: bln }, 'Menyusun rekap…') };
        else terakhir = { rekap: false, data: await api('laporanBulanan', { ekskulId: eks, bulan: bln }, 'Menyusun laporan…') };
        render();
      } catch (e) {
        $('#b-isi').innerHTML = '<div class="alert alert-err"><span class="ico">⚠️</span><div>' + esc(e.message) + '</div></div>';
      }
    };
    $('#b-tampil').onclick = tampil;
    $('#b-foto').onchange = render;
    $('#b-matriks').onchange = render;
    tampil();
  }

  function kopSurat(sek) {
    return '<div class="kop">' + (sek.logoUrl ? '<img src="' + esc(sek.logoUrl) + '" alt="Logo">' : '<span class="kop-spacer"></span>') +
      '<div class="kop-text"><div class="s1">LAPORAN KEGIATAN SEKOLAH</div><div class="s2">' + esc(sek.namaSekolah || '') + '</div>' +
      '<div class="s3">' + esc([sek.alamat, sek.kota].filter(Boolean).join(', ')) + '</div></div><span class="kop-spacer"></span></div>';
  }

  function blokTtd(sek, kiri, kanan, tglCetak) {
    const tempat = (sek.kota ? sek.kota + ', ' : '') + fmtTgl(tglCetak, 'pendek');
    const kol = (atas, jabatan, nama, nip) => '<div><div>' + atas + '</div><div>' + jabatan + '</div><div class="sp"></div>' +
      '<div class="nm">' + esc(nama || '(.................................)') + '</div><div>' + (nip ? 'NIP. ' + esc(nip) : '&nbsp;') + '</div></div>';
    return '<div class="ttd">' +
      kol('Mengetahui,', 'Kepala Sekolah', sek.namaKepsek, sek.nipKepsek) +
      (kanan ? kol(esc(tempat), kanan.jabatan, kanan.nama, kanan.nip) : '<div></div>') + '</div>';
  }

  function docBulanan(d, opsi) {
    const sek = d.sekolah, e = d.ekskul, r = d.ringkasan;
    const tglCetak = d.hariIni;
    const statusCls = s => s === 'Terlaksana' ? '' : (s === 'Belum lapor' ? 'st-warn' : 'st-mute');
    let h = kopSurat(sek) +
      '<div class="doc-title"><h2>Laporan Bulanan Kegiatan Ekstrakurikuler</h2><div>Bulan ' + esc(fmtBulan(d.bulan)) +
      (sek.tahunAjaran ? ' · Tahun Ajaran ' + esc(sek.tahunAjaran) : '') + '</div></div>' +
      '<table class="ident"><tbody>' +
      '<tr><td>Nama Ekstrakurikuler</td><td>:</td><td><b>' + esc(e.nama) + '</b></td></tr>' +
      '<tr><td>Pembina</td><td>:</td><td>' + esc(e.pembina || '-') + '</td></tr>' +
      '<tr><td>Jadwal</td><td>:</td><td>' + esc(e.hari || '-') + (e.jam ? ', pukul ' + esc(e.jam) : '') + '</td></tr>' +
      (e.tempat ? '<tr><td>Tempat</td><td>:</td><td>' + esc(e.tempat) + '</td></tr>' : '') +
      '<tr><td>Jumlah Anggota</td><td>:</td><td>' + d.siswa.length + ' siswa</td></tr>' +
      '</tbody></table>' +

      '<h3>A. Ringkasan</h3><table class="bordered"><thead><tr><th>Jadwal Pertemuan</th><th>Terlaksana (dilaporkan)</th><th>Belum Dilaporkan</th><th>Rata-rata Kehadiran</th></tr></thead>' +
      '<tbody><tr><td class="c">' + r.jadwal + ' kali</td><td class="c">' + r.terlaksana + ' kali</td><td class="c">' + r.belumLapor + ' kali</td><td class="c">' + r.rataHadir + '%</td></tr></tbody></table>' +

      '<h3>B. Daftar Kegiatan</h3><table class="bordered"><thead><tr><th style="width:32px">No</th><th style="width:150px">Hari, Tanggal</th><th>Materi Kegiatan</th><th style="width:70px">Hadir</th><th style="width:90px">Status</th></tr></thead><tbody>' +
      (d.kegiatan.length ? d.kegiatan.map((k, i) => '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(fmtTgl(k.tanggal)) +
        (k.terjadwal ? '' : '<br><small>(di luar jadwal)</small>') + '</td><td>' + (k.materi ? esc(k.materi) + (k.catatan ? '<br><small><i>Catatan: ' + esc(k.catatan) + '</i></small>' : '') : '<span class="st-mute">–</span>') +
        '</td><td class="c">' + (k.status === 'Terlaksana' ? k.jumlahHadir + '/' + k.jumlahSiswa : '–') + '</td><td class="c ' + statusCls(k.status) + '">' + esc(k.status) + '</td></tr>').join('')
        : '<tr><td colspan="5" class="c st-mute">Tidak ada jadwal maupun laporan pada bulan ini.</td></tr>') + '</tbody></table>';

    // rekap siswa
    const tgl = d.tanggalLaporan;
    const matriks = opsi.matriks && tgl.length > 0 && tgl.length <= 12;
    h += '<h3>C. Rekap Kehadiran Siswa</h3><table class="bordered' + (matriks && tgl.length > 6 ? ' compact' : '') + '"><thead><tr><th style="width:32px">No</th><th>Nama Siswa</th><th style="width:60px">Kelas</th>' +
      (matriks ? tgl.map(t => '<th style="width:30px">' + Number(t.slice(8)) + '</th>').join('') : '') +
      '<th style="width:60px">Hadir</th><th style="width:50px">%</th></tr></thead><tbody>' +
      (d.siswa.length ? d.siswa.map((s, i) => '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(s.nama) + '</td><td class="c">' + esc(s.kelas || '') + '</td>' +
        (matriks ? tgl.map(t => '<td class="c">' + (s.tanda[t] === 'H' ? '✓' : s.tanda[t] === 'T' ? '<span class="st-warn">✗</span>' : '–') + '</td>').join('') : '') +
        '<td class="c">' + s.hadir + '/' + s.tercatat + '</td><td class="c">' + (s.tercatat ? s.persen + '%' : '–') + '</td></tr>').join('')
        : '<tr><td colspan="' + (5 + (matriks ? tgl.length : 0)) + '" class="c st-mute">Belum ada data siswa.</td></tr>') + '</tbody></table>' +
      (matriks ? '<div class="legend">Keterangan: ✓ = Hadir, ✗ = Tidak hadir, – = belum terdaftar saat pertemuan. Angka kolom = tanggal pertemuan.</div>' : '');

    // dokumentasi
    if (opsi.foto) {
      const foto = [];
      d.kegiatan.forEach(k => (k.foto || []).forEach(id => foto.push({ id: id, tgl: k.tanggal })));
      if (foto.length) {
        h += '<h3>D. Dokumentasi Kegiatan</h3><div class="doc-photos">' + foto.map(f =>
          '<figure><img src="' + fotoUrl(f.id, 600) + '" alt="Dokumentasi ' + esc(f.tgl) + '"><figcaption>' + esc(fmtTgl(f.tgl)) + '</figcaption></figure>').join('') + '</div>';
      }
    }

    h += blokTtd(sek, null, { jabatan: 'Pembina Ekstrakurikuler', nama: e.pembinaTtd, nip: e.nipPembina }, tglCetak);
    return h;
  }

  function docRekap(d) {
    const sek = d.sekolah;
    const tot = d.ekskul.reduce((a, e) => ({ j: a.j + e.jadwal, t: a.t + e.terlaksana, b: a.b + e.belumLapor, s: a.s + e.jumlahSiswa }), { j: 0, t: 0, b: 0, s: 0 });
    const aktif = d.ekskul.filter(e => e.terlaksana);
    const rata = aktif.length ? Math.round(aktif.reduce((a, e) => a + e.rataHadir, 0) / aktif.length) : 0;
    return kopSurat(sek) +
      '<div class="doc-title"><h2>Rekapitulasi Kegiatan Ekstrakurikuler</h2><div>Bulan ' + esc(fmtBulan(d.bulan)) +
      (sek.tahunAjaran ? ' · Tahun Ajaran ' + esc(sek.tahunAjaran) : '') + '</div></div>' +
      '<table class="bordered"><thead><tr><th style="width:32px">No</th><th>Ekstrakurikuler</th><th>Pembina</th><th>Jadwal</th><th>Jml Siswa</th><th>Jadwal Pertemuan</th><th>Terlaksana</th><th>Belum Lapor</th><th>Rata-rata Hadir</th></tr></thead><tbody>' +
      (d.ekskul.length ? d.ekskul.map((e, i) => '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(e.nama) + '</td><td>' + esc(e.pembina || '-') + '</td><td>' + esc(e.hari || '-') +
        '</td><td class="c">' + e.jumlahSiswa + '</td><td class="c">' + e.jadwal + '</td><td class="c">' + e.terlaksana + '</td><td class="c' + (e.belumLapor ? ' st-warn' : '') + '">' + e.belumLapor +
        '</td><td class="c">' + (e.terlaksana ? e.rataHadir + '%' : '–') + '</td></tr>').join('') +
        '<tr><td colspan="4" class="c"><b>Jumlah</b></td><td class="c"><b>' + tot.s + '</b></td><td class="c"><b>' + tot.j + '</b></td><td class="c"><b>' + tot.t + '</b></td><td class="c"><b>' + tot.b + '</b></td><td class="c"><b>' + (aktif.length ? rata + '%' : '–') + '</b></td></tr>'
        : '<tr><td colspan="9" class="c st-mute">Belum ada data ekskul.</td></tr>') + '</tbody></table>' +
      (d.ekskul.some(e => e.belumLaporTanggal.length) ? '<h3>Catatan Laporan yang Belum Masuk</h3><table class="bordered"><thead><tr><th>Ekstrakurikuler</th><th>Tanggal belum dilaporkan</th></tr></thead><tbody>' +
        d.ekskul.filter(e => e.belumLaporTanggal.length).map(e => '<tr><td>' + esc(e.nama) + '</td><td>' + e.belumLaporTanggal.map(t => esc(fmtTgl(t))).join('; ') + '</td></tr>').join('') +
        '</tbody></table>' : '') +
      '<div class="ttd"><div></div><div><div>' + esc((sek.kota ? sek.kota + ', ' : '') + fmtTgl(d.hariIni, 'pendek')) + '</div><div>Kepala Sekolah</div><div class="sp"></div>' +
      '<div class="nm">' + esc(sek.namaKepsek || '(.................................)') + '</div><div>' + (sek.nipKepsek ? 'NIP. ' + esc(sek.nipKepsek) : '&nbsp;') + '</div></div></div>';
  }

  /* =============================== DASBOR =============================== */
  async function halDasbor() {
    app.innerHTML = '<div class="container"><div class="page-head"><div><h1>Dasbor Ekskul</h1><p id="ds-sub">Memuat…</p></div>' +
      '<a class="btn btn-gold" href="#/bulanan">🖨️ Laporan Bulanan</a></div><div id="ds-isi"></div></div>';
    const d = await api('dasbor', {});
    const rk = d.rekap.ekskul;
    const sum = rk.reduce((a, e) => ({ j: a.j + e.jadwalLewat, t: a.t + e.terlaksana, b: a.b + e.belumLapor }), { j: 0, t: 0, b: 0 });
    const aktif = rk.filter(e => e.terlaksana);
    const rata = aktif.length ? Math.round(aktif.reduce((a, e) => a + e.rataHadir, 0) / aktif.length) : 0;
    $('#ds-sub').textContent = fmtTgl(d.hariIni) + ' · Rekap bulan ' + fmtBulan(d.hariIni.slice(0, 7));
    $('#ds-isi').innerHTML =
      '<div class="grid grid-4">' +
      stat('Ekskul aktif', rk.length) + stat('Laporan bulan ini', sum.t, '/ ' + sum.j + ' jadwal') +
      stat('Belum dilaporkan', sum.b) + stat('Rata-rata kehadiran', rata + '<small>%</small>') + '</div>' +
      '<div class="card" style="margin-top:16px"><h2>Jadwal Hari Ini · ' + esc(d.namaHari) + '</h2>' +
      (d.jadwalHariIni.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Ekskul</th><th>Pembina</th><th>Waktu / Tempat</th><th>Status</th></tr></thead><tbody>' +
        d.jadwalHariIni.map(e => '<tr><td><b>' + esc(e.nama) + '</b></td><td>' + esc(e.pembina) + '</td><td class="small">' + esc([e.jam, e.tempat].filter(Boolean).join(' · ') || '-') + '</td><td>' +
          (e.sudahLapor ? '<span class="badge b-ok">Sudah lapor · ' + e.jumlahHadir + '/' + e.jumlahSiswa + ' hadir</span>' : '<span class="badge b-warn">Belum lapor</span>') + '</td></tr>').join('') +
        '</tbody></table></div>' : '<div class="empty"><span class="big">🌤️</span>Tidak ada jadwal ekskul hari ini.</div>') + '</div>' +
      '<div class="card"><h2>Rekap Bulan Ini</h2>' +
      (rk.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Ekskul</th><th>Pembina</th><th class="num">Siswa</th><th>Laporan masuk</th><th class="num">Belum lapor</th><th>Kehadiran</th></tr></thead><tbody>' +
        rk.map(e => {
          const p = e.jadwalLewat ? Math.round(e.terlaksana * 100 / e.jadwalLewat) : 0;
          return '<tr><td><b>' + esc(e.nama) + '</b><br><small class="muted">' + esc(e.hari || '-') + '</small></td><td>' + esc(e.pembina || '-') + '</td><td class="num">' + e.jumlahSiswa + '</td>' +
            '<td><div class="small">' + e.terlaksana + ' / ' + e.jadwalLewat + '</div><div class="progress"><i style="width:' + Math.min(100, p) + '%"></i></div></td>' +
            '<td class="num">' + (e.belumLapor ? '<span class="badge b-err">' + e.belumLapor + '</span>' : '<span class="badge b-ok">0</span>') + '</td>' +
            '<td>' + (e.terlaksana ? e.rataHadir + '%' : '<span class="muted">–</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">Belum ada data ekskul.' + (S.user.peran === 'admin' ? ' <a href="#/kelola/Ekskul">Tambah ekskul</a>' : '') + '</div>') +
      '</div>';
  }
  function stat(label, val, sub) {
    return '<div class="stat"><div class="label">' + esc(label) + '</div><div class="value">' + val + (sub ? ' <small>' + esc(sub) + '</small>' : '') + '</div></div>';
  }

  /* ============================ KELOLA DATA ============================ */
  const TAB_KELOLA = [['Users', 'Pengguna'], ['Ekskul', 'Ekskul'], ['Siswa', 'Siswa'], ['IzinKhusus', 'Izin Di Luar Jadwal'], ['Pengaturan', 'Pengaturan Sekolah']];

  async function halKelola(args) {
    const tab = TAB_KELOLA.some(t => t[0] === args[0]) ? args[0] : 'Users';
    app.innerHTML = '<div class="container"><div class="page-head"><div><h1>Kelola Data</h1><p>Data tersimpan langsung di Google Sheets.</p></div></div>' +
      '<nav class="tabs">' + TAB_KELOLA.map(t => '<a href="#/kelola/' + t[0] + '" class="' + (t[0] === tab ? 'active' : '') + '">' + t[1] + '</a>').join('') + '</nav>' +
      '<div id="k-isi"></div></div>';
    if (tab === 'Pengaturan') return kelolaPengaturan();
    const [rows, users, eks] = await Promise.all([
      api('dataList', { sheet: tab }),
      tab === 'Ekskul' ? api('dataList', { sheet: 'Users' }, false) : null,
      tab === 'Siswa' || tab === 'IzinKhusus' ? api('dataList', { sheet: 'Ekskul' }, false) : null
    ]);
    const ctx = { rows: rows, users: users || [], ekskul: eks || [] };
    KELOLA[tab](ctx);
  }

  function tabelKelola(opt) {
    // opt: {judul, tombol, kolom:[[judul, fn]], rows, cari:fn, filter:html, onEdit, onBaru, ekstra}
    const box = $('#k-isi');
    box.innerHTML = '<div class="card"><div class="row" style="margin-bottom:12px">' +
      '<input type="search" id="k-cari" placeholder="Cari…" style="max-width:260px">' + (opt.filter || '') +
      '<span class="spacer"></span>' + (opt.ekstra || '') + '<button class="btn btn-primary" id="k-baru">+ ' + esc(opt.tombol) + '</button></div>' +
      '<div class="small muted" id="k-jml" style="margin-bottom:8px"></div><div class="table-wrap"><table class="tbl"><thead><tr>' +
      opt.kolom.map(k => '<th>' + k[0] + '</th>').join('') + '</tr></thead><tbody id="k-body"></tbody></table></div>' +
      (opt.catatan ? '<p class="small muted" style="margin:12px 0 0">' + opt.catatan + '</p>' : '') + '</div>';
    const render = () => {
      const q = $('#k-cari').value.trim().toLowerCase();
      const list = opt.rows.filter(r => (!q || opt.cari(r).toLowerCase().indexOf(q) >= 0) && (!opt.saring || opt.saring(r)));
      $('#k-jml').textContent = list.length + ' data';
      $('#k-body').innerHTML = list.length ? list.map(r => '<tr class="click" data-id="' + esc(r.id) + '">' + opt.kolom.map(k => '<td>' + k[1](r) + '</td>').join('') + '</tr>').join('')
        : '<tr><td colspan="' + opt.kolom.length + '"><div class="empty">Belum ada data.</div></td></tr>';
    };
    $('#k-cari').oninput = render;
    $('#k-baru').onclick = () => opt.onEdit(null);
    $('#k-body').onclick = e => {
      const tr = e.target.closest('tr[data-id]');
      if (tr) opt.onEdit(opt.rows.filter(r => r.id === tr.dataset.id)[0]);
    };
    render();
    return render;
  }

  function badgeAktif(v) {
    const on = ['false', 'tidak', '0', 'no', 'nonaktif', 'n'].indexOf(String(v).toLowerCase()) < 0;
    return on ? '<span class="badge b-ok">Aktif</span>' : '<span class="badge b-mute">Nonaktif</span>';
  }
  function isAktif(v) { return ['false', 'tidak', '0', 'no', 'nonaktif', 'n'].indexOf(String(v).toLowerCase()) < 0; }
  function selAktif(v) {
    return '<label class="field"><span>Status</span><select name="aktif"><option value="TRUE"' + (isAktif(v) ? ' selected' : '') + '>Aktif</option>' +
      '<option value="FALSE"' + (!isAktif(v) ? ' selected' : '') + '>Nonaktif</option></select></label>';
  }
  function inp(name, label, val, extra, hint) {
    return '<label class="field"><span>' + label + '</span><input type="' + ((extra && extra.type) || 'text') + '" name="' + name + '" value="' + esc(val || '') + '"' +
      (extra && extra.req ? ' required' : '') + (extra && extra.ph ? ' placeholder="' + esc(extra.ph) + '"' : '') + '>' + (hint ? '<div class="hint">' + hint + '</div>' : '') + '</label>';
  }
  function pecah(v) { return String(v || '').split(/[,;]+/).map(x => x.trim()).filter(Boolean); }
  function namaEkskulDari(ref, eks) {
    return pecah(ref).map(x => { const e = eks.filter(e => e.id === x || e.nama.toLowerCase() === x.toLowerCase())[0]; return e ? e.nama : x; }).join(', ');
  }

  function formModal(judul, isi, data, onSave, onDelete) {
    const card = bukaModal(judul, '<form id="m-form" class="grid">' + isi + '<div id="m-err"></div></form>',
      (onDelete ? '<button class="btn btn-danger" id="m-del" type="button">Hapus</button><span class="spacer"></span>' : '') +
      '<button class="btn btn-light" data-close type="button">Batal</button><button class="btn btn-primary" id="m-save" type="button">Simpan</button>');
    const form = $('#m-form', card);
    const simpan = async () => {
      if (!form.reportValidity()) return;
      $('#m-err').innerHTML = '';
      try {
        await onSave(form);
      } catch (e) {
        $('#m-err').innerHTML = '<div class="alert alert-err"><span class="ico">⚠️</span><div>' + esc(e.message) + '</div></div>';
      }
    };
    $('#m-save').onclick = simpan;
    form.onsubmit = ev => { ev.preventDefault(); simpan(); };
    if (onDelete) $('#m-del').onclick = async () => {
      if (!confirm('Yakin menghapus data ini?')) return;
      try { await onDelete(); } catch (e) { $('#m-err').innerHTML = '<div class="alert alert-err"><span class="ico">⚠️</span><div>' + esc(e.message) + '</div></div>'; }
    };
    return form;
  }

  async function simpanData(sheet, data, pesan) {
    await api('dataSimpan', { sheet: sheet, data: data }, 'Menyimpan…');
    tutupModal(); toast(pesan || 'Data tersimpan.', 'ok');
    S.ekskul = null;
    router();
  }
  async function hapusData(sheet, id) {
    await api('dataHapus', { sheet: sheet, id: id }, 'Menghapus…');
    tutupModal(); toast('Data dihapus.', 'ok');
    S.ekskul = null;
    router();
  }

  const KELOLA = {
    Users(ctx) {
      tabelKelola({
        tombol: 'Pengguna', rows: ctx.rows,
        cari: r => r.username + ' ' + r.nama + ' ' + r.peran,
        kolom: [['Nama', r => '<b>' + esc(r.nama) + '</b>' + (r.nip ? '<br><small class="muted">NIP ' + esc(r.nip) + '</small>' : '')],
          ['Username', r => '<span class="small">' + esc(r.username) + '</span>'],
          ['Peran', r => '<span class="badge ' + (r.peran === 'admin' ? 'b-warn' : r.peran === 'kepsek' ? 'b-ok' : 'b-info') + '">' + esc(PERAN[r.peran] || r.peran) + '</span>'],
          ['Status', r => badgeAktif(r.aktif)]],
        catatan: 'Klik baris untuk mengubah. Pembina ekskul diatur di tab <b>Ekskul</b>.',
        onEdit(r) {
          r = r || {};
          formModal(r.id ? 'Ubah Pengguna' : 'Tambah Pengguna',
            inp('nama', 'Nama lengkap', r.nama, { req: 1 }) +
            '<div class="grid grid-2">' + inp('username', 'Username', r.username, { req: 1 }, 'Huruf kecil tanpa spasi.') + inp('nip', 'NIP (opsional)', r.nip) + '</div>' +
            '<div class="grid grid-2"><label class="field"><span>Peran</span><select name="peran">' +
            [['guru', 'Guru'], ['admin', 'Admin'], ['kepsek', 'Kepala Sekolah']].map(p => '<option value="' + p[0] + '"' + (r.peran === p[0] ? ' selected' : '') + '>' + p[1] + '</option>').join('') +
            '</select></label>' + selAktif(r.aktif) + '</div>' +
            inp('password', r.id ? 'Password baru' : 'Password', '', { type: 'password', req: !r.id }, r.id ? 'Kosongkan bila tidak ingin mengganti password.' : 'Minimal 6 karakter.'),
            r, f => simpanData('Users', { id: r.id, nama: f.nama.value, username: f.username.value, nip: f.nip.value, peran: f.peran.value, aktif: f.aktif.value, password: f.password.value }),
            r.id ? () => hapusData('Users', r.id) : null);
        }
      });
    },

    Ekskul(ctx) {
      const guru = ctx.users.filter(u => u.peran === 'guru' || u.peran === 'admin');
      const namaGuru = u => { const g = ctx.users.filter(x => x.username === u.toLowerCase())[0]; return g ? g.nama : u; };
      tabelKelola({
        tombol: 'Ekskul', rows: ctx.rows,
        cari: r => r.nama + ' ' + r.pembina + ' ' + r.hari,
        kolom: [['Ekskul', r => '<b>' + esc(r.nama) + '</b>' + (r.tempat ? '<br><small class="muted">' + esc(r.tempat) + '</small>' : '')],
          ['Pembina', r => esc(pecah(r.pembina).map(namaGuru).join(', ') || '-')],
          ['Jadwal', r => esc(r.hari || '-') + (r.jam ? '<br><small class="muted">' + esc(r.jam) + '</small>' : '')],
          ['Status', r => badgeAktif(r.aktif)]],
        onEdit(r) {
          r = r || {};
          const pb = pecah(r.pembina).map(x => x.toLowerCase());
          const hr = pecah(r.hari);
          formModal(r.id ? 'Ubah Ekskul' : 'Tambah Ekskul',
            inp('nama', 'Nama ekskul', r.nama, { req: 1, ph: 'Contoh: Pramuka' }) +
            '<div class="field"><span>Hari jadwal</span><div class="check-grid">' + HARI.slice(1).concat(['Minggu']).map(h =>
              '<label class="check-pill"><input type="checkbox" name="hari" value="' + h + '"' + (hr.indexOf(h) >= 0 ? ' checked' : '') + '><span>' + h + '</span></label>').join('') + '</div></div>' +
            '<div class="grid grid-2">' + inp('jam', 'Jam', r.jam, { ph: '14.00–15.30' }) + inp('tempat', 'Tempat', r.tempat, { ph: 'Lapangan' }) + '</div>' +
            '<div class="field"><span>Guru pembina</span><div class="check-grid">' + (guru.length ? guru.map(g =>
              '<label class="check-pill"><input type="checkbox" name="pembina" value="' + esc(g.username) + '"' + (pb.indexOf(g.username) >= 0 ? ' checked' : '') + '><span>' + esc(g.nama) + '</span></label>').join('')
              : '<span class="muted small">Belum ada akun guru. Tambahkan di tab Pengguna.</span>') + '</div></div>' + selAktif(r.aktif),
            r, f => {
              const hari = $$('input[name=hari]:checked', f).map(c => c.value);
              if (!hari.length) throw new Error('Pilih minimal satu hari jadwal.');
              return simpanData('Ekskul', { id: r.id, nama: f.nama.value, hari: hari.join(', '), jam: f.jam.value, tempat: f.tempat.value,
                pembina: $$('input[name=pembina]:checked', f).map(c => c.value).join(', '), aktif: f.aktif.value });
            }, r.id ? () => hapusData('Ekskul', r.id) : null);
        }
      });
    },

    Siswa(ctx) {
      const eks = ctx.ekskul;
      const filter = '<select id="k-fe" style="max-width:220px"><option value="">Semua ekskul</option>' + eks.map(e => '<option value="' + esc(e.id) + '">' + esc(e.nama) + '</option>').join('') + '</select>';
      const render = tabelKelola({
        tombol: 'Siswa', rows: ctx.rows, filter: filter,
        ekstra: '<button class="btn btn-light" id="k-impor">⇪ Tambah banyak</button>',
        saring: r => { const v = $('#k-fe').value; if (!v) return true; const e = eks.filter(x => x.id === v)[0]; return pecah(r.ekskul).some(x => x === e.id || x.toLowerCase() === e.nama.toLowerCase()); },
        cari: r => r.nama + ' ' + r.kelas + ' ' + namaEkskulDari(r.ekskul, eks),
        kolom: [['Nama', r => '<b>' + esc(r.nama) + '</b>'], ['Kelas', r => esc(r.kelas)], ['Ekskul', r => esc(namaEkskulDari(r.ekskul, eks))], ['Status', r => badgeAktif(r.aktif)]],
        catatan: 'Satu siswa boleh ikut lebih dari satu ekskul. Data siswa juga bisa ditempel langsung di sheet <b>Siswa</b> (kolom ekskul boleh diisi nama ekskul).',
        onEdit(r) {
          r = r || {};
          const ikut = pecah(r.ekskul).map(x => x.toLowerCase());
          formModal(r.id ? 'Ubah Siswa' : 'Tambah Siswa',
            inp('nama', 'Nama siswa', r.nama, { req: 1 }) + '<div class="grid grid-2">' + inp('kelas', 'Kelas', r.kelas, { ph: '7A' }) + selAktif(r.aktif) + '</div>' +
            '<div class="field"><span>Ekskul yang diikuti</span><div class="check-grid">' + eks.map(e =>
              '<label class="check-pill"><input type="checkbox" name="eks" value="' + esc(e.id) + '"' + (ikut.indexOf(e.id.toLowerCase()) >= 0 || ikut.indexOf(e.nama.toLowerCase()) >= 0 ? ' checked' : '') + '><span>' + esc(e.nama) + '</span></label>').join('') + '</div></div>',
            r, f => {
              const pilih = $$('input[name=eks]:checked', f).map(c => c.value);
              if (!pilih.length) throw new Error('Pilih minimal satu ekskul.');
              return simpanData('Siswa', { id: r.id, nama: f.nama.value, kelas: f.kelas.value, aktif: f.aktif.value, ekskul: pilih.join(', ') });
            }, r.id ? () => hapusData('Siswa', r.id) : null);
        }
      });
      $('#k-fe').onchange = render;
      $('#k-impor').onclick = () => {
        bukaModal('Tambah Banyak Siswa',
          '<form id="m-imp" class="grid"><label class="field"><span>Ekskul tujuan</span><select name="eks" required>' + eks.map(e => '<option value="' + esc(e.id) + '">' + esc(e.nama) + '</option>').join('') + '</select></label>' +
          '<label class="field"><span>Daftar siswa (satu per baris: <code>Nama; Kelas</code>)</span><textarea name="daftar" rows="10" placeholder="Andi Pratama; 7A&#10;Budi Santoso; 7B&#10;Citra Lestari; 8A"></textarea>' +
          '<div class="hint">Bisa disalin langsung dari Excel (kolom Nama dan Kelas).</div></label><div id="m-err"></div></form>',
          '<button class="btn btn-light" data-close>Batal</button><button class="btn btn-primary" id="m-imp-ok">Simpan</button>');
        $('#m-imp-ok').onclick = async () => {
          const f = $('#m-imp');
          const baris = f.daftar.value.split(/\r?\n/).map(l => l.split(/[;\t]/)).filter(p => p[0] && p[0].trim()).map(p => ({ nama: p[0].trim(), kelas: (p[1] || '').trim() }));
          if (!baris.length) { $('#m-err').innerHTML = '<div class="alert alert-err"><span class="ico">⚠️</span><div>Daftar siswa masih kosong.</div></div>'; return; }
          try {
            const r = await api('siswaImpor', { ekskul: f.eks.value, baris: baris }, 'Menyimpan ' + baris.length + ' siswa…');
            tutupModal(); toast(r.jumlah + ' siswa ditambahkan.', 'ok'); router();
          } catch (e) { $('#m-err').innerHTML = '<div class="alert alert-err"><span class="ico">⚠️</span><div>' + esc(e.message) + '</div></div>'; }
        };
      };
    },

    IzinKhusus(ctx) {
      const eks = ctx.ekskul;
      const today = hariIniLokal();
      const namaEks = id => id === '*' || !id ? 'Semua ekskul' : namaEkskulDari(id, eks);
      const status = r => {
        if (r.batasIsi && today > r.batasIsi) return '<span class="badge b-mute">Berakhir</span>';
        return '<span class="badge b-ok">Aktif</span>';
      };
      tabelKelola({
        tombol: 'Buka Izin', rows: ctx.rows.slice().sort((a, b) => (b.mulai || '').localeCompare(a.mulai || '')),
        cari: r => namaEks(r.ekskulId) + ' ' + r.keterangan,
        kolom: [['Ekskul', r => '<b>' + esc(namaEks(r.ekskulId)) + '</b>'],
          ['Tanggal kegiatan', r => esc(fmtTgl(r.mulai, 'pendek')) + (r.selesai && r.selesai !== r.mulai ? ' – ' + esc(fmtTgl(r.selesai, 'pendek')) : '')],
          ['Batas pengisian', r => r.batasIsi ? esc(fmtTgl(r.batasIsi, 'pendek')) : '<span class="muted">Tanpa batas</span>'],
          ['Keterangan', r => esc(r.keterangan || '-')], ['Status', status]],
        catatan: 'Izin ini membuka pengisian laporan di luar hari jadwal. Guru dapat mengisi laporan untuk <b>tanggal kegiatan</b> dalam rentang yang ditentukan, sampai <b>batas pengisian</b>. Contoh: guru lupa melapor hari Jumat → buka izin untuk tanggal Jumat itu dengan batas pengisian hari Senin.',
        onEdit(r) {
          r = r || {};
          const besok3 = new Date(parseTgl(today).getTime() + 3 * 864e5);
          const def3 = besok3.getFullYear() + '-' + pad(besok3.getMonth() + 1) + '-' + pad(besok3.getDate());
          formModal(r.id ? 'Ubah Izin Khusus' : 'Buka Izin Di Luar Jadwal',
            '<label class="field"><span>Ekskul</span><select name="eks"><option value="*">Semua ekskul</option>' + eks.map(e => '<option value="' + esc(e.id) + '"' + (r.ekskulId === e.id ? ' selected' : '') + '>' + esc(e.nama) + '</option>').join('') + '</select></label>' +
            '<div class="grid grid-2">' + inp('mulai', 'Tanggal kegiatan dari', r.mulai || today, { type: 'date', req: 1 }) + inp('selesai', 'sampai', r.selesai || r.mulai || today, { type: 'date', req: 1 }) + '</div>' +
            inp('batasIsi', 'Batas pengisian laporan', r.id ? r.batasIsi : def3, { type: 'date' }, 'Setelah tanggal ini izin otomatis tidak berlaku. Kosongkan bila tanpa batas.') +
            inp('keterangan', 'Keterangan', r.keterangan, { ph: 'Contoh: Kegiatan tambahan persiapan lomba' }),
            r, f => simpanData('IzinKhusus', { id: r.id, ekskulId: f.eks.value, mulai: f.mulai.value, selesai: f.selesai.value, batasIsi: f.batasIsi.value, keterangan: f.keterangan.value }, 'Izin khusus disimpan.'),
            r.id ? () => hapusData('IzinKhusus', r.id) : null);
        }
      });
    }
  };

  async function kelolaPengaturan() {
    const p = await api('dataList', { sheet: 'Pengaturan' });
    $('#k-isi').innerHTML = '<div class="card"><form id="f-peng" class="grid">' +
      inp('namaSekolah', 'Nama sekolah', p.namaSekolah, { req: 1 }) +
      '<div class="grid grid-2">' + inp('alamat', 'Alamat', p.alamat) + inp('kota', 'Kota (untuk tanda tangan)', p.kota) + '</div>' +
      '<div class="grid grid-2">' + inp('tahunAjaran', 'Tahun ajaran', p.tahunAjaran, { ph: '2026/2027' }) + inp('logoUrl', 'URL logo sekolah (opsional)', p.logoUrl, { ph: 'https://…/logo.png' }, 'Gunakan link gambar langsung (PNG/JPG). Tampil di kop laporan.') + '</div>' +
      '<div class="grid grid-2">' + inp('namaKepsek', 'Nama Kepala Sekolah', p.namaKepsek) + inp('nipKepsek', 'NIP Kepala Sekolah', p.nipKepsek) + '</div>' +
      '<div class="row"><span class="small muted">Folder foto Google Drive: ' + (p.folderFotoId ? '<a href="https://drive.google.com/drive/folders/' + esc(p.folderFotoId) + '" target="_blank" rel="noopener">buka folder</a>' : 'dibuat otomatis saat foto pertama diunggah') + '</span><span class="spacer"></span>' +
      '<button class="btn btn-primary" type="submit">Simpan Pengaturan</button></div></form></div>';
    $('#f-peng').onsubmit = async ev => {
      ev.preventDefault();
      const f = ev.target;
      const data = {};
      ['namaSekolah', 'alamat', 'kota', 'tahunAjaran', 'logoUrl', 'namaKepsek', 'nipKepsek'].forEach(k => { data[k] = f[k].value; });
      try {
        S.sekolah = await api('pengaturanSimpan', { data: data }, 'Menyimpan…');
        store.set('sekolah', S.sekolah); renderHeader(); toast('Pengaturan disimpan.', 'ok');
      } catch (e) { toast(e.message, 'err'); }
    };
  }

  /* ================================ AKUN ================================ */
  async function halAkun() {
    app.innerHTML = '<div class="container" style="max-width:560px"><div class="page-head"><div><h1>Akun Saya</h1></div></div>' +
      '<div class="card"><table class="tbl"><tbody><tr><td class="muted" style="width:120px">Nama</td><td><b>' + esc(S.user.nama) + '</b></td></tr>' +
      '<tr><td class="muted">Username</td><td>' + esc(S.user.username) + '</td></tr><tr><td class="muted">Peran</td><td>' + esc(PERAN[S.user.peran]) + '</td></tr></tbody></table></div>' +
      '<div class="card"><h2>Ganti Password</h2><form id="f-pw" class="grid">' +
      inp('lama', 'Password lama', '', { type: 'password', req: 1 }) + inp('baru', 'Password baru', '', { type: 'password', req: 1 }, 'Minimal 6 karakter.') +
      inp('ulang', 'Ulangi password baru', '', { type: 'password', req: 1 }) +
      '<div><button class="btn btn-primary" type="submit">Simpan Password</button></div></form></div></div>';
    $('#f-pw').onsubmit = async ev => {
      ev.preventDefault();
      const f = ev.target;
      if (f.baru.value !== f.ulang.value) { toast('Ulangi password baru tidak sama.', 'err'); return; }
      try {
        await api('gantiPassword', { passwordLama: f.lama.value, passwordBaru: f.baru.value }, 'Menyimpan…');
        f.reset(); toast('Password berhasil diganti.', 'ok');
      } catch (e) { toast(e.message, 'err'); }
    };
  }

  /* ============================== MULAI ============================== */
  renderHeader();
  router();
})();
