/**
 * =====================================================================
 *  API LAPORAN EKSTRAKURIKULER — Google Apps Script
 * ---------------------------------------------------------------------
 *  Cara pakai singkat (detail di PANDUAN.md):
 *  1. Buat Google Spreadsheet baru → Ekstensi → Apps Script.
 *  2. Tempel seluruh isi file ini ke Code.gs, simpan.
 *  3. Jalankan fungsi `setup` sekali (izinkan akses).
 *  4. Terapkan → Deployment baru → Aplikasi web
 *       - Jalankan sebagai : Saya
 *       - Akses            : Siapa saja
 *  5. Salin URL /exec ke bagian KONFIGURASI di index.html.
 * =====================================================================
 */

/* =====================================================================
 *  AKUN ADMIN — ubah sesuai keinginan SEBELUM menjalankan setup().
 *  Lupa password / ingin admin baru? Ubah nilai di bawah lalu jalankan
 *  fungsi buatAkunAdmin() dari editor Apps Script.
 * ===================================================================== */
const ADMIN_AWAL = {
  username: 'admin',
  password: 'admin123',
  nama: 'Administrator'
};

/* =====================================================================
 *  AKUN GURU AWAL — dibuat otomatis saat setup() (bila belum ada akun guru).
 *  Password awal semua guru: PASSWORD_GURU_AWAL (minta guru menggantinya
 *  di menu Akun). Guru yang tidak mengampu ekskul dapat dihapus admin
 *  lewat Kelola Data → Pengguna → "Hapus guru tanpa ekskul".
 *  Untuk menambahkan lagi yang belum ada, jalankan buatAkunGuruAwal().
 * ===================================================================== */
const PASSWORD_GURU_AWAL = 'guru123';
const GURU_AWAL = [
  // [username, nama lengkap]
  ['elida', 'Elida Tarigan, S.P.'],
  ['saida', 'Saida Simanjuntak, S.Th.'],
  ['juliana', 'Juliana Hutapea, S.Pd.'],
  ['sophia', 'Sophia VC Picauly, S.Kom.'],
  ['warren', 'Warren Irving Napitupulu, S.Pd.'],
  ['hanna', 'Hanna Anggi Merlina, S.E.'],
  ['lasma', 'Lasma Dame Kartini, S.Pd.'],
  ['joel', 'Joel Boy Kenoly Paais, A.Md.'],
  ['mikhael', 'Mikhael L. A. Siahaan, S.Pd.'],
  ['ane', 'Ane Cahya Sihombing, S.Pd.'],
  ['yevana', 'Yevana Arthika Hutagaol, S.Pd']
];

const TZ = 'Asia/Jakarta';
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const SESI_DETIK = 6 * 60 * 60; // 6 jam
const MAKS_FOTO = 3;
const MAKS_GAGAL_LOGIN = 5;

const SKEMA = {
  Users: ['id', 'username', 'passwordHash', 'nama', 'nip', 'peran', 'aktif'],
  Ekskul: ['id', 'nama', 'pembina', 'hari', 'jam', 'tempat', 'aktif'],
  Siswa: ['id', 'nama', 'kelas', 'ekskul', 'aktif'],
  Laporan: ['id', 'tanggal', 'ekskulId', 'guru', 'materi', 'hadir', 'tidakHadir',
    'jumlahHadir', 'jumlahSiswa', 'foto', 'catatan', 'dibuat', 'diubah'],
  IzinKhusus: ['id', 'ekskulId', 'mulai', 'selesai', 'batasIsi', 'keterangan', 'dibuatOleh', 'dibuat'],
  Pengaturan: ['kunci', 'nilai']
};

/** Daftar ekskul yang otomatis dibuat saat setup() (jadwal diatur admin kemudian). */
const EKSKUL_AWAL = ['Basket', 'Futsal', 'Tari Tradisional', 'Modern Dance', 'Lukis', 'Ansambel Musik', 'Koding', 'Gitar'];

const PENGATURAN_AWAL = {
  namaSekolah: 'SMP Kristen Pancaran Berkat',
  alamat: '',
  kota: '',
  tahunAjaran: '2026/2027',
  namaKepsek: '',
  nipKepsek: '',
  logoUrl: '',
  folderFotoId: ''
};

/* =====================================================================
 *  SETUP — jalankan sekali dari editor Apps Script
 * ===================================================================== */
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SKEMA).forEach(function (nama) {
    let s = book.getSheetByName(nama);
    if (!s) s = book.insertSheet(nama);
    const kolom = SKEMA[nama];
    if (s.getLastRow() === 0) {
      s.getRange(1, 1, 1, kolom.length).setValues([kolom]).setFontWeight('bold')
        .setBackground('#0f4c81').setFontColor('#ffffff');
      s.setFrozenRows(1);
    } else {
      // tambahkan kolom yang belum ada (untuk pembaruan versi)
      const head = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(norm);
      kolom.forEach(function (k) {
        if (head.indexOf(k) < 0) {
          const c = s.getLastColumn() + 1;
          s.getRange(1, c).setValue(k).setFontWeight('bold').setBackground('#0f4c81').setFontColor('#ffffff');
        }
      });
    }
    // simpan semua sel sebagai teks agar tanggal/jam tidak berubah format
    s.getRange(1, 1, s.getMaxRows(), Math.max(s.getLastColumn(), kolom.length)).setNumberFormat('@');
  });

  // hapus "Sheet1" bawaan bila kosong
  const s1 = book.getSheetByName('Sheet1') || book.getSheetByName('Lembar1');
  if (s1 && s1.getLastRow() === 0 && book.getSheets().length > 1) book.deleteSheet(s1);

  // pengaturan awal
  const peng = bacaPengaturan();
  Object.keys(PENGATURAN_AWAL).forEach(function (k) {
    if (!(k in peng)) simpanPengaturan_(k, PENGATURAN_AWAL[k]);
  });

  // admin awal
  const users = bacaSemua('Users');
  if (!users.some(function (u) { return u.peran === 'admin'; })) buatAkunAdmin();
  // guru awal (hanya bila belum ada akun guru sama sekali)
  if (!users.some(function (u) { return u.peran === 'guru'; })) buatAkunGuruAwal();

  // daftar ekskul awal
  if (!bacaSemua('Ekskul').length) {
    EKSKUL_AWAL.forEach(function (n) {
      simpanBaris('Ekskul', { id: buatId('Ekskul'), nama: n, pembina: '', hari: '', jam: '', tempat: '', aktif: 'TRUE' });
    });
  }
  folderFoto();
  try {
    const p = infoPenyimpanan();
    Logger.log('Penyimpanan Drive: terpakai ' + p.terpakaiMB + ' MB' + (p.batasMB ? ' dari ' + p.batasMB + ' MB (' + p.persen + '%), sisa ' + p.sisaMB + ' MB.' : ' (tanpa batas).'));
  } catch (e) { }
  Logger.log('Setup selesai. Login admin: ' + ADMIN_AWAL.username + ' / ' + ADMIN_AWAL.password + ' (segera ganti password).');
}

/**
 * Membuat akun admin dari ADMIN_AWAL. Jika username sudah ada, password-nya
 * diatur ulang dan perannya dijadikan admin (berguna saat lupa password).
 */
function buatAkunAdmin() {
  const username = String(ADMIN_AWAL.username || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!username || String(ADMIN_AWAL.password || '').length < 6) {
    throw new Error('Isi ADMIN_AWAL.username dan password (minimal 6 karakter) terlebih dahulu.');
  }
  const ada = bacaSemua('Users').filter(function (u) { return u.username.toLowerCase() === username; })[0];
  const data = ada ? Object.assign({}, ada) : { id: buatId('Users'), nip: '' };
  data.username = username;
  data.nama = ADMIN_AWAL.nama || data.nama || 'Administrator';
  data.passwordHash = hashPw(String(ADMIN_AWAL.password));
  data.peran = 'admin';
  data.aktif = 'TRUE';
  simpanBaris('Users', data);
  Logger.log((ada ? 'Akun admin diperbarui: ' : 'Akun admin dibuat: ') + username);
}

/** Menambahkan akun guru dari GURU_AWAL yang belum ada (berdasarkan username). */
function buatAkunGuruAwal() {
  const ada = {};
  bacaSemua('Users').forEach(function (u) { ada[u.username.toLowerCase()] = true; });
  let n = 0;
  GURU_AWAL.forEach(function (g) {
    const un = String(g[0]).toLowerCase().replace(/\s+/g, '');
    if (!un || ada[un]) return;
    simpanBaris('Users', { id: buatId('Users'), username: un, passwordHash: hashPw(PASSWORD_GURU_AWAL), nama: g[1], nip: '', peran: 'guru', aktif: 'TRUE' });
    ada[un] = true; n++;
  });
  Logger.log(n + ' akun guru dibuat (password awal: ' + PASSWORD_GURU_AWAL + ').');
  return n;
}

/* =====================================================================
 *  ROUTER
 * ===================================================================== */
function doGet() {
  return keluaran({ ok: true, data: { pesan: 'API Laporan Ekskul aktif.' } });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return keluaran({ ok: false, error: 'Format permintaan tidak valid.' });
  }
  try {
    return keluaran({ ok: true, data: jalankan(req) });
  } catch (err) {
    return keluaran({ ok: false, error: err.message || String(err), code: err.code || '' });
  }
}

function keluaran(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function gagal(pesan, kode) {
  const e = new Error(pesan);
  e.code = kode || '';
  throw e;
}

const SEMUA = ['admin', 'guru', 'kepsek'];
const AKSI = {
  info: [null, aksiInfo],
  login: [null, aksiLogin],
  logout: [SEMUA, aksiLogout],
  gantiPassword: [SEMUA, aksiGantiPassword],
  daftarEkskul: [SEMUA, aksiDaftarEkskul],
  formLaporan: [['admin', 'guru'], aksiFormLaporan],
  simpanLaporan: [['admin', 'guru'], aksiSimpanLaporan],
  daftarLaporan: [SEMUA, aksiDaftarLaporan],
  laporanBulanan: [SEMUA, aksiLaporanBulanan],
  rekapBulanan: [SEMUA, aksiRekapBulanan],
  dasbor: [['admin', 'kepsek'], aksiDasbor],
  dataList: [['admin'], aksiDataList],
  dataSimpan: [['admin'], aksiDataSimpan],
  dataHapus: [['admin'], aksiDataHapus],
  hapusGuruTanpaEkskul: [['admin'], aksiHapusGuruTanpaEkskul],
  siswaImpor: [['admin'], aksiSiswaImpor],
  pengaturanSimpan: [['admin'], aksiPengaturanSimpan]
};

function jalankan(req) {
  const def = AKSI[req.action];
  if (!def) gagal('Aksi tidak dikenal: ' + req.action);
  if (!def[0]) return def[1](req);
  const user = sesi(req.token);
  if (def[0].indexOf(user.peran) < 0) gagal('Anda tidak memiliki akses untuk fitur ini.');
  return def[1](req, user);
}

/* =====================================================================
 *  UTILITAS SHEET
 * ===================================================================== */
function sheet(nama) {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nama);
  if (!s) gagal('Sheet "' + nama + '" belum ada. Jalankan fungsi setup() di Apps Script.');
  return s;
}

function norm(v) {
  if (v instanceof Date) {
    return v.getFullYear() < 1900
      ? Utilities.formatDate(v, TZ, 'HH:mm')
      : Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  }
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

function buatId(nama) {
  return nama.charAt(0).toUpperCase() + Utilities.getUuid().replace(/-/g, '').slice(0, 9);
}

/** Membaca semua baris menjadi objek. Baris tanpa id otomatis diberi id. */
function bacaSemua(nama) {
  const s = sheet(nama);
  const vals = s.getDataRange().getValues();
  if (!vals.length) return [];
  const head = vals[0].map(norm);
  const idCol = head.indexOf('id');
  const rows = [];
  const tanpaId = [];
  for (let i = 1; i < vals.length; i++) {
    const r = vals[i];
    if (r.every(function (c) { return norm(c) === ''; })) continue;
    const o = { _row: i + 1 };
    head.forEach(function (h, j) { if (h) o[h] = norm(r[j]); });
    if (idCol >= 0 && !o.id) { o.id = buatId(nama); tanpaId.push(o); }
    rows.push(o);
  }
  tanpaId.forEach(function (o) {
    s.getRange(o._row, idCol + 1).setNumberFormat('@').setValue(o.id);
  });
  return rows;
}

function simpanBaris(nama, obj) {
  const s = sheet(nama);
  const head = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(norm);
  const baris = head.map(function (h) {
    const v = obj[h];
    return v === undefined || v === null ? '' : String(v);
  });
  const r = obj._row || s.getLastRow() + 1;
  s.getRange(r, 1, 1, head.length).setNumberFormat('@').setValues([baris]);
  obj._row = r;
  return obj;
}

function hapusBaris(nama, row) {
  sheet(nama).deleteRow(row);
}

function aktif(v) {
  return ['false', 'tidak', '0', 'no', 'nonaktif', 'n'].indexOf(String(v).toLowerCase()) < 0;
}

function pisah(v) {
  return String(v || '').split(/[,;]+/).map(function (x) { return x.trim(); }).filter(String);
}

function kunci() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  return lock;
}

/* =====================================================================
 *  PENGATURAN
 * ===================================================================== */
function bacaPengaturan() {
  const map = {};
  bacaSemua('Pengaturan').forEach(function (r) { if (r.kunci) map[r.kunci] = r.nilai; });
  return map;
}

function simpanPengaturan_(k, v) {
  const ada = bacaSemua('Pengaturan').filter(function (r) { return r.kunci === k; })[0];
  simpanBaris('Pengaturan', { _row: ada ? ada._row : null, kunci: k, nilai: v });
}

function pengaturanPublik() {
  const p = bacaPengaturan();
  return {
    namaSekolah: p.namaSekolah || PENGATURAN_AWAL.namaSekolah,
    alamat: p.alamat || '', kota: p.kota || '', tahunAjaran: p.tahunAjaran || '',
    namaKepsek: p.namaKepsek || '', nipKepsek: p.nipKepsek || '', logoUrl: p.logoUrl || ''
  };
}

/* =====================================================================
 *  TANGGAL & JADWAL
 * ===================================================================== */
function hariIni() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

function cekFormatTanggal(t) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t || ''))) gagal('Tanggal tidak valid.');
}

function namaHari(tgl) {
  const p = tgl.split('-').map(Number);
  return HARI[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()];
}

function normHari(h) {
  h = String(h).trim().toLowerCase().replace(/['’]/g, '');
  for (let i = 0; i < HARI.length; i++) if (HARI[i].toLowerCase() === h) return HARI[i];
  return '';
}

function pisahHari(teks) {
  return pisah(String(teks || '').replace(/[\/&]/g, ',').replace(/\s+dan\s+/gi, ','));
}

function hariJadwal(eks) {
  return pisahHari(eks.hari).map(normHari).filter(String);
}

function tanggalJadwalBulan(eks, ym) {
  const p = ym.split('-').map(Number);
  const jumlah = new Date(Date.UTC(p[0], p[1], 0)).getUTCDate();
  const hari = hariJadwal(eks);
  const hasil = [];
  for (let d = 1; d <= jumlah; d++) {
    const t = ym + '-' + (d < 10 ? '0' : '') + d;
    if (hari.indexOf(namaHari(t)) >= 0) hasil.push(t);
  }
  return hasil;
}

function cocokEkskul(ref, eks) {
  ref = String(ref || '').trim().toLowerCase();
  return ref === String(eks.id).toLowerCase() || ref === String(eks.nama).toLowerCase();
}

function izinAktif(eks, tanggal, today) {
  return bacaSemua('IzinKhusus').filter(function (z) {
    const target = z.ekskulId === '*' || z.ekskulId === '' || cocokEkskul(z.ekskulId, eks);
    return target && z.mulai <= tanggal && tanggal <= (z.selesai || z.mulai) &&
      (!z.batasIsi || today <= z.batasIsi);
  })[0] || null;
}

/** Aturan inti: bolehkah user mengisi laporan ekskul ini pada tanggal ini? */
function cekBolehLapor(user, eks, tanggal) {
  const today = hariIni();
  const hari = namaHari(tanggal);
  const jadwal = hariJadwal(eks);
  const terjadwal = jadwal.indexOf(hari) >= 0;
  const dasar = { terjadwal: terjadwal, hari: hari, jadwal: jadwal, hariIni: today };

  if (tanggal > today) {
    return Object.assign(dasar, { boleh: false, alasan: 'Laporan tidak bisa diisi untuk tanggal yang belum terjadi.' });
  }
  if (user.peran === 'admin') {
    return Object.assign(dasar, { boleh: true, mode: 'admin', pesan: 'Mode admin: laporan dapat diisi untuk tanggal mana pun.' });
  }
  if (terjadwal && tanggal === today) {
    return Object.assign(dasar, { boleh: true, mode: 'jadwal', pesan: 'Hari ini jadwal ' + eks.nama + ' (' + hari + '). Silakan isi laporan.' });
  }
  const izin = izinAktif(eks, tanggal, today);
  if (izin) {
    return Object.assign(dasar, {
      boleh: true, mode: 'izin',
      pesan: 'Izin khusus dari admin aktif' + (izin.batasIsi ? ' (berlaku s.d. ' + izin.batasIsi + ')' : '') +
        (izin.keterangan ? ' — ' + izin.keterangan : '') + '.'
    });
  }
  const alasan = terjadwal
    ? 'Laporan tanggal ' + tanggal + ' hanya dapat diisi pada hari itu juga. Hubungi admin untuk membuka izin pengisian di luar jadwal.'
    : 'Tanggal ini hari ' + hari + ', bukan jadwal ' + eks.nama + ' (jadwal: ' + (jadwal.join(', ') || 'belum diatur') +
      '). Hubungi admin untuk membuka izin pengisian di luar jadwal.';
  return Object.assign(dasar, { boleh: false, alasan: alasan });
}

/* =====================================================================
 *  AUTENTIKASI
 * ===================================================================== */
function hashPw(pw, salt) {
  salt = salt || Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8);
  return salt + '$' + b.map(function (x) { return ('0' + ((x + 256) % 256).toString(16)).slice(-2); }).join('');
}

function cocokPw(pw, simpanan) {
  if (!simpanan) return false;
  if (simpanan.indexOf('$') < 0) return pw === simpanan; // password polos (diisi manual di sheet)
  return hashPw(pw, simpanan.split('$')[0]) === simpanan;
}

function sesi(token) {
  if (!token) gagal('Silakan login terlebih dahulu.', 'AUTH');
  const cache = CacheService.getScriptCache();
  const raw = cache.get('sesi_' + token);
  if (!raw) gagal('Sesi Anda telah berakhir. Silakan login kembali.', 'AUTH');
  cache.put('sesi_' + token, raw, SESI_DETIK);
  return JSON.parse(raw);
}

function aksiInfo() {
  const eks = bacaSemua('Ekskul').filter(function (e) { return aktif(e.aktif); }).map(function (e) {
    return { nama: e.nama, hari: hariJadwal(e).join(', '), jam: e.jam, tempat: e.tempat };
  });
  return { sekolah: pengaturanPublik(), ekskul: eks, hariIni: hariIni() };
}

function aksiLogin(req) {
  const username = String(req.username || '').trim().toLowerCase();
  const pw = String(req.password || '');
  if (!username || !pw) gagal('Username dan password wajib diisi.');

  const cache = CacheService.getScriptCache();
  const kunciGagal = 'gagal_' + username;
  const jmlGagal = Number(cache.get(kunciGagal) || 0);
  if (jmlGagal >= MAKS_GAGAL_LOGIN) gagal('Terlalu banyak percobaan login. Coba lagi 5 menit lagi.');

  const u = bacaSemua('Users').filter(function (x) { return x.username.toLowerCase() === username; })[0];
  if (!u || !aktif(u.aktif) || !cocokPw(pw, u.passwordHash)) {
    cache.put(kunciGagal, String(jmlGagal + 1), 300);
    gagal('Username atau password salah.');
  }
  cache.remove(kunciGagal);

  // ubah password polos menjadi hash otomatis
  if (u.passwordHash.indexOf('$') < 0) {
    u.passwordHash = hashPw(pw);
    simpanBaris('Users', u);
  }

  const peran = ['admin', 'guru', 'kepsek'].indexOf(u.peran) >= 0 ? u.peran : 'guru';
  const user = { username: u.username.toLowerCase(), nama: u.nama || u.username, peran: peran };
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  cache.put('sesi_' + token, JSON.stringify(user), SESI_DETIK);
  return { token: token, user: user, sekolah: pengaturanPublik() };
}

function aksiLogout(req) {
  CacheService.getScriptCache().remove('sesi_' + req.token);
  return true;
}

function aksiGantiPassword(req, user) {
  const baru = String(req.passwordBaru || '');
  if (baru.length < 6) gagal('Password baru minimal 6 karakter.');
  const u = bacaSemua('Users').filter(function (x) { return x.username.toLowerCase() === user.username; })[0];
  if (!u || !cocokPw(String(req.passwordLama || ''), u.passwordHash)) gagal('Password lama salah.');
  u.passwordHash = hashPw(baru);
  simpanBaris('Users', u);
  return true;
}

/* =====================================================================
 *  EKSKUL, SISWA, AKSES
 * ===================================================================== */
function petaGuru() {
  const map = {};
  bacaSemua('Users').forEach(function (u) { map[u.username.toLowerCase()] = { nama: u.nama || u.username, nip: u.nip || '' }; });
  return map;
}

function ekskulDiakses(user) {
  return bacaSemua('Ekskul').filter(function (e) {
    if (!aktif(e.aktif)) return false;
    if (user.peran === 'guru') {
      return pisah(e.pembina).map(function (x) { return x.toLowerCase(); }).indexOf(user.username) >= 0;
    }
    return true;
  });
}

function ambilEkskul(user, id) {
  const e = ekskulDiakses(user).filter(function (x) { return x.id === id; })[0];
  if (!e) gagal('Ekskul tidak ditemukan atau Anda bukan pembina ekskul ini.');
  return e;
}

function siswaEkskul(eks, semua) {
  return (semua || bacaSemua('Siswa')).filter(function (s) {
    return aktif(s.aktif) && pisah(s.ekskul).some(function (r) { return cocokEkskul(r, eks); });
  }).sort(urutSiswa);
}

function urutSiswa(a, b) {
  return (a.kelas || '').localeCompare(b.kelas || '', 'id', { numeric: true }) ||
    (a.nama || '').localeCompare(b.nama || '', 'id');
}

function namaPembina(eks, guru) {
  return pisah(eks.pembina).map(function (u) { const g = guru[u.toLowerCase()]; return g ? g.nama : u; }).join(', ');
}

function aksiDaftarEkskul(req, user) {
  const guru = petaGuru();
  const today = hariIni();
  return {
    hariIni: today,
    namaHariIni: namaHari(today),
    ekskul: ekskulDiakses(user).map(function (e) {
      const h = hariJadwal(e);
      return {
        id: e.id, nama: e.nama, hari: h, jam: e.jam, tempat: e.tempat,
        pembina: namaPembina(e, guru), jadwalHariIni: h.indexOf(namaHari(today)) >= 0
      };
    }).sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); })
  };
}

/* =====================================================================
 *  LAPORAN HARIAN
 * ===================================================================== */
function aksiFormLaporan(req, user) {
  cekFormatTanggal(req.tanggal);
  const eks = ambilEkskul(user, req.ekskulId);
  const status = cekBolehLapor(user, eks, req.tanggal);
  const siswa = siswaEkskul(eks).map(function (s) { return { id: s.id, nama: s.nama, kelas: s.kelas }; });
  const lap = bacaSemua('Laporan').filter(function (l) {
    return l.ekskulId === eks.id && l.tanggal === req.tanggal;
  })[0];
  return {
    status: status,
    siswa: siswa,
    laporan: lap ? {
      id: lap.id, materi: lap.materi, catatan: lap.catatan, hadir: pisah(lap.hadir),
      foto: pisah(lap.foto), guru: lap.guru, diubah: lap.diubah || lap.dibuat
    } : null
  };
}

function folderFoto() {
  const id = bacaPengaturan().folderFotoId;
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* buat ulang */ }
  }
  const f = DriveApp.createFolder('Foto Laporan Ekskul');
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
  simpanPengaturan_('folderFotoId', f.getId());
  return f;
}

function unggahFoto(foto, nama) {
  const m = String(foto.data || '').match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) gagal('Format foto tidak valid.');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 3 * 1024 * 1024) gagal('Ukuran foto terlalu besar (maks. 3 MB).');
  cekPenyimpanan_(bytes.length);
  const file = folderFoto().createFile(Utilities.newBlob(bytes, m[1], nama));
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
  return file.getId();
}

/** Info penyimpanan Google Drive akun pemilik (dalam MB). limitMB 0 = tidak terbatas. */
function infoPenyimpanan() {
  const pakai = DriveApp.getStorageUsed();
  const batas = DriveApp.getStorageLimit();
  const mb = function (x) { return Math.round(x / 1048576); };
  return { terpakaiMB: mb(pakai), batasMB: batas > 0 ? mb(batas) : 0, sisaMB: batas > 0 ? mb(batas - pakai) : 0,
    persen: batas > 0 ? Math.round(pakai / batas * 100) : 0 };
}

/** Tolak unggahan bila sisa penyimpanan Drive kurang dari 50 MB. */
function cekPenyimpanan_(ukuran) {
  let batas, pakai;
  try { batas = DriveApp.getStorageLimit(); pakai = DriveApp.getStorageUsed(); } catch (e) { return; }
  if (batas > 0 && batas - pakai - ukuran < 50 * 1048576) {
    gagal('Penyimpanan Google Drive sekolah hampir penuh, foto tidak dapat diunggah. Hubungi admin untuk mengosongkan Drive.');
  }
}

function buangFoto(id) {
  try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { }
}

function aksiSimpanLaporan(req, user) {
  cekFormatTanggal(req.tanggal);
  const eks = ambilEkskul(user, req.ekskulId);
  const status = cekBolehLapor(user, eks, req.tanggal);
  if (!status.boleh) gagal(status.alasan);

  const materi = String(req.materi || '').trim();
  if (!materi) gagal('Materi kegiatan wajib diisi.');

  const lock = kunci();
  try {
    const siswa = siswaEkskul(eks);
    if (!siswa.length) gagal('Belum ada data siswa untuk ekskul ini. Hubungi admin.');
    const pilih = (req.hadir || []).map(String);
    const hadir = siswa.filter(function (s) { return pilih.indexOf(s.id) >= 0; }).map(function (s) { return s.id; });
    const tidak = siswa.filter(function (s) { return pilih.indexOf(s.id) < 0; }).map(function (s) { return s.id; });

    const lama = bacaSemua('Laporan').filter(function (l) {
      return l.ekskulId === eks.id && l.tanggal === req.tanggal;
    })[0];
    const fotoLamaAda = lama ? pisah(lama.foto) : [];
    const dipertahankan = (req.fotoLama || []).filter(function (id) { return fotoLamaAda.indexOf(id) >= 0; });
    const baru = req.fotoBaru || [];
    if (dipertahankan.length + baru.length === 0) gagal('Unggah minimal 1 foto bukti kegiatan.');
    if (dipertahankan.length + baru.length > MAKS_FOTO) gagal('Maksimal ' + MAKS_FOTO + ' foto per laporan.');

    const fotoIds = dipertahankan.slice();
    baru.forEach(function (f, i) {
      fotoIds.push(unggahFoto(f, req.tanggal + '_' + eks.nama.replace(/[^\w]+/g, '-') + '_' + (fotoIds.length + 1) + '.jpg'));
    });
    fotoLamaAda.forEach(function (id) { if (fotoIds.indexOf(id) < 0) buangFoto(id); });

    const sekarang = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');
    const data = {
      _row: lama ? lama._row : null,
      id: lama ? lama.id : buatId('Laporan'),
      tanggal: req.tanggal,
      ekskulId: eks.id,
      guru: user.username,
      materi: materi,
      hadir: hadir.join(','),
      tidakHadir: tidak.join(','),
      jumlahHadir: hadir.length,
      jumlahSiswa: siswa.length,
      foto: fotoIds.join(','),
      catatan: String(req.catatan || '').trim(),
      dibuat: lama ? lama.dibuat : sekarang,
      diubah: lama ? sekarang : ''
    };
    simpanBaris('Laporan', data);
    return { id: data.id, diperbarui: !!lama, jumlahHadir: hadir.length, jumlahSiswa: siswa.length };
  } finally {
    lock.releaseLock();
  }
}

function aksiDaftarLaporan(req, user) {
  const bulan = String(req.bulan || hariIni().slice(0, 7));
  const daftar = ekskulDiakses(user);
  const petaEks = {};
  daftar.forEach(function (e) { petaEks[e.id] = e; });
  const guru = petaGuru();
  const namaSiswa = {};
  bacaSemua('Siswa').forEach(function (s) { namaSiswa[s.id] = s.nama + (s.kelas ? ' (' + s.kelas + ')' : ''); });

  return bacaSemua('Laporan').filter(function (l) {
    return petaEks[l.ekskulId] && l.tanggal.slice(0, 7) === bulan && (!req.ekskulId || l.ekskulId === req.ekskulId);
  }).sort(function (a, b) {
    return b.tanggal.localeCompare(a.tanggal) || petaEks[a.ekskulId].nama.localeCompare(petaEks[b.ekskulId].nama);
  }).map(function (l) {
    const g = guru[String(l.guru).toLowerCase()];
    return {
      id: l.id, tanggal: l.tanggal, hari: namaHari(l.tanggal), ekskulId: l.ekskulId,
      ekskul: petaEks[l.ekskulId].nama, guru: g ? g.nama : l.guru, materi: l.materi, catatan: l.catatan,
      jumlahHadir: Number(l.jumlahHadir) || 0, jumlahSiswa: Number(l.jumlahSiswa) || 0,
      hadir: pisah(l.hadir).map(function (id) { return namaSiswa[id] || '(siswa terhapus)'; }),
      tidakHadir: pisah(l.tidakHadir).map(function (id) { return namaSiswa[id] || '(siswa terhapus)'; }),
      foto: pisah(l.foto), dibuat: l.dibuat, diubah: l.diubah
    };
  });
}

/* =====================================================================
 *  LAPORAN BULANAN
 * ===================================================================== */
function cekBulan(b) {
  if (!/^\d{4}-\d{2}$/.test(String(b || ''))) gagal('Bulan tidak valid.');
}

function hitungBulanan(eks, ym, semuaLaporan, semuaSiswa, lengkap) {
  const today = hariIni();
  const jadwal = tanggalJadwalBulan(eks, ym);
  const lap = semuaLaporan.filter(function (l) { return l.ekskulId === eks.id && l.tanggal.slice(0, 7) === ym; })
    .sort(function (a, b) { return a.tanggal.localeCompare(b.tanggal); });
  const petaLap = {};
  lap.forEach(function (l) { petaLap[l.tanggal] = l; });

  const lewat = jadwal.filter(function (t) { return t <= today; });
  const belum = lewat.filter(function (t) { return !petaLap[t]; });
  let totalPersen = 0;
  lap.forEach(function (l) {
    const n = Number(l.jumlahSiswa) || 0;
    totalPersen += n ? (Number(l.jumlahHadir) || 0) * 100 / n : 0;
  });
  const ringkasan = {
    jadwal: jadwal.length,
    jadwalLewat: lewat.length,
    terlaksana: lap.length,
    belumLapor: belum.length,
    rataHadir: lap.length ? Math.round(totalPersen / lap.length) : 0
  };
  if (!lengkap) return { ringkasan: ringkasan, belumLaporTanggal: belum };

  const semuaTgl = jadwal.concat(lap.map(function (l) { return l.tanggal; }))
    .filter(function (t, i, a) { return a.indexOf(t) === i; }).sort();
  const kegiatan = semuaTgl.map(function (t) {
    const l = petaLap[t];
    const terjadwal = jadwal.indexOf(t) >= 0;
    if (l) {
      return {
        tanggal: t, hari: namaHari(t), terjadwal: terjadwal, status: 'Terlaksana', materi: l.materi,
        catatan: l.catatan, jumlahHadir: Number(l.jumlahHadir) || 0, jumlahSiswa: Number(l.jumlahSiswa) || 0,
        foto: pisah(l.foto)
      };
    }
    return {
      tanggal: t, hari: namaHari(t), terjadwal: true,
      status: t > today ? 'Akan datang' : (t === today ? 'Hari ini' : 'Belum lapor')
    };
  });

  const siswa = siswaEkskul(eks, semuaSiswa).map(function (s) {
    const tanda = {};
    let hadir = 0, tercatat = 0;
    lap.forEach(function (l) {
      if (pisah(l.hadir).indexOf(s.id) >= 0) { tanda[l.tanggal] = 'H'; hadir++; tercatat++; }
      else if (pisah(l.tidakHadir).indexOf(s.id) >= 0) { tanda[l.tanggal] = 'T'; tercatat++; }
      else tanda[l.tanggal] = '-';
    });
    return {
      nama: s.nama, kelas: s.kelas, tanda: tanda, hadir: hadir, tercatat: tercatat,
      persen: tercatat ? Math.round(hadir * 100 / tercatat) : 0
    };
  });

  return {
    ringkasan: ringkasan,
    kegiatan: kegiatan,
    tanggalLaporan: lap.map(function (l) { return l.tanggal; }),
    siswa: siswa
  };
}

function aksiLaporanBulanan(req, user) {
  cekBulan(req.bulan);
  const eks = ambilEkskul(user, req.ekskulId);
  const guru = petaGuru();
  const hasil = hitungBulanan(eks, req.bulan, bacaSemua('Laporan'), bacaSemua('Siswa'), true);
  const pembinaUtama = guru[String(pisah(eks.pembina)[0] || '').toLowerCase()];
  return Object.assign(hasil, {
    sekolah: pengaturanPublik(),
    bulan: req.bulan,
    hariIni: hariIni(),
    ekskul: {
      id: eks.id, nama: eks.nama, hari: hariJadwal(eks).join(', '), jam: eks.jam, tempat: eks.tempat,
      pembina: namaPembina(eks, guru), pembinaTtd: pembinaUtama ? pembinaUtama.nama : namaPembina(eks, guru),
      nipPembina: pembinaUtama ? pembinaUtama.nip : ''
    }
  });
}

function aksiRekapBulanan(req, user) {
  cekBulan(req.bulan);
  const guru = petaGuru();
  const lap = bacaSemua('Laporan');
  const siswa = bacaSemua('Siswa');
  const baris = ekskulDiakses(user).map(function (e) {
    const h = hitungBulanan(e, req.bulan, lap, siswa, false);
    return Object.assign({
      id: e.id, nama: e.nama, hari: hariJadwal(e).join(', '), pembina: namaPembina(e, guru),
      jumlahSiswa: siswaEkskul(e, siswa).length, belumLaporTanggal: h.belumLaporTanggal
    }, h.ringkasan);
  }).sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); });
  return { sekolah: pengaturanPublik(), bulan: req.bulan, hariIni: hariIni(), ekskul: baris };
}

function aksiDasbor(req, user) {
  const today = hariIni();
  const hari = namaHari(today);
  const lap = bacaSemua('Laporan');
  const guru = petaGuru();
  const hariIniList = ekskulDiakses(user).filter(function (e) { return hariJadwal(e).indexOf(hari) >= 0; })
    .map(function (e) {
      const l = lap.filter(function (x) { return x.ekskulId === e.id && x.tanggal === today; })[0];
      return {
        nama: e.nama, jam: e.jam, tempat: e.tempat, pembina: namaPembina(e, guru), sudahLapor: !!l,
        jumlahHadir: l ? Number(l.jumlahHadir) : 0, jumlahSiswa: l ? Number(l.jumlahSiswa) : 0
      };
    });
  return {
    hariIni: today, namaHari: hari, jadwalHariIni: hariIniList,
    rekap: aksiRekapBulanan({ bulan: today.slice(0, 7) }, user),
    penyimpanan: user.peran === 'admin' ? (function () { try { return infoPenyimpanan(); } catch (e) { return null; } })() : null
  };
}

/* =====================================================================
 *  KELOLA DATA (ADMIN)
 * ===================================================================== */
const SHEET_KELOLA = ['Users', 'Ekskul', 'Siswa', 'IzinKhusus', 'Laporan'];

function aksiDataList(req) {
  if (req.sheet === 'Pengaturan') return bacaPengaturan();
  if (SHEET_KELOLA.indexOf(req.sheet) < 0) gagal('Data tidak dikenal.');
  return bacaSemua(req.sheet).map(function (r) {
    const o = Object.assign({}, r);
    delete o._row;
    if (req.sheet === 'Users') { o.punyaPassword = !!o.passwordHash; delete o.passwordHash; }
    return o;
  });
}

function aksiDataSimpan(req, user) {
  const nama = req.sheet;
  if (['Users', 'Ekskul', 'Siswa', 'IzinKhusus'].indexOf(nama) < 0) gagal('Data tidak dapat diubah.');
  const d = req.data || {};
  const lock = kunci();
  try {
    const semua = bacaSemua(nama);
    const lama = d.id ? semua.filter(function (r) { return r.id === d.id; })[0] : null;
    if (d.id && !lama) gagal('Data tidak ditemukan.');
    const obj = lama ? Object.assign({}, lama) : { id: buatId(nama) };
    SKEMA[nama].forEach(function (k) {
      if (k === 'id' || k === 'passwordHash') return;
      if (k in d) obj[k] = String(d[k] === null || d[k] === undefined ? '' : d[k]).trim();
    });

    if (nama === 'Users') {
      obj.username = String(obj.username || '').toLowerCase().replace(/\s+/g, '');
      if (!obj.username) gagal('Username wajib diisi.');
      if (semua.some(function (r) { return r.id !== obj.id && r.username.toLowerCase() === obj.username; })) {
        gagal('Username "' + obj.username + '" sudah dipakai.');
      }
      if (['admin', 'guru', 'kepsek'].indexOf(obj.peran) < 0) gagal('Peran harus admin, guru, atau kepsek.');
      if (d.password) {
        if (String(d.password).length < 6) gagal('Password minimal 6 karakter.');
        obj.passwordHash = hashPw(String(d.password));
      } else if (!lama) gagal('Password wajib diisi untuk pengguna baru.');
      if (lama && lama.username.toLowerCase() === user.username && (obj.peran !== 'admin' || !aktif(obj.aktif))) {
        gagal('Anda tidak bisa menurunkan peran atau menonaktifkan akun Anda sendiri.');
      }
    }
    if (nama === 'Ekskul') {
      if (!obj.nama) gagal('Nama ekskul wajib diisi.');
      const salah = pisahHari(obj.hari).filter(function (h) { return !normHari(h); });
      if (salah.length) gagal('Nama hari tidak dikenal: ' + salah.join(', ') + '. Gunakan Senin–Minggu.');
      if (!pisahHari(obj.hari).length) gagal('Hari jadwal wajib diisi.');
      obj.hari = pisahHari(obj.hari).map(normHari).join(', ');
    }
    if (nama === 'Siswa') {
      if (!obj.nama) gagal('Nama siswa wajib diisi.');
      if (!obj.ekskul) gagal('Ekskul siswa wajib dipilih.');
    }
    if (nama === 'IzinKhusus') {
      if (!obj.ekskulId) gagal('Pilih ekskul (atau semua ekskul).');
      cekFormatTanggal(obj.mulai);
      if (!obj.selesai) obj.selesai = obj.mulai;
      cekFormatTanggal(obj.selesai);
      if (obj.selesai < obj.mulai) gagal('Tanggal selesai tidak boleh sebelum tanggal mulai.');
      if (obj.batasIsi) cekFormatTanggal(obj.batasIsi);
      if (!lama) {
        obj.dibuatOleh = user.username;
        obj.dibuat = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
      }
    }
    if ('aktif' in obj && obj.aktif === '') obj.aktif = 'TRUE';
    simpanBaris(nama, obj);
    if (nama === 'Users' && ('ekskulDiampu' in d || (lama && lama.username.toLowerCase() !== obj.username))) {
      aturEkskulDiampu_(obj, lama, d);
    }
    return { id: obj.id };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Menyinkronkan kolom "pembina" di sheet Ekskul dengan pilihan
 * "Ekskul yang diampu" pada form pengguna. Ekskul baru (ekskulBaru) dibuat
 * otomatis (jadwal diatur admin kemudian). Kepala sekolah tidak mengampu ekskul.
 */
function aturEkskulDiampu_(obj, lama, d) {
  const un = obj.username;
  const unLama = lama ? lama.username.toLowerCase() : un;
  const daftar = bacaSemua('Ekskul');
  const kenal = 'ekskulDiampu' in d;
  const pilih = {};
  (Array.isArray(d.ekskulDiampu) ? d.ekskulDiampu : pisah(d.ekskulDiampu)).forEach(function (id) { pilih[String(id)] = true; });

  if (kenal && obj.peran !== 'kepsek') {
    (Array.isArray(d.ekskulBaru) ? d.ekskulBaru : pisah(d.ekskulBaru)).forEach(function (n) {
      n = String(n || '').trim().replace(/\s+/g, ' ');
      if (!n) return;
      const ada = daftar.filter(function (e) { return e.nama.toLowerCase() === n.toLowerCase(); })[0];
      if (ada) { pilih[ada.id] = true; return; }
      const baru = simpanBaris('Ekskul', { id: buatId('Ekskul'), nama: n, pembina: '', hari: '', jam: '', tempat: '', aktif: 'TRUE' });
      daftar.push(baru);
      pilih[baru.id] = true;
    });
  }

  daftar.forEach(function (e) {
    const lamaList = pisah(e.pembina);
    const ada = lamaList.some(function (p) { const x = p.toLowerCase(); return x === unLama || x === un; });
    let mau;
    if (!kenal) mau = ada;                         // hanya ganti username
    else mau = obj.peran !== 'kepsek' && !!pilih[e.id];
    const sisa = lamaList.filter(function (p) { const x = p.toLowerCase(); return x !== unLama && x !== un; });
    if (mau) sisa.push(un);
    const hasil = sisa.join(', ');
    if (hasil !== lamaList.join(', ')) {
      e.pembina = hasil;
      simpanBaris('Ekskul', e);
    }
  });
}

function aksiDataHapus(req, user) {
  const nama = req.sheet;
  if (SHEET_KELOLA.indexOf(nama) < 0) gagal('Data tidak dapat dihapus.');
  const lock = kunci();
  try {
    const r = bacaSemua(nama).filter(function (x) { return x.id === req.id; })[0];
    if (!r) gagal('Data tidak ditemukan.');
    if (nama === 'Users' && r.username.toLowerCase() === user.username) gagal('Anda tidak bisa menghapus akun Anda sendiri.');
    if (nama === 'Laporan') pisah(r.foto).forEach(buangFoto);
    hapusBaris(nama, r._row);
    if (nama === 'Users') lepasDariEkskul_(r.username);
    return true;
  } finally {
    lock.releaseLock();
  }
}

/** Menghapus nama pengguna dari kolom pembina semua ekskul. */
function lepasDariEkskul_(username) {
  const un = String(username || '').toLowerCase();
  bacaSemua('Ekskul').forEach(function (e) {
    const l = pisah(e.pembina);
    const sisa = l.filter(function (p) { return p.toLowerCase() !== un; });
    if (sisa.length !== l.length) { e.pembina = sisa.join(', '); simpanBaris('Ekskul', e); }
  });
}

/** Menghapus semua akun ber-peran guru yang tidak tercatat sebagai pembina ekskul mana pun. */
function aksiHapusGuruTanpaEkskul(req, user) {
  const lock = kunci();
  try {
    const pembina = {};
    bacaSemua('Ekskul').forEach(function (e) { pisah(e.pembina).forEach(function (p) { pembina[p.toLowerCase()] = true; }); });
    const target = bacaSemua('Users').filter(function (u) {
      return u.peran === 'guru' && !pembina[u.username.toLowerCase()] && u.username.toLowerCase() !== user.username;
    });
    target.sort(function (a, b) { return b._row - a._row; }).forEach(function (u) { hapusBaris('Users', u._row); });
    return { jumlah: target.length, nama: target.map(function (u) { return u.nama; }) };
  } finally {
    lock.releaseLock();
  }
}

function aksiSiswaImpor(req) {
  const eksRef = String(req.ekskul || '').trim();
  if (!eksRef) gagal('Pilih ekskul tujuan.');
  const baris = (req.baris || []).filter(function (b) { return String(b.nama || '').trim(); });
  if (!baris.length) gagal('Tidak ada nama siswa yang diimpor.');
  if (baris.length > 300) gagal('Maksimal 300 siswa per impor.');
  const lock = kunci();
  try {
    const s = sheet('Siswa');
    const head = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(norm);
    const data = baris.map(function (b) {
      const o = { id: buatId('Siswa'), nama: String(b.nama).trim(), kelas: String(b.kelas || '').trim(), ekskul: eksRef, aktif: 'TRUE' };
      return head.map(function (h) { return o[h] === undefined ? '' : o[h]; });
    });
    s.getRange(s.getLastRow() + 1, 1, data.length, head.length).setNumberFormat('@').setValues(data);
    return { jumlah: data.length };
  } finally {
    lock.releaseLock();
  }
}

function aksiPengaturanSimpan(req) {
  const d = req.data || {};
  const lock = kunci();
  try {
    ['namaSekolah', 'alamat', 'kota', 'tahunAjaran', 'namaKepsek', 'nipKepsek', 'logoUrl'].forEach(function (k) {
      if (k in d) simpanPengaturan_(k, String(d[k] || '').trim());
    });
    return pengaturanPublik();
  } finally {
    lock.releaseLock();
  }
}
