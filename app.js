// Import Firebase SDK
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBHil1eojq2DndJXboCG0kNkSZ1Mf6WO4E",
  authDomain: "idw-expenditure.firebaseapp.com",
  databaseURL:
    "https://idw-expenditure-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "idw-expenditure",
  storageBucket: "idw-expenditure.firebasestorage.app",
  messagingSenderId: "775289726265",
  appId: "1:775289726265:web:dfbeb0ba962819371c34e8",
};

const app = initializeApp(firebaseConfig);

// Cache offline: data tetap tampil & bisa dicatat tanpa sinyal, lalu tersinkron otomatis saat online.
let db;
try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
} catch (err) {
  console.warn("Cache offline tidak tersedia, memakai mode biasa:", err);
  db = getFirestore(app);
}

// Data Hardcode Barang & Kategori
const masterBarang = {
  "Peralatan mandi": [
    "sabun mandi",
    "sikat gigi",
    "shampo",
    "odol",
    "detergen"
  ],
  "Bahan dapur": [
    "bawang merah",
    "bawang putih",
    "cabe",
    "ladaku",
    "sajiku",
    "tepung bakwan",
    "tepung panir",
    "tepung terigu",
    "keju Spready",
    "keju Mozarella",
    "maizena",
    "mentega",
    "blue band",
    "coklat blok", "vanili",
    "tempe",
    "ayam",
    "tahu",
    "telur",
    "kentang",
    "wortel",
    "kubis",
    "udang",
    "saori",
    "daun bawang",
    "kacang panjang",
    "bayam",
    "sunlight",
    "bumbu opor"
  ],
  "Kebutuhan pokok": ["beras", "minyak goreng", "gula", "garam", "lam-lam", "galon", "token listrik", "kuota", "elpiji", "paket internet"],
  "Keluarga": ["sangu Aris"],
  "Transportasi": ["bensin", "ojek", "servis motor", "parkir"],
  "Perawatan badan": ["nivea man", "nivea woman", "rexona", "natasha", "remover Maybelline", "potongan"],
  "Laundry": ["laundry pakaian"],
  "Kebutuhan Alwi": ["S26", "telon", "bedak Cussons", "bedak wajah", "sabun bayi", "odol bayi"],
  "Makanan": ["bakso", "ayam klepek", "angsle", "ayam Kaf", "rocket Chicken", "mie instan", "mie sedaap","indomie", "pop mie", "gado-gado",
            "nasi bungkus", "ayam bawang putih"],
  "Minuman": ["coklat", "butterscotch", "cheesepresso", "vanilla latte", "susu ultra", "beng-beng", "chocolatos",
            "creamy latte", "white coffee", "silverqueen", "golda", "teh pucuk", "teh botol", "teh naga", "kopiko 78"],
  "Jajan": ["yupi", "pejoy", "walens", "es krim", "nyam-nyam", "salome", "cha-cha",
         "kinder Joy", "kinder Bueno", "tahu bakso", "cuanki", "batagor", "gorengan",
         "bakso ikan", "dimsum", "burger", "french fries", "Bronchips", "Wafer selamat"],
  "Alat rumah tangga": ["so klin lantai", "super pel"],
  "Hiburan": ["crunchyroll", "playground", "mainan Alwi"],
  "Lainnya": [],
};

// ==========================================
// STATE FILTER KATEGORI & BARANG (bisa memilih lebih dari satu)
// ==========================================
const selKat = new Set();
const selBarang = new Set();
const selLok = new Set(); // disimpan dalam huruf kecil
const filterLokTrigger = document.getElementById("filterLokTrigger");
const filterLokPanel = document.getElementById("filterLokPanel");
const filterLokChevron = document.getElementById("filterLokChevron");
const filterLokListContainer = document.getElementById("filterLokListContainer");
const searchFilterLok = document.getElementById("searchFilterLok");
const selectedLokText = document.getElementById("selectedLokText");
const kunciLokasi = (t) => String(t.lokasi || "").trim().toLowerCase();
const lolosLokasi = (t) => selLok.size === 0 || selLok.has(kunciLokasi(t));
let filterBerubah = false; // true bila pilihan filter berubah sejak panel dibuka

// Gulir ke puncak halaman agar kartu total terlihat setelah filter selesai dipilih
function scrollKeAtas() {
  const kurangiGerak = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: kurangiGerak ? "auto" : "smooth" });
}

// ==========================================
// HELPER UMUM (tanggal lokal, escape HTML, format uang)
// ==========================================
function pad2(n) {
  return String(n).padStart(2, "0");
}

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// "2026-12-18" dibaca sebagai tanggal LOKAL (bukan UTC) agar tidak mundur sehari
function parseLocalDate(str) {
  return new Date(`${str}T00:00:00`);
}

function toYMD(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// Bulan berjalan menurut jam perangkat (bukan UTC)
function getBulanIni() {
  const n = new Date();
  return `${n.getFullYear()}-${pad2(n.getMonth() + 1)}`;
}

function geserBulan(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

function jumlahHari(ym) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

// Rentang tanggal yang boleh dipilih di filter hari (dibatasi sampai hari ini)
function getRentangBulan(ym) {
  const today = toYMD(new Date());
  const last = `${ym}-${pad2(jumlahHari(ym))}`;
  return { min: `${ym}-01`, max: last > today ? today : last };
}

// Nama hari: "Minggu" ditulis "Ahad"
function namaHariID(teks) {
  return String(teks).replace(/^Minggu\b/, "Ahad");
}

function formatRp(n) {
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}

// Format ringkas: 1.800.000 -> "Rp 1,8jt", 45.000 -> "Rp 45k"
// Catatan transaksi: data lama (tanpa kolom catatan) atau yang kosong ditampilkan sebagai "-"
function getCatatan(t) {
  const c = t && t.catatan ? String(t.catatan).trim() : "";
  return c || "-";
}

// Format badge tanpa "Rp": 25000 -> "25k", 5100 -> "5,1k", 1200000 -> "1,2jt"
function formatBadge(n) {
  n = Math.round(n);
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(".", ",").replace(/,0$/, "")}jt`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(".", ",").replace(/,0$/, "")}k`;
  return String(n);
}

function formatRingkas(n) {
  n = Math.round(n);
  if (n >= 1000000) {
    return `Rp ${(n / 1000000).toFixed(1).replace(".", ",").replace(/,0$/, "")}jt`;
  }
  if (n >= 1000) return `Rp ${Math.round(n / 1000)}k`;
  return `Rp ${n}`;
}

// Snackbar ringan (menggantikan alert & mendukung tombol "Urungkan")
let snackbarTimer = null;
function showSnackbar(msg, { label = "", onClick = null, type = "info", duration = 4500 } = {}) {
  const el = document.getElementById("snackbar");
  const txt = document.getElementById("snackbarText");
  const btn = document.getElementById("snackbarAction");
  if (!el) return;
  txt.textContent = msg;
  el.dataset.type = type;
  if (label && onClick) {
    btn.textContent = label;
    btn.classList.remove("hidden");
    btn.onclick = () => {
      clearTimeout(snackbarTimer);
      el.classList.remove("show");
      onClick();
    };
  } else {
    btn.classList.add("hidden");
    btn.onclick = null;
  }
  el.classList.add("show");
  clearTimeout(snackbarTimer);
  snackbarTimer = setTimeout(() => el.classList.remove("show"), duration);
}
function toast(msg, type = "info") {
  showSnackbar(msg, { type });
}

// State Aplikasi
let activeMonth = getBulanIni(); // bulan yang sedang ditampilkan (YYYY-MM)
let searchQuery = ""; // kata kunci pencarian riwayat
let dataSiap = false; // true setelah data pertama dari Firestore diterima
let jumlahTambahSesi = 0; // jumlah barang yang sudah ditambahkan selama form terbuka
let hargaOtomatis = 0; // harga yang terakhir diisi otomatis (agar harga yang sudah diubah manual tidak ditimpa)
let catatanOtomatis = ""; // catatan yang terakhir diisi otomatis (alasannya sama)
let unsubscribeTransaksi = null;
let listTransaksi = [];
let daftarKategori = Object.keys(masterBarang);

// DOM Elements (Hanya yang ID-nya satu kata)
const tanggalInput = document.getElementById("tanggal");
const kategoriSelect = document.getElementById("kategori");
const hargaInput = document.getElementById("harga");
const catatanInput = document.getElementById("catatan");
const katSaran = document.getElementById("katSaran");
const katSaranTeks = document.getElementById("katSaranTeks");
const hargaInfo = document.getElementById("hargaInfo");
const hargaInfoTeks = document.getElementById("hargaInfoTeks");

// Elemen tambahan (navigasi bulan, pencarian, ringkasan, form sheet)
const searchTx = document.getElementById("searchTx");
const monthLabel = document.getElementById("monthLabel");
const btnPrevMonth = document.getElementById("btnPrevMonth");
const btnNextMonth = document.getElementById("btnNextMonth");
const formSection = document.getElementById("formSection");
const formBackdrop = document.getElementById("formBackdrop");
const fabAdd = document.getElementById("fabAdd");
const btnCloseForm = document.getElementById("btnCloseForm");
const favWrap = document.getElementById("favWrap");
const favContainer = document.getElementById("favContainer");
const budgetBar = document.getElementById("budgetBar");
const budgetText = document.getElementById("budgetText");
const btnSetBudget = document.getElementById("btnSetBudget");
const statAvg = document.getElementById("statAvg");
const statTopKat = document.getElementById("statTopKat");
const statDelta = document.getElementById("statDelta");
const statDeltaLabel = document.getElementById("statDeltaLabel");
const netBadge = document.getElementById("netBadge");

// Inisialisasi awal
document.addEventListener("DOMContentLoaded", () => {
  setupTheme();
  setupCustomDropdown();
  setupCustomKatDropdown();
  setDefaultDate();
  setupCustomFilterDropdowns();
  setupAppExtras();
  setupStickyTotal();
  loadDataFromFirestore();
});

// Dark/Light Mode Handler
// Warna bilah status peramban mengikuti tema (peach saat terang, biru saat gelap)
function aturWarnaStatusBar() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", document.documentElement.classList.contains("dark") ? "#2563eb" : "#ffeadc");
}

function setupTheme() {
  const html = document.documentElement;
  themeToggleBtn.addEventListener("click", () => {
    if (html.classList.contains("dark")) {
      html.classList.remove("dark");
      localStorage.setItem("theme", "light");
    } else {
      html.classList.add("dark");
      localStorage.setItem("theme", "dark");
    }
    aturWarnaStatusBar();
    // ulangi animasi tombol pada setiap ketukan
    themeToggleBtn.classList.remove("beranimasi");
    void themeToggleBtn.offsetWidth;
    themeToggleBtn.classList.add("beranimasi");
  });
  if (localStorage.getItem("theme") === "light") {
    html.classList.remove("dark");
  }
  aturWarnaStatusBar();
}

// Set Default Date & Max Date hari ini
function setDefaultDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const todayLocal = `${year}-${month}-${day}`;
  tanggalInput.value = todayLocal;
  tanggalInput.max = todayLocal;
  updateDateDisplay(todayLocal);
}

tanggalInput.addEventListener("change", (e) => {
  updateDateDisplay(e.target.value);
});

function updateDateDisplay(dateStr) {
  if (!dateStr) return;
  const options = {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  };
  const dateObj = parseLocalDate(dateStr);
  dateDisplay.textContent = namaHariID(dateObj.toLocaleDateString("id-ID", options));
}

// Helper Format Harga ke "k"
function formatHargaK(num) {
  if (num >= 1000 && num % 1000 === 0) {
    return `Rp ${num / 1000}k`;
  } else if (num >= 1000) {
    return `Rp ${(num / 1000).toFixed(1).replace(".", ",")}k`;
  }
  return `Rp ${num}`;
}

// ==========================================
// 1. CUSTOM DROPDOWN NAMA BARANG (INPUT FORM)
// ==========================================
function setupCustomDropdown() {
  renderDropdownItems("");

  dropdownTrigger.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !dropdownPanel.classList.contains("hidden");
    closeAllDropdowns();
    if (!isOpen) {
      dropdownPanel.classList.remove("hidden");
      dropdownChevron.classList.add("rotate-180");
      searchBarang.focus();
    }
  });

  dropdownPanel.addEventListener("click", (e) => e.stopPropagation());

  searchBarang.addEventListener("input", (e) => {
    renderDropdownItems(e.target.value.trim());
  });
}

function renderDropdownItems(rawFilter = "") {
  const filterLower = rawFilter.toLowerCase();
  dropdownListContainer.innerHTML = "";
  let hasResult = false;

  // Kumpulkan semua barang unik dari masterBarang + listTransaksi (hindari duplikat)
  const seenBarang = new Set();

  for (const [kategori, barangs] of Object.entries(masterBarang)) {
    barangs.forEach((item) => {
      const key = `${item.toLowerCase()}__${kategori.toLowerCase()}`;
      if (!seenBarang.has(key) && item.toLowerCase().includes(filterLower)) {
        seenBarang.add(key);
        hasResult = true;
        const div = document.createElement("div");
        div.className =
          "px-3 py-2 text-xs rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex justify-between items-center transition";
        div.innerHTML = `
          <span class="font-medium capitalize text-slate-700 dark:text-slate-200">${esc(item)}</span>
          <span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400">${esc(kategori)}</span>
        `;
        div.addEventListener("click", () => {
          selectBarang(item, kategori);
          isiHargaTerakhir(item);
          fokusSetelahPilihBarang();
        });
        dropdownListContainer.appendChild(div);
      }
    });
  }

  // Cek juga barang yang ada di listTransaksi (database) jika belum tercakup
  listTransaksi.forEach((t) => {
    if (!t.namaBarang) return;
    const kat = t.kategori || "Lainnya";
    const key = `${t.namaBarang.toLowerCase()}__${kat.toLowerCase()}`;
    if (!seenBarang.has(key) && t.namaBarang.toLowerCase().includes(filterLower)) {
      seenBarang.add(key);
      hasResult = true;
      const div = document.createElement("div");
      div.className =
        "px-3 py-2 text-xs rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex justify-between items-center transition";
      div.innerHTML = `
        <span class="font-medium capitalize text-slate-700 dark:text-slate-200">${esc(t.namaBarang)}</span>
        <span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400">${esc(kat)}</span>
      `;
      div.addEventListener("click", () => {
        selectBarang(t.namaBarang, kat);
        isiHargaTerakhir(t.namaBarang);
        fokusSetelahPilihBarang();
      });
      dropdownListContainer.appendChild(div);
    }
  });

  // Hanya munculkan opsi tambah barang baru jika pattern TIDAK match sama sekali (!hasResult)
  if (rawFilter !== "" && !hasResult) {
    const manualDiv = document.createElement("div");
    manualDiv.className =
      "px-3 py-2.5 text-xs rounded-xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 cursor-pointer flex items-center justify-between font-medium border border-brand-200 dark:border-brand-900 transition";
    manualDiv.innerHTML = `
      <span>Tambah "${esc(rawFilter)}" sebagai barang baru</span>
      <i class="fa-solid fa-plus"></i>
    `;
    manualDiv.addEventListener("click", () => {
      // 1) Kategori yang sudah dipilih manual selalu dihormati
      if (kategoriSelect.value) {
        selectBarang(rawFilter, kategoriSelect.value);
        isiHargaTerakhir(rawFilter);
        fokusSetelahPilihBarang();
        return;
      }
      // 2) Tebak dari riwayat sendiri; 3) kalau tidak yakin, minta pilih (bukan diam-diam "Lainnya")
      const saran = sarankanKategori(rawFilter);
      if (saran) {
        selectBarang(rawFilter, saran.kategori);
        selectKategori(saran.kategori, saran.alasan);
        isiHargaTerakhir(rawFilter);
        fokusSetelahPilihBarang();
      } else {
        selectBarang(rawFilter, "");
        isiHargaTerakhir(rawFilter);
        bukaDaftarKategori();
      }
    });
    dropdownListContainer.appendChild(manualDiv);
  }

  if (!hasResult && rawFilter === "") {
    dropdownListContainer.innerHTML = `<div class="p-3 text-center text-xs text-slate-400">Belum ada barang di daftar</div>`;
  }
}

function selectBarang(item, kategori) {
  namaBarangInput.value = item;
  selectedBarangText.textContent = item;
  selectedBarangText.classList.remove("text-slate-400");
  selectedBarangText.classList.add("text-slate-800", "dark:text-slate-100");

  // Sinkronkan pilihan ke custom dropdown kategori (dilewati jika belum ada kategori)
  if (kategori) selectKategori(kategori);

  closeAllDropdowns();
}

// ==========================================
// 2. CUSTOM DROPDOWN KATEGORI (INPUT FORM)
// ==========================================
function setupCustomKatDropdown() {
  renderKatDropdownItems("");

  katTrigger.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !katPanel.classList.contains("hidden");
    closeAllDropdowns();
    if (!isOpen) {
      katPanel.classList.remove("hidden");
      katChevron.classList.add("rotate-180");
      searchKat.focus();
    }
  });

  katPanel.addEventListener("click", (e) => e.stopPropagation());

  searchKat.addEventListener("input", (e) => {
    renderKatDropdownItems(e.target.value.trim());
  });
}

function renderKatDropdownItems(rawFilter = "") {
  const filterLower = rawFilter.toLowerCase();
  katListContainer.innerHTML = "";
  let hasResult = false;

  daftarKategori.forEach((kat) => {
    if (kat.toLowerCase().includes(filterLower)) {
      hasResult = true;
      const div = document.createElement("div");
      div.className =
        "px-3 py-2 text-xs rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex justify-between items-center transition";
      div.innerHTML = `<span class="font-medium text-slate-700 dark:text-slate-200">${esc(kat)}</span>`;
      div.addEventListener("click", () => {
        selectKategori(kat);
        closeAllDropdowns();
      });
      katListContainer.appendChild(div);
    }
  });

  // Opsi tambah kategori baru tanpa mengubah kapitalisasi yang diketik user
  if (rawFilter !== "") {
    const isExactMatch = daftarKategori.some(
      (k) => k.toLowerCase() === filterLower,
    );

    if (!isExactMatch) {
      const manualDiv = document.createElement("div");
      manualDiv.className =
        "px-3 py-2.5 text-xs rounded-xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 cursor-pointer flex items-center justify-between font-medium border border-brand-200 dark:border-brand-900 transition";
      manualDiv.innerHTML = `
        <span>Tambah "${esc(rawFilter)}" sebagai kategori baru</span>
        <i class="fa-solid fa-plus"></i>
      `;
      manualDiv.addEventListener("click", () => {
        if (!daftarKategori.includes(rawFilter)) {
          daftarKategori.push(rawFilter);
        }
        if (!masterBarang[rawFilter]) {
          masterBarang[rawFilter] = [];
        }
        selectKategori(rawFilter);
        closeAllDropdowns();
      });
      katListContainer.prepend(manualDiv);
    }
  }

  if (!hasResult && rawFilter === "") {
    katListContainer.innerHTML = `<div class="p-3 text-center text-xs text-slate-400">Belum ada kategori</div>`;
  }
}

function selectKategori(kat, alasanSaran = "") {
  kategoriSelect.value = kat;
  selectedKatInputText.textContent = kat;
  selectedKatInputText.classList.remove("text-slate-400");
  selectedKatInputText.classList.add("text-slate-800", "dark:text-slate-100");

  // Label "Disarankan" hanya muncul untuk kategori hasil tebakan; pilihan manual menghapusnya
  if (alasanSaran) {
    katSaranTeks.textContent = `Disarankan: ${alasanSaran}. Ketuk kategori untuk mengganti.`;
    katSaran.hidden = false;
  } else {
    katSaran.hidden = true;
  }
}

// Buka daftar kategori (tanpa memunculkan keyboard) agar pengguna tinggal memilih
function bukaDaftarKategori() {
  closeAllDropdowns();
  renderKatDropdownItems("");
  katPanel.classList.remove("hidden");
  katChevron.classList.add("rotate-180");
}

// Harga: tampil dengan pemisah ribuan ("15.000"), nilai angka diambil lewat getHargaValue()
function getHargaValue() {
  return Number(String(hargaInput.value).replace(/\D/g, "")) || 0;
}

function setHargaValue(n) {
  hargaInput.value = n > 0 ? n.toLocaleString("id-ID") : "";
}

// Harga terakhir yang dicatat untuk sebuah barang (dipilih berdasarkan tanggal terbaru,
// lalu waktu input terbaru). Mengembalikan transaksinya, atau null jika belum pernah dicatat.
function hargaTerakhirBarang(nama) {
  const kunci = normalisasiNama(nama);
  if (!kunci) return null;
  let terbaik = null;
  listTransaksi.forEach((t) => {
    if (!t.namaBarang || !(t.harga > 0) || !t.tanggal) return;
    if (normalisasiNama(t.namaBarang) !== kunci) return;
    if (
      !terbaik ||
      t.tanggal > terbaik.tanggal ||
      (t.tanggal === terbaik.tanggal && String(t.createdAt || "") > String(terbaik.createdAt || ""))
    ) {
      terbaik = t;
    }
  });
  return terbaik;
}

document.getElementById("searchTx").placeholder = "Cari barang, catatan, atau lokasi...";

// ---------- Kolom lokasi otomatis (GPS + OpenStreetMap) ----------
// Isi dengan API key Google (Places API New) agar nama tempat diambil dari Google Maps.
// Dibiarkan kosong = memakai OpenStreetMap.
const GOOGLE_PLACES_KEY = "";
let lokasiCache = null; // { lat, lon, nama }
let lokasiUrutan = 0; // untuk mengabaikan hasil yang sudah basi

const lokasiBungkus = document.createElement("div");
lokasiBungkus.innerHTML = `
  <label for="lokasi" class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Lokasi <span class="font-normal text-slate-400">(opsional)</span></label>
  <input type="text" id="lokasi" maxlength="100" autocomplete="off" placeholder="Nama tempat">
  <p class="text-xs text-slate-400 mt-1" hidden></p>`;
catatanInput.parentElement.after(lokasiBungkus);
const lokasiInput = lokasiBungkus.querySelector("input");
const lokasiInfo = lokasiBungkus.querySelector("p");
lokasiInput.className = catatanInput.className;
let lokasiOtomatis = "";
pasangSaranLokasi(lokasiInput, () => {
  lokasiOtomatis = "";
  lokasiInfo.hidden = true;
});
lokasiInput.addEventListener("input", () => {
  lokasiOtomatis = "";
  lokasiInfo.hidden = true;
});

// Nama barang yang sama hanya dihitung sekali (huruf besar/kecil diabaikan)
function jumlahBarangUnik(daftar) {
  return new Set(daftar.map((t) => String(t.namaBarang || "").trim().toLowerCase())).size;
}

let gpsAktif = false; // true hanya setelah posisi berhasil dibaca

function cekGps() {
  gpsAktif = false;
  navigator.geolocation?.getCurrentPosition(
    () => (gpsAktif = true),
    () => (gpsAktif = false),
    { timeout: 5000, maximumAge: 0 },
  );
}

// Dropdown saran dari lokasi yang pernah diisi
function pasangSaranLokasi(input, saatDipilih) {
  const kotak = document.createElement("div");
  kotak.className = "saran-lokasi";
  kotak.hidden = true;
  input.after(kotak);

  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    const unik = new Map();
    if (q && !gpsAktif) {
      listTransaksi.forEach((t) => {
        const nama = String(t.lokasi || "").trim();
        const kunci = nama.toLowerCase();
        if (kunci !== q && kunci.includes(q)) unik.set(kunci, nama);
      });
    }
    kotak.replaceChildren(
      ...[...unik.values()].slice(0, 6).map((nama) => {
        const tombol = document.createElement("button");
        tombol.type = "button";
        tombol.textContent = `📍 ${nama}`;
        tombol.addEventListener("click", () => {
          input.value = nama;
          kotak.hidden = true;
          saatDipilih?.();
        });
        return tombol;
      }),
    );
    kotak.hidden = unik.size === 0;
  });
  // cegah input kehilangan fokus sebelum saran sempat diketuk
  kotak.addEventListener("pointerdown", (e) => e.preventDefault());
  input.addEventListener("blur", () => (kotak.hidden = true));
}

function jarakMeter(lat1, lon1, lat2, lon2) {
  const x = (lon2 - lon1) * Math.cos(((lat1 + lat2) * Math.PI) / 360);
  return Math.hypot(x, lat2 - lat1) * 111320;
}

async function cariNamaTempat(lat, lon) {
  if (lokasiCache && jarakMeter(lat, lon, lokasiCache.lat, lokasiCache.lon) < 25) return lokasiCache.nama;
  const nama = GOOGLE_PLACES_KEY ? await namaDariGoogle(lat, lon) : await namaDariOsm(lat, lon);
  if (nama) lokasiCache = { lat, lon, nama }; // hasil kosong tidak disimpan agar dicoba lagi
  return nama;
}

async function namaDariGoogle(lat, lon) {
  const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": GOOGLE_PLACES_KEY,
      "X-Goog-FieldMask": "places.displayName",
    },
    body: JSON.stringify({
      maxResultCount: 1,
      rankPreference: "DISTANCE",
      languageCode: "id",
      locationRestriction: { circle: { center: { latitude: lat, longitude: lon }, radius: 60 } },
    }),
  });
  if (!res.ok) throw new Error(`Google Places ${res.status}`);
  return (await res.json()).places?.[0]?.displayName?.text || "";
}

async function namaDariOsm(lat, lon) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&layer=poi&lat=${lat}&lon=${lon}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`OpenStreetMap ${res.status}`);
  const data = await res.json();
  // hanya tempat bernama yang benar-benar dekat
  const dekat = data.name && jarakMeter(lat, lon, Number(data.lat), Number(data.lon)) <= 60;
  return dekat ? data.name : "";
}

// Keterangan kecil di bawah kolom catatan, supaya jelas kenapa kosong
function statusLokasi(teks) {
  lokasiInfo.textContent = `\uD83D\uDCCD ${teks}`;
  lokasiInfo.hidden = false;
}

function isiLokasi() {
  gpsAktif = false;
  const urutan = ++lokasiUrutan;
  // buang isian otomatis lama; ketikan manual tetap dipertahankan
  if (lokasiOtomatis && lokasiInput.value === lokasiOtomatis) lokasiInput.value = "";
  lokasiOtomatis = "";
  lokasiInfo.hidden = true;
  if (!navigator.geolocation) return statusLokasi("Browser tidak mendukung lokasi");
  if (!navigator.onLine) return statusLokasi("Offline, lokasi tidak dicari");
  statusLokasi("Mencari lokasi…");

  navigator.geolocation.getCurrentPosition(
    async ({ coords }) => {
      if (urutan !== lokasiUrutan) return;
      gpsAktif = true;
      lokasiInput.parentElement.querySelector(".saran-lokasi").hidden = true;
      const akurasi = Math.round(coords.accuracy);
      if (akurasi > 150) return statusLokasi(`Sinyal GPS lemah (±${akurasi} m)`);
      try {
        const nama = await cariNamaTempat(coords.latitude, coords.longitude);
        if (urutan !== lokasiUrutan) return;
        const sumber = GOOGLE_PLACES_KEY ? "Google Maps" : "OpenStreetMap";
        if (!nama) return statusLokasi(`Tidak ada tempat bernama di ${sumber} (GPS ±${akurasi} m)`);
        if (lokasiInput.value.trim() === "") {
          lokasiInput.value = lokasiOtomatis = nama;
          statusLokasi(`Terisi dari lokasi · ${GOOGLE_PLACES_KEY ? "Google Maps" : "© OpenStreetMap"}`);
        } else {
          lokasiInfo.hidden = true;
        }
      } catch (error) {
        console.warn("Nama lokasi tidak didapat:", error);
        if (urutan === lokasiUrutan) statusLokasi(`Layanan peta gagal: ${error.message}`);
      }
    },
    (error) => {
      if (urutan !== lokasiUrutan) return;
      const sebab = { 1: "Izin lokasi ditolak", 2: "Posisi tidak tersedia, cek GPS", 3: "GPS terlalu lama merespons" };
      statusLokasi(sebab[error.code] || "Lokasi gagal dibaca");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
  );
}

// Isi kolom harga & catatan dari transaksi terakhir barang. Isian yang sudah diketik/diubah
// manual tidak ditimpa. Catatan diambil dari transaksi yang sama dengan harganya (satu paket),
// jadi kalau transaksi terakhir tidak punya catatan, kolom catatan dikosongkan.
function fokusSetelahPilihBarang() {
  const target = getHargaValue() > 0 ? catatanInput : hargaInput;
  requestAnimationFrame(() => target.focus());
}

function isiHargaTerakhir(nama) {
  const t = hargaTerakhirBarang(nama);

  const hargaSekarang = getHargaValue();
  const bolehHarga = hargaSekarang === 0 || hargaSekarang === hargaOtomatis; // kosong / masih isian otomatis
  const catatanSekarang = catatanInput.value.trim();
  const bolehCatatan = catatanSekarang === "" || catatanSekarang === catatanOtomatis;

  if (!t) {
    // Barang belum pernah dicatat: bersihkan isian otomatis barang sebelumnya agar tidak salah terbawa
    if (bolehHarga && hargaOtomatis > 0) setHargaValue(0);
    hargaOtomatis = 0;
    if (bolehCatatan && catatanOtomatis) catatanInput.value = "";
    catatanOtomatis = "";
    hargaInfo.hidden = true;
    return;
  }

  let terisiHarga = false;
  let terisiCatatan = false;
  if (bolehHarga) {
    setHargaValue(t.harga);
    hargaOtomatis = t.harga;
    terisiHarga = true;
  }
  if (bolehCatatan) {
    const c = getCatatan(t) === "-" ? "" : getCatatan(t);
    catatanInput.value = c;
    catatanOtomatis = c;
    terisiCatatan = c !== "";
  }

  if (terisiHarga || terisiCatatan) {
    const apa = terisiHarga && terisiCatatan ? "Harga dan catatan" : terisiCatatan ? "Catatan" : "Harga";
    hargaInfoTeks.textContent = `${apa} terisi dari pembelian terakhir (${formatTanggalShort(t.tanggal)}). Ubah bila berbeda.`;
    hargaInfo.hidden = false;
  } else {
    hargaInfo.hidden = true;
  }
}

// Setiap perubahan manual pada harga melepas isian otomatis
function hargaDiubahManual() {
  hargaOtomatis = 0;
  hargaInfo.hidden = true;
}

// ...demikian juga perubahan manual pada catatan
catatanInput.addEventListener("input", () => {
  catatanOtomatis = "";
  hargaInfo.hidden = true;
});

hargaInput.addEventListener("input", () => {
  setHargaValue(getHargaValue());
  hargaDiubahManual();
});

btnThousand.addEventListener("click", () => {
  const val = getHargaValue();
  setHargaValue(val === 0 ? 1000 : val * 1000);
  hargaDiubahManual();
});

// ==========================================
// 3. CUSTOM DROPDOWN FILTER TABEL
// ==========================================
function setupCustomFilterDropdowns() {
  // Trigger Kategori
  filterKatTrigger.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !filterKatPanel.classList.contains("hidden");
    closeAllDropdowns();
    if (!isOpen) {
      filterKatPanel.classList.remove("hidden");
      filterKatChevron.classList.add("rotate-180");
      searchFilterKat.focus();
    }
  });

  filterKatPanel.addEventListener("click", (e) => e.stopPropagation());

  searchFilterKat.addEventListener("input", (e) => {
    updateFilterCategoryList(e.target.value.trim());
  });

  // Trigger Barang
  filterBarangTrigger.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !filterBarangPanel.classList.contains("hidden");
    closeAllDropdowns();
    if (!isOpen) {
      filterBarangPanel.classList.remove("hidden");
      filterBarangChevron.classList.add("rotate-180");
      searchFilterBarang.focus();
    }
  });

  filterBarangPanel.addEventListener("click", (e) => e.stopPropagation());

  // Tombol "Selesai" menutup panel (pilihan sudah langsung diterapkan saat dicentang)
  document.getElementById("btnSelesaiFilterKat")?.addEventListener("click", () => closeAllDropdowns());
  document.getElementById("btnSelesaiFilterBarang")?.addEventListener("click", () => closeAllDropdowns());

  searchFilterBarang.addEventListener("input", (e) => {
    updateFilterBarangList(e.target.value.trim());
  });

  // Tutup semua dropdown saat klik di luar area
  document.addEventListener("click", () => {
    closeAllDropdowns();
  });
}

function closeAllDropdowns() {
  const panelFilterTerbuka =
    !filterLokPanel.classList.contains("hidden") ||
    !filterKatPanel.classList.contains("hidden") || !filterBarangPanel.classList.contains("hidden");
  dropdownPanel.classList.add("hidden");
  dropdownChevron.classList.remove("rotate-180");
  searchBarang.value = "";
  renderDropdownItems("");

  katPanel.classList.add("hidden");
  katChevron.classList.remove("rotate-180");
  searchKat.value = "";
  renderKatDropdownItems("");

  filterKatPanel.classList.add("hidden");
  filterKatChevron.classList.remove("rotate-180");
  searchFilterKat.value = "";

  filterLokPanel.classList.add("hidden");
  filterLokChevron.classList.remove("rotate-180");
  searchFilterLok.value = "";

  filterBarangPanel.classList.add("hidden");
  filterBarangChevron.classList.remove("rotate-180");
  searchFilterBarang.value = "";

  if (panelFilterTerbuka) {
    // kembalikan daftar ke keadaan tanpa pencarian (centang tetap sesuai pilihan)
    updateFilterLokList("");
    updateFilterCategoryList("");
    updateFilterBarangList("");
    if (filterBerubah) {
      filterBerubah = false;
      scrollKeAtas(); // selesai memfilter: tampilkan kartu total di paling atas
    }
  }
}

// ==========================================
// 4. FIRESTORE DATA & FORM SUBMIT
// ==========================================
// Satu pendengar realtime: data pertama & semua perubahan (termasuk dari perangkat lain)
// masuk lewat sini, jadi tidak perlu lagi memuat ulang seluruh koleksi setiap kali simpan/hapus.
function loadDataFromFirestore() {
  if (unsubscribeTransaksi) return;
  const q = query(collection(db, "pengeluaran"), orderBy("tanggal", "desc"));
  unsubscribeTransaksi = onSnapshot(
    q,
    (snapshot) => {
      listTransaksi = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      kirimKeWidget();

      // Sinkronkan kategori & barang dari database ke daftar lokal agar muncul di dropdown input
      listTransaksi.forEach((data) => {
        if (!data.kategori) return;
        if (!daftarKategori.some((k) => k.toLowerCase() === data.kategori.toLowerCase())) {
          daftarKategori.push(data.kategori);
        }
        if (!masterBarang[data.kategori]) {
          masterBarang[data.kategori] = [];
        }
        if (
          data.namaBarang &&
          !masterBarang[data.kategori].some((b) => b.toLowerCase() === data.namaBarang.toLowerCase())
        ) {
          masterBarang[data.kategori].push(data.namaBarang);
        }
      });

      dataSiap = true;
      segarkanSemua();
    },
    (error) => {
      console.error("Gagal memuat data:", error);
      unsubscribeTransaksi = null;
      dataSiap = true;
      tabelPengeluaran.innerHTML = `<tr class="tx-msg"><td colspan="5" class="p-6 text-center text-rose-500">Data gagal dimuat. Periksa koneksi atau aturan akses Firestore, lalu muat ulang halaman.</td></tr>`;
      toast("Data gagal dimuat.", "error");
    },
  );
}

function segarkanSemua() {
  renderDropdownItems(searchBarang.value.trim());
  renderKatDropdownItems(searchKat.value.trim());
  updateFilterOptions();
  renderTabel();
  renderRingkasan();
  renderFavorit();
}

expenseForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!namaBarangInput.value) {
    toast("Pilih atau ketik nama barang dulu.", "warning");
    return;
  }
  if (!kategoriSelect.value) {
    toast("Pilih atau ketik kategori dulu.", "warning");
    return;
  }
  const harga = getHargaValue();
  if (harga <= 0) {
    toast("Isi harga lebih dari 0.", "warning");
    return;
  }

  const barangBaruName = namaBarangInput.value.trim();
  const kategoriBaru = kategoriSelect.value.trim();

  // Pastikan kategori tercatat di daftarKategori & masterBarang
  if (!daftarKategori.some((k) => k.toLowerCase() === kategoriBaru.toLowerCase())) {
    daftarKategori.push(kategoriBaru);
  }
  if (!masterBarang[kategoriBaru]) {
    masterBarang[kategoriBaru] = [];
  }

  // Pastikan barang tercatat di masterBarang
  let isExist = false;
  for (const barangs of Object.values(masterBarang)) {
    if (barangs.some((b) => b.toLowerCase() === barangBaruName.toLowerCase())) {
      isExist = true;
      break;
    }
  }
  if (!isExist) {
    masterBarang[kategoriBaru].push(barangBaruName);
  }

  const dataBaru = {
    tanggal: tanggalInput.value,
    namaBarang: barangBaruName,
    kategori: kategoriBaru,
    harga,
    catatan: catatanInput.value.trim() || "-",
    ...(lokasiInput.value.trim() && { lokasi: lokasiInput.value.trim() }),
    createdAt: new Date().toISOString(),
  };

  // Tidak di-await: saat offline, promise baru selesai ketika sinyal kembali.
  // Daftar langsung diperbarui lewat onSnapshot (data lokal).
  setDoc(doc(collection(db, "pengeluaran")), dataBaru).catch((error) => {
    console.error("Gagal menyimpan:", error);
    toast("Gagal menyimpan transaksi. Coba lagi.", "error");
  });

  // Kosongkan isian, tetapi pertahankan tanggal yang dipilih agar bisa mencatat
  // banyak barang di hari yang sama. Form sengaja TIDAK ditutup.
  const tanggalDipilih = tanggalInput.value;
  expenseForm.reset();
  setDefaultDate();
  if (tanggalDipilih && tanggalDipilih <= tanggalInput.max) {
    tanggalInput.value = tanggalDipilih;
    updateDateDisplay(tanggalDipilih);
  }
  selectedBarangText.textContent = "-- Pilih atau ketik barang --";
  selectedBarangText.classList.add("text-slate-400");
  selectedBarangText.classList.remove("text-slate-800", "dark:text-slate-100");
  namaBarangInput.value = "";
  selectedKatInputText.textContent = "-- Pilih atau ketik kategori --";
  selectedKatInputText.classList.add("text-slate-400");
  selectedKatInputText.classList.remove("text-slate-800", "dark:text-slate-100");
  kategoriSelect.value = "";
  katSaran.hidden = true;
  hargaOtomatis = 0;
  catatanOtomatis = "";
  hargaInfo.hidden = true;
  lokasiInput.value = lokasiOtomatis = "";
  isiLokasi(); // siapkan lagi untuk barang berikutnya

  jumlahTambahSesi++;
  formSection.scrollTo({ top: 0, behavior: "smooth" }); // kembali ke atas: chip "Cepat isi" siap dipakai lagi

  // Jika tanggal yang dipilih ada di bulan lain, pindah ke bulan itu agar langsung terlihat
  const bulanData = dataBaru.tanggal.slice(0, 7);
  if (bulanData !== activeMonth) setActiveMonth(bulanData);

  toast(
    navigator.onLine
      ? `${barangBaruName} tersimpan. Sudah ${jumlahTambahSesi} item ditambahkan.`
      : `${barangBaruName} tersimpan di perangkat, tersinkron saat online (${jumlahTambahSesi} item).`,
  );
});

// ==========================================
// 5. FILTERING & RENDER TABEL
// ==========================================
function getPekanBulan(dateStr) {
  const day = Number(String(dateStr).slice(8, 10));
  if (day <= 7) return 1;
  if (day <= 14) return 2;
  if (day <= 21) return 3;
  return 4;
}

function getRentangTanggalPekan(pekanNum, yearMonthStr) {
  const [year, month] = yearMonthStr.split("-").map(Number);
  let startDay, endDay;
  if (pekanNum == 1) {
    startDay = 1;
    endDay = 7;
  } else if (pekanNum == 2) {
    startDay = 8;
    endDay = 14;
  } else if (pekanNum == 3) {
    startDay = 15;
    endDay = 21;
  } else {
    startDay = 22;
    const lastDayObj = new Date(year, month, 0);
    endDay = lastDayObj.getDate();
  }

  const pad = (n) => String(n).padStart(2, "0");
  return {
    min: `${year}-${pad(month)}-${pad(startDay)}`,
    max: `${year}-${pad(month)}-${pad(endDay)}`,
  };
}

// ---------- Filter kategori & barang: pilihan ganda (checkbox) ----------
function kapitalAwal(s) {
  s = String(s ?? "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function setLabelFilter(el, set, teksSemua, kata, kapital) {
  if (set.size === 0) {
    el.textContent = teksSemua;
    el.classList.add("text-slate-400");
  } else {
    const satu = [...set][0];
    el.textContent = set.size === 1 ? (kapital ? kapitalAwal(satu) : satu) : `${set.size} ${kata} dipilih`;
    el.classList.remove("text-slate-400");
  }
}

function perbaruiLabelFilter() {
  setLabelFilter(selectedLokText, selLok, "Semua Lokasi", "lokasi", true);
  setLabelFilter(selectedKatText, selKat, "Semua Kategori", "kategori", false);
  setLabelFilter(selectedBarangFilterText, selBarang, "Semua Barang", "barang", true);
}

// Transaksi yang lolos filter waktu saja (bulan aktif, pekan, hari)
function dataFilterWaktu() {
  const fHari = filterHari.value;
  return listTransaksi.filter((t) => {
    if (!t.tanggal || !t.tanggal.startsWith(activeMonth)) return false;
    if (fHari && t.tanggal !== fHari) return false;
    return true;
  });
}

// Barang yang boleh dipilih: filter waktu + kategori terpilih (bila ada)
function dataPoolBarang() {
  return dataFilterWaktu().filter((t) => lolosLokasi(t) && (selKat.size === 0 || selKat.has(t.kategori)));
}

// Satu baris pilihan dengan kotak centang
function buatBarisCentang(teks, dicentang, { kapital = false, redup = false, onClick }) {
  const div = document.createElement("div");
  div.className =
    "px-3 py-2 text-xs rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-2.5 transition select-none";
  div.setAttribute("role", "checkbox");
  div.setAttribute("aria-checked", String(dicentang));
  const warna = redup ? "text-slate-500" : "text-slate-700 dark:text-slate-200";
  div.innerHTML = `<input type="checkbox" class="sheet-check" tabindex="-1" aria-hidden="true" ${dicentang ? "checked" : ""} /><span class="font-medium ${kapital ? "capitalize " : ""}${warna}">${esc(teks)}</span>`;
  const cb = div.querySelector("input");
  const baris = {
    div,
    atur(v) {
      cb.checked = v;
      div.setAttribute("aria-checked", String(v));
    },
  };
  div.addEventListener("click", () => onClick(baris));
  return baris;
}

function setelahPilihanKategoriBerubah() {
  // buang barang terpilih yang tidak termasuk kategori terpilih lagi
  const tersedia = new Set(dataPoolBarang().map((t) => t.namaBarang));
  [...selBarang].forEach((b) => {
    if (!tersedia.has(b)) selBarang.delete(b);
  });
  filterBerubah = true;
  perbaruiLabelFilter();
  updateFilterBarangList(searchFilterBarang.value.trim());
  renderTabel();
}

// Dipakai tombol "Filter <barang>" di pop up: hanya barang ini yang dipilih
function filterSatuBarang(namaBarang) {
  selBarang.clear();
  selBarang.add(namaBarang);
  updateFilterBarangList("");
  setelahPilihanBarangBerubah();
  filterBerubah = false;
  scrollKeAtas(); // perlihatkan card total
}

function setelahPilihanBarangBerubah() {
  filterBerubah = true;
  perbaruiLabelFilter();
  renderTabel();
}

function updateFilterLokList(rawFilter = "") {
  const cari = rawFilter.toLowerCase();
  filterLokListContainer.innerHTML = "";
  const daftar = [...new Set(dataFilterWaktu().map(kunciLokasi))].filter(Boolean).sort();

  const ubah = () => {
    filterBerubah = true;
    // buang barang terpilih yang tidak ada di lokasi terpilih
    const barangAda = new Set(dataPoolBarang().map((t) => t.namaBarang));
    [...selBarang].forEach((b) => barangAda.has(b) || selBarang.delete(b));
    perbaruiLabelFilter();
    updateFilterBarangList("");
    renderTabel();
  };
  const semua = buatBarisCentang("Semua Lokasi", selLok.size === 0, {
    redup: true,
    onClick: () => {
      if (selLok.size === 0) return;
      selLok.clear();
      updateFilterLokList(searchFilterLok.value.trim());
      ubah();
    },
  });
  filterLokListContainer.appendChild(semua.div);

  const cocok = daftar.filter((l) => l.includes(cari));
  cocok.forEach((l) => {
    const baris = buatBarisCentang(l, selLok.has(l), {
      kapital: true,
      onClick: (br) => {
        if (selLok.has(l)) selLok.delete(l);
        else selLok.add(l);
        br.atur(selLok.has(l));
        semua.atur(selLok.size === 0);
        ubah();
      },
    });
    filterLokListContainer.appendChild(baris.div);
  });
  if (!cocok.length) {
    filterLokListContainer.insertAdjacentHTML(
      "beforeend",
      `<div class="p-2 text-center text-xs text-slate-400">${cari ? "Lokasi tidak ditemukan" : "Belum ada lokasi di periode ini"}</div>`,
    );
  }
}

filterLokTrigger.addEventListener("click", (e) => {
  e.stopPropagation();
  const terbuka = !filterLokPanel.classList.contains("hidden");
  closeAllDropdowns();
  if (!terbuka) {
    filterLokPanel.classList.remove("hidden");
    filterLokChevron.classList.add("rotate-180");
    searchFilterLok.focus();
  }
});
filterLokPanel.addEventListener("click", (e) => e.stopPropagation());
document.getElementById("btnSelesaiFilterLok").addEventListener("click", () => closeAllDropdowns());
searchFilterLok.addEventListener("input", (e) => updateFilterLokList(e.target.value.trim()));

// Perbandingan hari ini dengan tanggal yang sama di bulan lalu
function perbaruiBanding() {
  const kartu = document.getElementById("bandingCard");
  if (!kartu) return;
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const sekarangAsli = new Date();
  // acuan: tanggal yang difilter; bila membuka bulan lampau, akhir bulan itu; selain itu hari ini
  const [th, bl] = activeMonth.split("-").map(Number);
  const kini = filterHari.value
    ? new Date(`${filterHari.value}T00:00:00`)
    : activeMonth === iso(sekarangAsli).slice(0, 7)
      ? sekarangAsli
      : new Date(th, bl, 0);
  // bila bulan lalu lebih pendek (mis. 31 atau 29-30 Februari), pakai tanggal terakhirnya
  const akhirBulanLalu = new Date(kini.getFullYear(), kini.getMonth(), 0).getDate();
  const lalu = new Date(kini.getFullYear(), kini.getMonth() - 1, Math.min(kini.getDate(), akhirBulanLalu));
  const data = listTransaksi.filter(
    (t) =>
      lolosLokasi(t) &&
      (!selKat.size || selKat.has(t.kategori)) &&
      (!selBarang.size || selBarang.has(t.namaBarang)),
  );
  const jumlah = (dari, sampai) => {
    const cocok = data.filter((t) => t.tanggal >= dari && t.tanggal <= sampai);
    return cocok.length ? cocok.reduce((n, t) => n + (Number(t.harga) || 0), 0) : null; // null = tidak ada data
  };
  const rp = (n) => `Rp ${n.toLocaleString("id-ID")}`;
  const tgl = (d) => d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });

  const baris = (judul, sekarang, dulu, labelKini, labelLalu) => {
    const adaDulu = dulu !== null;
    sekarang = sekarang || 0;
    const selisih = adaDulu ? sekarang - dulu : 0;
    const persen = dulu ? ` (${Math.round((Math.abs(selisih) / dulu) * 100)}%)` : "";
    const hasil = !adaDulu
      ? "Belum bisa dibandingkan"
      : selisih === 0
        ? "Sama"
        : `${selisih > 0 ? "▲ Naik" : "▼ Turun"} ${rp(Math.abs(selisih))}${persen}`;
    const warna = selisih > 0 ? "text-red-500" : selisih < 0 ? "text-green-600" : "text-slate-400";
    return `<div class="mt-2">
      <p class="text-[11px] text-slate-400">${judul}</p>
      <div class="flex justify-between text-sm font-bold"><span>${rp(sekarang)}</span><span class="text-slate-400">${adaDulu ? rp(dulu) : "Tidak ada data"}</span></div>
      <div class="flex justify-between text-[11px] text-slate-400"><span>${labelKini}</span><span>${labelLalu}</span></div>
      <p class="text-xs font-semibold ${warna}">${hasil}</p>
    </div>`;
  };

  const awalKini = new Date(kini.getFullYear(), kini.getMonth(), 1);
  const awalLalu = new Date(lalu.getFullYear(), lalu.getMonth(), 1);
  kartu.innerHTML =
    `<h3 class="text-xs font-semibold text-slate-600 dark:text-slate-300">Dibanding bulan lalu</h3>` +
    baris(iso(kini) === iso(sekarangAsli) ? "Hari ini saja" : `Tanggal ${tgl(kini)} saja`, jumlah(iso(kini), iso(kini)), jumlah(iso(lalu), iso(lalu)), tgl(kini), tgl(lalu)) +
    baris(
      "Sejak awal bulan",
      jumlah(iso(awalKini), iso(kini)),
      jumlah(iso(awalLalu), iso(lalu)),
      `${awalKini.getDate()}–${tgl(kini)}`,
      `${awalLalu.getDate()}–${tgl(lalu)}`,
    );
}

function updateFilterOptions() {
  const lokAda = new Set(dataFilterWaktu().map(kunciLokasi));
  [...selLok].forEach((l) => lokAda.has(l) || selLok.delete(l));
  updateFilterLokList("");
  // Buang pilihan yang sudah tidak ada di rentang waktu aktif (ganti bulan/pekan/hari, data dihapus)
  const katAda = new Set(dataFilterWaktu().map((t) => t.kategori));
  [...selKat].forEach((k) => {
    if (!katAda.has(k)) selKat.delete(k);
  });
  const barangAda = new Set(dataPoolBarang().map((t) => t.namaBarang));
  [...selBarang].forEach((b) => {
    if (!barangAda.has(b)) selBarang.delete(b);
  });
  perbaruiLabelFilter();

  updateFilterCategoryList("");
  updateFilterBarangList("");
}

function updateFilterCategoryList(rawFilter = "") {
  const filterLower = rawFilter.toLowerCase();
  filterKatListContainer.innerHTML = "";

  const uniqueKategori = [...new Set(dataFilterWaktu().map((t) => t.kategori))].filter(Boolean);

  const semua = buatBarisCentang("Semua Kategori", selKat.size === 0, {
    redup: true,
    onClick: () => {
      if (selKat.size === 0) return;
      selKat.clear();
      const posisi = filterKatListContainer.scrollTop;
      updateFilterCategoryList(searchFilterKat.value.trim());
      filterKatListContainer.scrollTop = posisi;
      setelahPilihanKategoriBerubah();
    },
  });
  filterKatListContainer.appendChild(semua.div);

  let hasRes = false;
  uniqueKategori.forEach((k) => {
    if (!k.toLowerCase().includes(filterLower)) return;
    hasRes = true;
    const baris = buatBarisCentang(k, selKat.has(k), {
      onClick: (b) => {
        if (selKat.has(k)) selKat.delete(k);
        else selKat.add(k);
        b.atur(selKat.has(k));
        semua.atur(selKat.size === 0);
        setelahPilihanKategoriBerubah();
      },
    });
    filterKatListContainer.appendChild(baris.div);
  });

  if (!hasRes && rawFilter !== "") {
    filterKatListContainer.insertAdjacentHTML(
      "beforeend",
      `<div class="p-2 text-center text-xs text-slate-400">Kategori tidak ditemukan</div>`,
    );
  }
}

function updateFilterBarangList(rawFilter = "") {
  const filterLower = rawFilter.toLowerCase();
  filterBarangListContainer.innerHTML = "";

  const uniqueBarang = [...new Set(dataPoolBarang().map((t) => t.namaBarang))].filter(Boolean);

  const semua = buatBarisCentang("Semua Barang", selBarang.size === 0, {
    redup: true,
    onClick: () => {
      if (selBarang.size === 0) return;
      selBarang.clear();
      const posisi = filterBarangListContainer.scrollTop;
      updateFilterBarangList(searchFilterBarang.value.trim());
      filterBarangListContainer.scrollTop = posisi;
      setelahPilihanBarangBerubah();
    },
  });
  filterBarangListContainer.appendChild(semua.div);

  let hasRes = false;
  uniqueBarang.forEach((b) => {
    if (!b.toLowerCase().includes(filterLower)) return;
    hasRes = true;
    const baris = buatBarisCentang(b, selBarang.has(b), {
      kapital: true,
      onClick: (br) => {
        if (selBarang.has(b)) selBarang.delete(b);
        else selBarang.add(b);
        br.atur(selBarang.has(b));
        semua.atur(selBarang.size === 0);
        setelahPilihanBarangBerubah();
      },
    });
    filterBarangListContainer.appendChild(baris.div);
  });

  if (!hasRes && rawFilter !== "") {
    filterBarangListContainer.insertAdjacentHTML(
      "beforeend",
      `<div class="p-2 text-center text-xs text-slate-400">Barang tidak ditemukan</div>`,
    );
  }
}

filterHari.addEventListener("change", () => {
  if (!filterHari.value) applyFilterHariRange();

  updateFilterOptions();
  renderTabel();
  scrollKeAtas();
});

// State untuk tipe chart aktif ("doughnut" atau "line")
let currentChartType = "doughnut";
let myExpenseChart = null;

// Helper untuk mengatur default rentang tanggal modal (Awal bulan s.d. Hari ini)
function setDefaultChartDateRange() {
  const today = toYMD(new Date());
  const rentang = getRentangBulan(activeMonth);

  chartStartDate.value = rentang.min;
  chartEndDate.value = rentang.max;

  // Batasi agar tanggal akhir tidak mendahului tanggal mulai, dan maksimal hari ini
  chartStartDate.max = rentang.max;
  chartEndDate.min = rentang.min;
  chartEndDate.max = today;
}

// Event Buka Modal saat Total Card diklik
totalCard.addEventListener("click", () => {
  setDefaultChartDateRange();
  chartModal.classList.remove("hidden");
  renderExpenseChart();
});

// Total mini di header tabel juga membuka grafik
const totalMini = document.getElementById("totalHeaderValue");
totalMini.setAttribute("role", "button");
totalMini.setAttribute("tabindex", "0");
totalMini.title = "Lihat grafik";
totalMini.addEventListener("click", () => totalCard.click());
totalMini.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    totalCard.click();
  }
});

// Event Tutup Modal
closeChartModal.addEventListener("click", () => {
  chartModal.classList.add("hidden");
});

chartModal.addEventListener("click", (e) => {
  if (e.target === chartModal) {
    chartModal.classList.add("hidden");
  }
});

// Event Perubahan Rentang Tanggal di Modal
chartStartDate.addEventListener("change", () => {
  if (chartStartDate.value) {
    chartEndDate.min = chartStartDate.value;
    if (chartEndDate.value && chartEndDate.value < chartStartDate.value) {
      chartEndDate.value = chartStartDate.value;
    }
  }
  renderExpenseChart();
});

chartEndDate.addEventListener("change", () => {
  if (chartEndDate.value) {
    chartStartDate.max = chartEndDate.value;
    if (chartStartDate.value && chartStartDate.value > chartEndDate.value) {
      chartStartDate.value = chartEndDate.value;
    }
  }
  renderExpenseChart();
});

// Event Switcher Tipe Chart
btnChartDoughnut.addEventListener("click", () => {
  if (currentChartType === "doughnut") return;
  currentChartType = "doughnut";
  updateChartSwitcherUI();
  renderExpenseChart();
});

// Tombol tren mingguan & bulanan disalin dari tombol tren harian
let modeTren = "hari";
const IKON_TREN = '<i class="fa-solid fa-chart-line mr-1"></i> ';
btnChartLine.innerHTML = `${IKON_TREN}Harian`;
const tombolTren = { hari: btnChartLine };
[
  ["minggu", "Mingguan"],
  ["bulan", "Bulanan"],
].forEach(([mode, teks]) => {
  const tombol = btnChartLine.cloneNode();
  tombol.id = `btnTren-${mode}`;
  tombol.innerHTML = IKON_TREN + teks;
  btnChartLine.parentElement.appendChild(tombol);
  tombolTren[mode] = tombol;
});
btnChartLine.parentElement.classList.add("tab-grafik");

Object.entries(tombolTren).forEach(([mode, tombol]) => {
  tombol.addEventListener("click", () => {
    if (currentChartType === "line" && modeTren === mode) return;
    currentChartType = "line";
    modeTren = mode;
    updateChartSwitcherUI();
    renderExpenseChart();
  });
});

function updateChartSwitcherUI() {
  const activeClasses = ["bg-white", "dark:bg-slate-700", "text-brand-600", "dark:text-brand-400", "font-semibold", "shadow-sm"];
  const inactiveClasses = ["text-slate-500", "dark:text-slate-400", "font-medium"];
  const aktif = currentChartType === "line" ? tombolTren[modeTren] : btnChartDoughnut;

  [btnChartDoughnut, ...Object.values(tombolTren)].forEach((tombol) => {
    tombol.classList.remove(...(tombol === aktif ? inactiveClasses : activeClasses));
    tombol.classList.add(...(tombol === aktif ? activeClasses : inactiveClasses));
  });

  const nama = { hari: "Harian", minggu: "Mingguan", bulan: "Bulanan" }[modeTren];
  chartModalTitle.textContent = currentChartType === "line" ? `Tren Pengeluaran ${nama}` : "Persentase Pengeluaran";
  chartModalSubtitle.textContent =
    currentChartType === "line" && modeTren === "bulan"
      ? "Maks. 12 bulan sampai tanggal akhir & filter aktif"
      : "Sesuai rentang tanggal & filter aktif";
}

// Helper format ringkas tanpa "Rp" untuk label langsung di grafik
function formatCompactK(num) {
  if (num === 0) return "0";
  if (num >= 1000 && num % 1000 === 0) {
    return `${num / 1000}k`;
  } else if (num >= 1000) {
    return `${(num / 1000).toFixed(1).replace(".", ",")}k`;
  }
  return `${num}`;
}

function formatTanggalTanpaTahun(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-"); // Memecah format "YYYY-MM-DD"
  if (parts.length !== 3) return dateStr;

  const month = parseInt(parts[1], 10); // Bulan (1 - 12)
  const day = parseInt(parts[2], 10);   // Hari

  return `${day}/${month}`; // Hasil: "3/12"
}

// Helper untuk mengembalikan modal ke tampilan grafik normal
function resetChartDetailView() {
  if (typeof categoryDetailView !== "undefined" && categoryDetailView) {
    categoryDetailView.classList.add("hidden");
  }
  if (typeof chartCanvasWrapper !== "undefined" && chartCanvasWrapper) {
    chartCanvasWrapper.classList.remove("hidden");
  }
}

// Event tombol kembali ke Donut Chart
if (typeof btnBackToDoughnut !== "undefined" && btnBackToDoughnut) {
  btnBackToDoughnut.addEventListener("click", () => {
    resetChartDetailView();
    renderExpenseChart();
  });
}

// Fungsi menampilkan tabel rincian item untuk kategori tertentu pada rentang tanggal aktif
function showCategoryDetailTable(kategori, itemsInRange) {
  const detailItems = itemsInRange
    .filter((item) => item.kategori === kategori)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const subTotal = detailItems.reduce((sum, item) => sum + item.harga, 0);

  chartCanvasWrapper.classList.add("hidden");
  categoryDetailView.classList.remove("hidden");

  selectedDetailCategory.textContent = `${kategori} (${formatHargaK(subTotal)})`;
  modalTotalHarga.textContent = `Rp ${subTotal.toLocaleString("id-ID")}`;

  categoryDetailTbody.innerHTML = "";

  if (detailItems.length === 0) {
    categoryDetailTbody.innerHTML = `
      <tr>
        <td colspan="3" class="p-4 text-center text-slate-400">Tidak ada rincian item.</td>
      </tr>
    `;
    return;
  }

  detailItems.forEach((item) => {
    const tr = document.createElement("tr");
    tr.className = "hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition";
    tr.innerHTML = `
      <td class="py-2 px-2.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">${formatTanggalShort(item.tanggal)}</td>
      <td class="py-2 px-2.5 font-medium capitalize text-slate-700 dark:text-slate-200">${esc(item.namaBarang)}</td>
      <td class="py-2 px-2.5 text-right font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">${formatHargaK(item.harga)}</td>
    `;
    categoryDetailTbody.appendChild(tr);
  });
}

// Fungsi Utama Render Chart (Doughnut & Line dengan Filter Rentang Tanggal Modal)
// Tooltip line chart (HTML) dengan segitiga berwarna: merah = naik, hijau = turun
function tooltipTren(chart, tooltip, labels, data) {
  const wadah = chart.canvas.parentNode;
  let tip = wadah.querySelector(".tip-grafik");
  if (!tip) {
    wadah.style.position = "relative";
    tip = document.createElement("div");
    tip.className = "tip-grafik";
    wadah.appendChild(tip);
  }
  const titik = tooltip.dataPoints?.[0];
  if (!tooltip.opacity || !titik) {
    tip.style.opacity = "0";
    return;
  }

  const i = titik.dataIndex;
  let info = "Data pertama";
  if (i > 0) {
    const selisih = data[i] - data[i - 1];
    const n = Math.abs(selisih);
    const jumlah =
      n >= 1000 ? `${(n / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} ribu` : `Rp ${n}`;
    info =
      selisih === 0
        ? `Sama dengan ${esc(labels[i - 1])}`
        : `<span class="${selisih > 0 ? "naik" : "turun"}">${selisih > 0 ? "▲" : "▼"}</span> ${selisih > 0 ? "Naik" : "Turun"} ${jumlah} dari ${esc(labels[i - 1])}`;
  }
  tip.innerHTML = `<b>${esc(labels[i])}</b><div>Rp ${data[i].toLocaleString("id-ID")}</div><div>${info}</div>`;

  const x = chart.canvas.offsetLeft + tooltip.caretX - tip.offsetWidth / 2;
  const y = chart.canvas.offsetTop + tooltip.caretY - tip.offsetHeight - 10;
  tip.style.left = `${Math.max(0, Math.min(x, wadah.clientWidth - tip.offsetWidth))}px`;
  tip.style.top = `${y < 0 ? y + tip.offsetHeight + 20 : y}px`;
  tip.style.opacity = "1";
}

// Pengeluaran harian tertinggi & terendah, berdampingan dengan total (khusus line chart)
function aturMinMax(labels = [], data = []) {
  let total = modalTotalHarga.closest(".kolom-total");
  const footer = total ? total.parentElement : modalTotalHarga.closest("div");
  if (!total) {
    total = document.createElement("div");
    total.className = "kolom-total";
    total.append(...footer.children);
    footer.appendChild(total);
    footer.insertAdjacentHTML(
      "beforeend",
      `<div class="kolom-ekstrem maks"><span>Tertinggi</span><b></b><small></small></div>
       <div class="kolom-ekstrem min"><span>Terendah</span><b></b><small></small></div>`,
    );
  }
  const titik = data.map((nilai, i) => [labels[i], nilai]).sort((a, b) => a[1] - b[1]);
  footer.classList.toggle("ada-minmax", titik.length > 0);
  if (!titik.length) return;
  [
    [".maks", titik[titik.length - 1]],
    [".min", titik[0]],
  ].forEach(([kelas, [label, nilai]]) => {
    const kolom = footer.querySelector(kelas);
    kolom.querySelector("b").textContent = `Rp ${nilai.toLocaleString("id-ID")}`;
    kolom.querySelector("small").textContent = label;
  });
}

function renderExpenseChart() {
  resetChartDetailView();
  aturMinMax();
  document.querySelector(".tip-grafik")?.remove();

  const startDate = chartStartDate.value;
  const endDate = chartEndDate.value;

  // Filter data menggunakan rentang tanggal di modal + filter Kategori & Barang yang aktif
  let filtered = listTransaksi.filter((t) => {
    // tren bulanan membandingkan antarbulan, jadi tanggal awal diabaikan
    const bulanan = currentChartType === "line" && modeTren === "bulan";
    if (!bulanan && startDate && t.tanggal < startDate) return false;
    if (endDate && t.tanggal > endDate) return false;
    if (!lolosLokasi(t)) return false;
    if (selKat.size && !selKat.has(t.kategori)) return false;
    if (selBarang.size && !selBarang.has(t.namaBarang)) return false;
    return true;
  });

  const ctx = expenseChart.getContext("2d");
  if (myExpenseChart) {
    myExpenseChart.destroy();
  }

  const isDarkMode = document.documentElement.classList.contains("dark");
  const textColor = isDarkMode ? "#cbd5e1" : "#475569";
  const gridColor = isDarkMode ? "rgba(148, 163, 184, 0.1)" : "rgba(148, 163, 184, 0.2)";

  // ==========================================
  // OPSI 1: DOUGHNUT CHART (PERSENTASE KATEGORI)
  // ==========================================
  if (currentChartType === "doughnut") {
    const categoryTotals = {};
    let totalSum = 0;

    filtered.forEach((item) => {
      totalSum += item.harga;
      categoryTotals[item.kategori] = (categoryTotals[item.kategori] || 0) + item.harga;
    });

    modalTotalHarga.textContent = `Rp ${totalSum.toLocaleString("id-ID")}`;

    const labels = Object.keys(categoryTotals);
    const dataValues = Object.values(categoryTotals);
    const backgroundColors = [
      "#3b82f6", // 1. Biru Terang (Blue)
      "#ef4444", // 2. Merah Menyala (Red)
      "#10b981", // 3. Hijau Emerald (Emerald)
      "#f59e0b", // 4. Kuning Amber/Oranye (Amber)
      "#8b5cf6", // 5. Ungu Violet (Violet)
      "#ec4899", // 6. Pink Magenta (Pink)
      "#06b6d4", // 7. Cyan Terang (Cyan)
      "#84cc16", // 8. Hijau Lime (Lime)
      "#f97316", // 9. Oranye Tua (Orange)
      "#6366f1", // 10. Biru Indigo (Indigo)
      "#14b8a6", // 11. Toska (Teal)
      "#d946ef", // 12. Ungu Fuchsia (Fuchsia)
      "#eab308", // 13. Kuning Emas (Yellow)
      "#a855f7", // 14. Ungu Terang (Purple)
      "#22c55e", // 15. Hijau Daun (Green)
      "#f43f5e", // 16. Merah Rose (Rose)
      "#0ea5e9", // 17. Biru Langit (Sky)
      "#843dff", // 18. Ungu Gelap / Electric Indigo (Deep Purple)
      "#134e4a", // 19. Hijau Botol Gelap (Dark Teal)
      "#fb7185", // 20. Pink Pastel Cerah (Light Rose)
    ];

    myExpenseChart = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: labels,
        datasets: [
          {
            data: dataValues,
            backgroundColor: backgroundColors.slice(0, labels.length),
            borderWidth: 2,
            borderColor: isDarkMode ? "#0f172a" : "#ffffff",
          },
        ],
      },
      plugins: [ChartDataLabels],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onResize: (chart) => {
          const posisi = window.matchMedia("(orientation: landscape)").matches ? "right" : "bottom";
          chart.options.plugins.legend.position = posisi;
        },
        onClick: (_event, elements) => {
          if (!elements || elements.length === 0) return;
          const idx = elements[0].index;
          const clickedCategory = labels[idx];
          if (clickedCategory) {
            showCategoryDetailTable(clickedCategory, filtered);
          }
        },
        plugins: {
          legend: {
            // landscape: legenda di samping agar donat tetap besar
            position: window.matchMedia("(orientation: landscape)").matches ? "right" : "bottom",
            labels: { boxWidth: 12, font: { size: 11 }, color: textColor },
          },
          tooltip: {
            callbacks: {
              label: (context) => {
                const value = context.raw;
                const pct = totalSum > 0 ? ((value / totalSum) * 100).toFixed(1) : 0;
                return ` Rp ${value.toLocaleString("id-ID")} (${pct}%)`;
              },
            },
          },
          datalabels: {
            color: "#ffffff",
            font: { weight: "bold", size: 10 },
            formatter: (value) => {
              const pct = totalSum > 0 ? (value / totalSum) * 100 : 0;
              return pct >= 5 ? formatCompactK(value) : "";
            },
          },
        },
        cutout: "62%",
      },
    });

  // ==========================================
  // OPSI 2: LINE CHART (TREN HARIAN)
  // ==========================================
  } else {
    const totals = {};
    filtered.forEach((item) => {
      const bulan = item.tanggal.slice(0, 7);
      const kunci =
        modeTren === "bulan" ? bulan : modeTren === "minggu" ? `${bulan}-${getPekanBulan(item.tanggal)}` : item.tanggal;
      totals[kunci] = (totals[kunci] || 0) + item.harga;
    });

    let kunciUrut = Object.keys(totals).sort();
    if (modeTren === "bulan") kunciUrut = kunciUrut.slice(-12);
    const namaBulan = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const labels = kunciUrut.map((k) => {
      if (modeTren === "hari") return formatTanggalTanpaTahun(k);
      const [tahun, bulan, pekan] = k.split("-");
      return modeTren === "bulan" ? `${namaBulan[bulan - 1]} ${tahun.slice(2)}` : `P${pekan} ${namaBulan[bulan - 1]}`;
    });
    const dataValues = kunciUrut.map((k) => totals[k]);
    const totalSum = dataValues.reduce((a, b) => a + b, 0);
    modalTotalHarga.textContent = `Rp ${totalSum.toLocaleString("id-ID")}`;
    aturMinMax(labels, dataValues);

    myExpenseChart = new Chart(ctx, {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          {
            label: "Pengeluaran",
            data: dataValues,
            borderColor: "#3b82f6",
            backgroundColor: "rgba(59, 130, 246, 0.15)",
            borderWidth: 2.5,
            pointBackgroundColor: "#3b82f6",
            pointBorderColor: isDarkMode ? "#0f172a" : "#ffffff",
            pointBorderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 7,
            pointHitRadius: 24,
            fill: true,
            tension: 0.3,
          },
        ],
      },
      plugins: [ChartDataLabels],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        // cukup sentuh di sekitar kolom tanggalnya, tidak harus tepat di titik
        interaction: { mode: "index", intersect: false },
        layout: {
          padding: { top: 22, right: 14, left: 6, bottom: 0 },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: false,
            external: ({ chart, tooltip }) => tooltipTren(chart, tooltip, labels, dataValues),
          },
          datalabels: {
            align: "top",
            anchor: "end",
            offset: 2,
            color: isDarkMode ? "#93c5fd" : "#1d4ed8",
            font: { weight: "bold", size: 10 },
            formatter: (value) => formatCompactK(value),
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: textColor,
              font: { size: 9 },
              maxRotation: 90,
              minRotation: 45,
            },
          },
          y: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              font: { size: 10 },
              callback: (value) => formatCompactK(value),
            },
          },
        },
      },
    });
  }
}
function getCategoryNeonStyle(kategori) {
  const categoryStyles = {
    "Peralatan mandi": {
      border: "border-cyan-500/60 dark:border-cyan-500/60",
      glow: "shadow-[0_0_12px_rgba(6,182,212,0.15)] dark:shadow-[0_0_12px_rgba(6,182,212,0.3)]",
      badge:
        "bg-cyan-100 text-cyan-800 border-cyan-300 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/40",
    },
    "Bahan dapur": {
      border: "border-emerald-500/60 dark:border-emerald-500/60",
      glow: "shadow-[0_0_12px_rgba(16,185,129,0.15)] dark:shadow-[0_0_12px_rgba(16,185,129,0.3)]",
      badge:
        "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/40",
    },
    Transportasi: {
      border: "border-amber-500/60 dark:border-amber-500/60",
      glow: "shadow-[0_0_12px_rgba(245,158,11,0.15)] dark:shadow-[0_0_12px_rgba(245,158,11,0.3)]",
      badge:
        "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/40",
    },
    Laundry: {
      border: "border-fuchsia-500/60 dark:border-fuchsia-500/60",
      glow: "shadow-[0_0_12px_rgba(217,70,239,0.15)] dark:shadow-[0_0_12px_rgba(217,70,239,0.3)]",
      badge:
        "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-300 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:border-fuchsia-500/40",
    },
    Lainnya: {
      border: "border-violet-500/60 dark:border-violet-500/60",
      glow: "shadow-[0_0_12px_rgba(139,92,246,0.15)] dark:shadow-[0_0_12px_rgba(139,92,246,0.3)]",
      badge:
        "bg-violet-100 text-violet-800 border-violet-300 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/40",
    },
  };

  if (categoryStyles[kategori]) {
    return categoryStyles[kategori];
  }

  // Generator otomatis untuk kategori baru (dengan dukungan light & dark mode)
  let hash = 0;
  for (let i = 0; i < kategori.length; i++) {
    hash = kategori.charCodeAt(i) + ((hash << 5) - hash);
  }
  const dynamicPalettes = [
    {
      border: "border-rose-500/60 dark:border-rose-500/60",
      glow: "shadow-[0_0_12px_rgba(244,63,94,0.15)] dark:shadow-[0_0_12px_rgba(244,63,94,0.3)]",
      badge:
        "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/40",
    },
    {
      border: "border-indigo-500/60 dark:border-indigo-500/60",
      glow: "shadow-[0_0_12px_rgba(99,102,241,0.15)] dark:shadow-[0_0_12px_rgba(99,102,241,0.3)]",
      badge:
        "bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/40",
    },
    {
      border: "border-teal-500/60 dark:border-teal-500/60",
      glow: "shadow-[0_0_12px_rgba(20,184,166,0.15)] dark:shadow-[0_0_12px_rgba(20,184,166,0.3)]",
      badge:
        "bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/40",
    },
    {
      border: "border-pink-500/60 dark:border-pink-500/60",
      glow: "shadow-[0_0_12px_rgba(236,72,153,0.15)] dark:shadow-[0_0_12px_rgba(236,72,153,0.3)]",
      badge:
        "bg-pink-100 text-pink-800 border-pink-300 dark:bg-pink-500/15 dark:text-pink-300 dark:border-pink-500/40",
    },
  ];
  return dynamicPalettes[Math.abs(hash) % dynamicPalettes.length];
}

// Helper untuk mendeteksi ikon FontAwesome secara cerdas berdasarkan nama kategori
function getCategoryIcon(kategori) {
  const k = String(kategori || "").toLowerCase();
  // Urutan penting: aturan yang lebih spesifik diletakkan di atas.
  const aturan = [
    [/alwi|bayi|anak/, "fa-baby"],
    [/mandi|toilet|sabun/, "fa-bath"],
    [/perawatan|skincare|kosmetik|kecantikan/, "fa-spa"],
    [/minum|kopi/, "fa-mug-hot"],
    [/jajan|camilan|snack/, "fa-cookie-bite"],
    [/dapur|bumbu|sayur/, "fa-carrot"],
    [/pokok|sembako|belanja/, "fa-basket-shopping"],
    [/makan|konsumsi|food/, "fa-bowl-food"],
    [/keluarga/, "fa-people-group"],
    [/transport|bensin|motor|ojek|parkir/, "fa-motorcycle"],
    [/mobil/, "fa-car"],
    [/laundry|cuci|pakaian|baju|fashion/, "fa-shirt"],
    [/rumah tangga|kebersihan/, "fa-broom"],
    [/perkakas|alat|rumah/, "fa-screwdriver-wrench"],
    [/elektronik|gadget|\bhp\b/, "fa-mobile-screen"],
    [/sehat|obat|dokter/, "fa-notes-medical"],
    [/hiburan|game|nonton/, "fa-gamepad"],
    [/lain/, "fa-ellipsis"],
  ];
  const cocok = aturan.find(([pola]) => pola.test(k));
  return cocok ? cocok[1] : "fa-tag";
}

// Helper Format Tanggal ke "d/m/yy" (contoh: 2026-12-01 menjadi 1/12/26)
function formatTanggalShort(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-"); // Memecah format "YYYY-MM-DD"
  if (parts.length !== 3) return dateStr;

  const year = parts[0].slice(-2); // Mengambil 2 digit terakhir tahun (misal: "26")
  const month = parseInt(parts[1], 10); // Menghilangkan angka 0 di depan bulan (misal: "12" atau "1")
  const day = parseInt(parts[2], 10); // Menghilangkan angka 0 di depan hari (misal: "1")

  return `${day}/${month}/${year}`;
}

// Helper Format Tanggal untuk Header Grup (contoh: Kamis, 3 Desember 2026)
function formatTanggalReadable(dateStr) {
  if (!dateStr) return "";
  const options = { weekday: "long", year: "numeric", month: "long", day: "numeric" };
  const dateObj = parseLocalDate(dateStr);
  return namaHariID(dateObj.toLocaleDateString("id-ID", options));
}

// Helper untuk mengubah "YYYY-MM-DD" menjadi "DD/MM/YYYY" (contoh: "2026-01-26" -> "26/01/2026")
function formatTanggalDDMMYYYY(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

// Filter bersama (dipakai tabel & export CSV): bulan aktif, pekan, hari, kategori, barang, pencarian
function lolosFilter(t) {
  if (!t.tanggal || !t.tanggal.startsWith(activeMonth)) return false;
  if (filterHari.value && t.tanggal !== filterHari.value) return false;
  if (!lolosLokasi(t)) return false;
  if (selKat.size && !selKat.has(t.kategori)) return false;
  if (selBarang.size && !selBarang.has(t.namaBarang)) return false;
  if (searchQuery) {
    const teks = `${t.namaBarang || ""} ${t.kategori || ""} ${getCatatan(t) === "-" ? "" : getCatatan(t)} ${t.lokasi || ""}`.toLowerCase();
    if (!teks.includes(searchQuery)) return false;
  }
  return true;
}

// Urutan bersama (dipakai tabel & export CSV)
function urutkanTransaksi(list) {
  const arr = [...list];
  if (currentSortType !== "default" && currentSortOrder !== "default") {
    arr.sort((a, b) => {
      if (currentSortType === "tanggal") {
        return currentSortOrder === "asc" ? a.tanggal.localeCompare(b.tanggal) : b.tanggal.localeCompare(a.tanggal);
      }
      if (currentSortType === "harga") {
        return currentSortOrder === "asc" ? a.harga - b.harga : b.harga - a.harga;
      }
      return 0;
    });
  } else {
    // Default: Tanggal (terbaru) -> Kategori (A-Z) -> Barang (A-Z)
    arr.sort((a, b) => {
      const dateCmp = b.tanggal.localeCompare(a.tanggal);
      if (dateCmp !== 0) return dateCmp;
      const katCmp = (a.kategori || "").localeCompare(b.kategori || "", "id", { sensitivity: "accent" });
      if (katCmp !== 0) return katCmp;
      return (a.namaBarang || "").localeCompare(b.namaBarang || "", "id", { sensitivity: "accent" });
    });
  }
  return arr;
}

function buatBaris(item) {
  const neon = getCategoryNeonStyle(item.kategori || "");
  const ikonKategori = getCategoryIcon(item.kategori || "");
  const nama = item.namaBarang || "";
  const tr = document.createElement("tr");
  tr.setAttribute("data-id", item.id);
  tr.className = `tx-row border-l-2 ${neon.border} hover:bg-slate-100/80 dark:hover:bg-slate-900/50 transition cursor-pointer`;
  tr.innerHTML = `
    <td class="c-tgl text-slate-500 dark:text-slate-400">${formatTanggalShort(item.tanggal)}</td>
    <td class="c-barang font-medium normal-case">${esc(nama.charAt(0).toUpperCase() + nama.slice(1))}</td>
    <td class="c-kat"><span class="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] rounded-full border ${neon.badge}"><i class="fa-solid ${ikonKategori} mr-1" aria-hidden="true"></i>${esc(item.kategori || "Lainnya")}</span></td>
    <td class="c-cat${getCatatan(item) === "-" ? " kosong" : ""}"><i class="fa-regular fa-note-sticky" aria-label="Catatan"></i>${esc(getCatatan(item))}</td>
    ${item.lokasi ? `<td class="c-lok"><i class="fa-solid fa-location-dot" aria-label="Lokasi"></i>${esc(item.lokasi)}</td>` : ""}
    <td class="c-harga font-semibold">${formatHargaK(item.harga)}</td>
  `;
  return tr;
}

// Total "terbang" dari kartu ke header tabel, mengikuti posisi gulir (bisa maju-mundur).
function setupStickyTotal() {
  const card = document.getElementById("totalCard");
  const angka = document.getElementById("totalHargaTampil");
  const target = document.getElementById("totalHeaderValue");
  const filterBar = document.getElementById("filterBar");
  const head = document.querySelector(".tx-table thead");
  if (!card || !angka || !target || !filterBar || !head) return;

  const terbang = document.createElement("span");
  terbang.className = "total-header-value is-visible total-flyer";
  terbang.setAttribute("aria-hidden", "true");
  document.body.appendChild(terbang);

  const kurangiGerak = window.matchMedia("(prefers-reduced-motion: reduce)");
  let menunggu = false;

  const gambar = () => {
    menunggu = false;
    const garis = filterBar.getBoundingClientRect().bottom;
    const a = angka.getBoundingClientRect();
    const lewat = garis - a.top; // > 0 saat angka mulai masuk ke bawah filter
    // Jarak tempuh, dibatasi sisa gulir agar tetap selesai saat transaksi sedikit
    const sisa = document.documentElement.scrollHeight - window.innerHeight - (window.scrollY - lewat);
    const jarak = Math.max(1, Math.min(head.getBoundingClientRect().top - a.top, sisa));
    let p = Math.min(1, Math.max(0, lewat / jarak));
    if (kurangiGerak.matches) p = p > 0.5 ? 1 : 0;

    const sampai = p >= 1;
    target.classList.toggle("is-visible", sampai);
    angka.style.opacity = String(Math.max(0, 1 - p * 5));
    if (p <= 0 || sampai) {
      terbang.style.opacity = "0";
      return;
    }

    terbang.textContent = target.textContent;
    const t = target.getBoundingClientRect();
    const w = terbang.offsetWidth;
    const h = terbang.offsetHeight;
    const e = p * p * (3 - 2 * p); // easing halus di awal dan akhir
    const skalaAwal = parseFloat(getComputedStyle(angka).fontSize) / parseFloat(getComputedStyle(terbang).fontSize);
    const skala = skalaAwal + (1 - skalaAwal) * e;
    const x0 = a.left + (w * skalaAwal) / 2;
    const y0 = garis + a.height / 2;
    const x = x0 + (t.left + t.width / 2 - x0) * e;
    const y = y0 + (t.top + t.height / 2 - y0) * e;
    terbang.style.opacity = String(Math.min(1, p * 5));
    terbang.style.transform = `translate3d(${x - w / 2}px, ${y - h / 2}px, 0) scale(${skala})`;
  };

  const jadwalkan = () => {
    if (menunggu) return;
    menunggu = true;
    requestAnimationFrame(gambar);
  };
  window.addEventListener("scroll", jadwalkan, { passive: true });
  window.addEventListener("resize", jadwalkan);
  new MutationObserver(jadwalkan).observe(angka, { childList: true, characterData: true, subtree: true });
  if ("ResizeObserver" in window) new ResizeObserver(jadwalkan).observe(document.body);
  jadwalkan();
}

// Render Tabel: Group by Tanggal (Terbaru di Atas) lalu Kategori & Barang A-Z
function renderTabel() {
  if (!dataSiap) {
    tabelPengeluaran.innerHTML = Array.from({ length: 4 })
      .map(() => `<tr class="tx-msg"><td colspan="5"><div class="skeleton"></div></td></tr>`)
      .join("");
    return;
  }

  const filtered = urutkanTransaksi(listTransaksi.filter(lolosFilter));
  tabelPengeluaran.innerHTML = "";
  let totalHarga = 0;

  if (filtered.length === 0) {
    const adaFilter = filterHari.value || selLok.size || selKat.size || selBarang.size || searchQuery;
    const pesan = adaFilter
      ? "Tidak ada transaksi yang cocok dengan filter."
      : activeMonth === getBulanIni()
        ? "Belum ada transaksi bulan ini. Ketuk tombol + untuk mencatat."
        : "Tidak ada transaksi di bulan ini.";
    tabelPengeluaran.innerHTML = `<tr class="tx-msg"><td colspan="5" class="p-6 text-center text-slate-400">${pesan}</td></tr>`;
  } else if (currentSortType !== "default" && currentSortOrder !== "default") {
    // Sort global aktif (klik header Tanggal / Harga)
    filtered.forEach((item) => {
      totalHarga += item.harga;
      tabelPengeluaran.appendChild(buatBaris(item));
    });
  } else {
    // Default: kelompokkan per tanggal
    const grup = new Map();
    filtered.forEach((item) => {
      totalHarga += item.harga;
      if (!grup.has(item.tanggal)) grup.set(item.tanggal, []);
      grup.get(item.tanggal).push(item);
    });

    grup.forEach((items, tanggal) => {
      const subTotal = items.reduce((sum, it) => sum + it.harga, 0);
      const headerTr = document.createElement("tr");
      headerTr.className = "tx-date-row";
      headerTr.innerHTML = `
        <td colspan="5" class="date-head bg-slate-200/80 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200">
          <span><i class="fa-regular fa-calendar-days mr-1.5 text-brand-500"></i>${formatTanggalReadable(tanggal)}</span>
          <span class="whitespace-nowrap">${jumlahBarangUnik(items)} item, ${formatHargaK(subTotal)}</span>
        </td>
      `;
      // Tiap tanggal dibungkus satu grup: header tanggal menempel selama grupnya terlihat,
      // lalu digantikan header tanggal berikutnya saat grup selanjutnya mencapai posisi itu.
      const grupEl = document.createElement("div");
      grupEl.className = "tx-group";
      grupEl.appendChild(headerTr);
      items.forEach((item) => grupEl.appendChild(buatBaris(item)));
      tabelPengeluaran.appendChild(grupEl);
    });
  }

  totalHargaTampil.textContent = `Rp ${totalHarga.toLocaleString("id-ID")}`;
  const totalHeaderValue = document.getElementById("totalHeaderValue");
  if (totalHeaderValue) totalHeaderValue.textContent = `Rp ${totalHarga.toLocaleString("id-ID")}`;
  itemCount.textContent = `${jumlahBarangUnik(filtered)} item`;
  perbaruiBanding();
  perbaruiAnggaran();
}

btnResetFilter.addEventListener("click", () => {
  filterHari.value = "";
  applyFilterHariRange();
  searchTx.value = "";
  searchQuery = "";

  selLok.clear();
  selKat.clear();
  selBarang.clear();
  filterBerubah = false;
  perbaruiLabelFilter();

  // Reset status sort global
  currentSortType = "default";
  currentSortOrder = "default";
  sortTanggalIcon.className = "fa-solid fa-sort text-[10px] text-slate-400";
  sortHargaIcon.className = "fa-solid fa-sort text-[10px] text-slate-400";

  closeAllDropdowns();
  updateFilterOptions();
  renderTabel();
  scrollKeAtas();
});

let currentSortOrder = "default"; // "default" (sesuai tanggal/default), "asc" (terendah ke tertinggi), "desc" (tertinggi ke terendah)
let currentSortType = "default";
btnSortTanggal.addEventListener("click", () => {
  // Reset ikon harga
  sortHargaIcon.className = "fa-solid fa-sort text-[10px] text-slate-400";

  if (currentSortType !== "tanggal" || currentSortOrder === "default") {
    currentSortType = "tanggal";
    currentSortOrder = "desc"; // Default klik pertama: Terbaru ke terlama
    sortTanggalIcon.className =
      "fa-solid fa-sort-down text-[11px] text-brand-500";
  } else if (currentSortOrder === "desc") {
    currentSortOrder = "asc"; // Klik kedua: Terlama ke terbaru
    sortTanggalIcon.className =
      "fa-solid fa-sort-up text-[11px] text-brand-500";
  } else {
    currentSortType = "default";
    currentSortOrder = "default";
    sortTanggalIcon.className = "fa-solid fa-sort text-[10px] text-slate-400";
  }
  renderTabel();
});

// Event Listener Sort Harga (Global)
btnSortHarga.addEventListener("click", () => {
  // Reset ikon tanggal
  sortTanggalIcon.className = "fa-solid fa-sort text-[10px] text-slate-400";

  if (currentSortType !== "harga" || currentSortOrder === "default") {
    currentSortType = "harga";
    currentSortOrder = "asc"; // Default klik pertama: Termurah ke termahal
    sortHargaIcon.className = "fa-solid fa-sort-up text-[11px] text-brand-500";
  } else if (currentSortOrder === "asc") {
    currentSortOrder = "desc"; // Klik kedua: Termahal ke termurah
    sortHargaIcon.className =
      "fa-solid fa-sort-down text-[11px] text-brand-500";
  } else {
    currentSortType = "default";
    currentSortOrder = "default";
    sortHargaIcon.className = "fa-solid fa-sort text-[10px] text-slate-400";
  }
  renderTabel();
});

// Fungsi untuk menangani klik pada baris tabel (Edit / Hapus) - satu pendengar untuk semua baris
let suppressClickUntil = 0;

function setupTableClickHandlers() {
  tabelPengeluaran.addEventListener("click", (e) => {
    if (Date.now() < suppressClickUntil) return;
    const row = e.target.closest("tr[data-id]");
    if (!row) return;
    const item = listTransaksi.find((t) => t.id === row.getAttribute("data-id"));
    if (!item) return;

    Swal.fire({
      title: "Kelola Transaksi",
      html: `
        <div class="text-left text-xs space-y-1 mb-2 text-slate-600 dark:text-slate-300">
          <p><b>Barang:</b> ${esc(item.namaBarang)}</p>
          <p><b>Kategori:</b> ${esc(item.kategori)}</p>
          <p><b>Harga:</b> ${formatRp(item.harga)}</p>
          <p><b>Tanggal:</b> ${esc(item.tanggal)}</p>
          <p><b>Catatan:</b> ${esc(getCatatan(item))}</p>
          <p><b>Lokasi:</b> ${esc(item.lokasi || "-")}</p>
        </div>
      `,
      showDenyButton: true,
      showCancelButton: true,
      confirmButtonText: '<i class="fa-solid fa-pen-to-square"></i> Edit',
      denyButtonText: '<i class="fa-solid fa-trash"></i> Hapus',
      cancelButtonText: `<i class="fa-solid fa-filter"></i> Filter <span class="capitalize">${esc(item.namaBarang)}</span>`,
      confirmButtonColor: "#3b82f6",
      denyButtonColor: "#ef4444",
      cancelButtonColor: "#f97316",
      customClass: { popup: "rounded-3xl dark:bg-slate-900 dark:text-slate-100" },
    }).then((result) => {
      if (result.isConfirmed) {
        bukaFormEdit(item);
      } else if (result.isDenied) {
        hapusTransaksi(item.id, { konfirmasi: false });
      } else if (result.dismiss === Swal.DismissReason.cancel) {
        // ketuk di luar pop up tetap hanya menutup, tanpa memfilter
        filterSatuBarang(item.namaBarang);
      }
    });
  });

  setupSwipeHapus();
}

// Geser baris ke kiri untuk menghapus (ada tombol "Urungkan" setelahnya)
function setupSwipeHapus() {
  const AMBANG = 90;
  let swipe = null;

  const reset = () => {
    if (swipe) {
      swipe.tr.style.transform = "";
      swipe.tr.classList.remove("swiping", "swipe-armed");
    }
    swipe = null;
  };

  tabelPengeluaran.addEventListener(
    "touchstart",
    (e) => {
      const tr = e.target.closest("tr[data-id]");
      if (!tr || e.touches.length !== 1) return;
      swipe = { tr, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, aktif: false };
    },
    { passive: true },
  );

  tabelPengeluaran.addEventListener(
    "touchmove",
    (e) => {
      if (!swipe) return;
      const dx = e.touches[0].clientX - swipe.x;
      const dy = e.touches[0].clientY - swipe.y;
      if (!swipe.aktif) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          swipe = null; // gerakan vertikal = scroll biasa
          return;
        }
        if (dx < -10 && Math.abs(dx) > Math.abs(dy)) {
          swipe.aktif = true;
          swipe.tr.classList.add("swiping");
        } else {
          return;
        }
      }
      swipe.dx = Math.min(0, dx);
      swipe.tr.style.transform = `translateX(${swipe.dx}px)`;
      swipe.tr.classList.toggle("swipe-armed", swipe.dx < -AMBANG);
    },
    { passive: true },
  );

  tabelPengeluaran.addEventListener("touchend", () => {
    if (!swipe) return;
    const { tr, aktif, dx } = swipe;
    const id = tr.getAttribute("data-id");
    const terpicu = aktif && dx < -AMBANG;
    if (aktif) suppressClickUntil = Date.now() + 400;
    reset();
    if (terpicu) hapusTransaksi(id, { konfirmasi: false });
  });

  tabelPengeluaran.addEventListener("touchcancel", reset);
}

async function hapusTransaksi(id, { konfirmasi = true } = {}) {
  const item = listTransaksi.find((t) => t.id === id);
  if (!item) return;

  if (konfirmasi) {
    const confirmHapus = await Swal.fire({
      title: "Hapus Transaksi?",
      html: `
        <div class="text-left text-xs space-y-1.5 my-3 p-3 bg-slate-100 dark:bg-slate-800/80 rounded-xl text-slate-600 dark:text-slate-300">
          <p><b>Tanggal:</b> ${esc(item.tanggal)}</p>
          <p><b>Nama Barang:</b> <span class="capitalize">${esc(item.namaBarang)}</span></p>
          <p><b>Kategori:</b> ${esc(item.kategori)}</p>
          <p><b>Harga:</b> ${formatRp(item.harga)}</p>
          <p><b>Catatan:</b> ${esc(getCatatan(item))}</p>
          <p><b>Lokasi:</b> ${esc(item.lokasi || "-")}</p>
        </div>
      `,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Ya, Hapus",
      cancelButtonText: "Batal",
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      customClass: { popup: "rounded-3xl dark:bg-slate-900 dark:text-slate-100" },
    });
    if (!confirmHapus.isConfirmed) return;
  }

  const salinan = { ...item };
  delete salinan.id;

  deleteDoc(doc(db, "pengeluaran", id)).catch((error) => {
    console.error("Gagal menghapus:", error);
    toast("Gagal menghapus transaksi.", "error");
  });

  showSnackbar(`${item.namaBarang} dihapus.`, {
    label: "Urungkan",
    duration: 6000,
    onClick: () => {
      setDoc(doc(db, "pengeluaran", id), salinan).catch((error) => {
        console.error("Gagal mengurungkan:", error);
        toast("Gagal mengembalikan transaksi.", "error");
      });
    },
  });
}

async function bukaFormEdit(item) {
  const now = new Date();
  const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const { value: formValues } = await Swal.fire({
    title: "Edit Transaksi",
    html: `
      <div class="text-left space-y-3 text-xs">
        <!-- Tanggal -->
        <div>
          <label class="block font-medium mb-1 text-slate-500 dark:text-slate-400">Tanggal</label>
          <input type="date" id="swalEditTanggal" max="${todayLocal}" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500" value="${item.tanggal}">
        </div>

        <!-- Nama Barang dengan Dropdown & Pencarian -->
        <div class="relative">
          <label class="block font-medium mb-1 text-slate-500 dark:text-slate-400">Nama Barang</label>
          <div id="swalDropdownTrigger" class="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs flex justify-between items-center cursor-pointer select-none">
            <span id="swalSelectedBarang" class="capitalize font-medium text-slate-800 dark:text-slate-100">${esc(item.namaBarang)}</span>
            <i id="swalChevronBarang" class="fa-solid fa-chevron-down text-[10px] text-slate-400 transition-transform duration-200"></i>
          </div>
          <input type="hidden" id="swalEditBarang" value="${esc(item.namaBarang)}">
          
          <div id="swalDropdownPanel" class="sheet-panel hidden absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 p-2 space-y-2 backdrop-blur-md">
            <div class="relative px-1 pt-1">
              <i class="fa-solid fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
              <input type="text" id="swalSearchBarang" placeholder="Cari atau ketik barang baru..." class="w-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 rounded-xl pl-9 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-800 dark:text-slate-100">
            </div>
            <div id="swalBarangListContainer" class="max-h-40 overflow-y-auto space-y-1 py-1 px-1 text-left"></div>
          </div>
        </div>

        <!-- Kategori dengan Dropdown & Pencarian -->
        <div class="relative">
          <label class="block font-medium mb-1 text-slate-500 dark:text-slate-400">Kategori</label>
          <div id="swalKatTrigger" class="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs flex justify-between items-center cursor-pointer select-none">
            <span id="swalSelectedKat" class="font-medium text-slate-800 dark:text-slate-100">${esc(item.kategori)}</span>
            <i id="swalChevronKat" class="fa-solid fa-chevron-down text-[10px] text-slate-400 transition-transform duration-200"></i>
          </div>
          <input type="hidden" id="swalEditKategori" value="${esc(item.kategori)}">

          <div id="swalKatPanel" class="sheet-panel hidden absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl z-50 p-2 space-y-2 backdrop-blur-md">
            <div class="relative px-1 pt-1">
              <i class="fa-solid fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400"></i>
              <input type="text" id="swalSearchKat" placeholder="Cari kategori..." class="w-full bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 rounded-xl pl-9 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-800 dark:text-slate-100">
            </div>
            <div id="swalKatListContainer" class="max-h-40 overflow-y-auto space-y-1 py-1 px-1 text-left"></div>
          </div>
        </div>

        <!-- Harga dengan Tombol 000 -->
        <div>
          <label class="block font-medium mb-1 text-slate-500 dark:text-slate-400">Harga (Rp)</label>
          <div class="flex gap-2">
            <input type="number" inputmode="numeric" id="swalEditHarga" min="0" class="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500" value="${item.harga}">
            <button type="button" id="swalBtnThousand" class="bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 font-bold px-3.5 rounded-xl text-xs transition active:scale-95 text-slate-700 dark:text-slate-200">000</button>
          </div>
        </div>

        <!-- Catatan -->
        <div>
          <label class="block font-medium mb-1 text-slate-500 dark:text-slate-400">Catatan (opsional)</label>
          <input type="text" id="swalEditCatatan" maxlength="200" autocomplete="off" placeholder="Mis. beli di warung dekat kantor" value="${getCatatan(item) === "-" ? "" : esc(getCatatan(item))}" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500">
        </div>
        <div>
          <label class="block font-medium mb-1 text-slate-500 dark:text-slate-400">Lokasi (opsional)</label>
          <input type="text" id="swalEditLokasi" maxlength="100" autocomplete="off" value="${esc(item.lokasi || "")}" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500">
        </div>
      </div>
    `,
    focusConfirm: false,
    showCancelButton: true,
    confirmButtonText: "Simpan Perubahan",
    cancelButtonText: "Batal",
    confirmButtonColor: "#3b82f6",
    cancelButtonColor: "#64748b",
    customClass: { popup: "rounded-3xl dark:bg-slate-900 dark:text-slate-100" },
    didOpen: () => {
      cekGps();
      pasangSaranLokasi(document.getElementById("swalEditLokasi"));

      // Logic Dropdown Barang di dalam Modal SweetAlert2
      const trigBarang = document.getElementById("swalDropdownTrigger");
      const panelBarang = document.getElementById("swalDropdownPanel");
      const chevBarang = document.getElementById("swalChevronBarang");
      const inpBarang = document.getElementById("swalEditBarang");
      const txtBarang = document.getElementById("swalSelectedBarang");
      const searchB = document.getElementById("swalSearchBarang");
      const listContB = document.getElementById("swalBarangListContainer");

      // Logic Dropdown Kategori di dalam Modal SweetAlert2
      const trigKat = document.getElementById("swalKatTrigger");
      const panelKat = document.getElementById("swalKatPanel");
      const chevKat = document.getElementById("swalChevronKat");
      const inpKat = document.getElementById("swalEditKategori");
      const txtKat = document.getElementById("swalSelectedKat");
      const searchK = document.getElementById("swalSearchKat");
      const listContK = document.getElementById("swalKatListContainer");

      // Tombol 000
      const btn000 = document.getElementById("swalBtnThousand");
      const inputHrg = document.getElementById("swalEditHarga");

      btn000.addEventListener("click", () => {
        let val = parseInt(inputHrg.value) || 0;
        inputHrg.value = val === 0 ? 1000 : val * 1000;
      });

      function renderSwalBarang(filter = "") {
        listContB.innerHTML = "";
        const fLower = filter.toLowerCase();
        let hasRes = false;

        for (const [kat, barangs] of Object.entries(masterBarang)) {
          barangs.forEach((b) => {
            if (b.toLowerCase().includes(fLower)) {
              hasRes = true;
              const div = document.createElement("div");
              div.className = "px-3 py-1.5 text-xs rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex justify-between items-center transition text-slate-700 dark:text-slate-200";
              div.innerHTML = `<span class="capitalize font-medium">${esc(b)}</span><span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400">${esc(kat)}</span>`;
              div.addEventListener("click", () => {
                inpBarang.value = b;
                txtBarang.textContent = b;
                panelBarang.classList.add("hidden");
                chevBarang.classList.remove("rotate-180");
              });
              listContB.appendChild(div);
            }
          });
        }

        if (filter !== "") {
          const manualDiv = document.createElement("div");
          manualDiv.className = "px-3 py-2 text-xs rounded-xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 cursor-pointer flex items-center justify-between font-medium border border-brand-200 dark:border-brand-900";
          manualDiv.innerHTML = `<span>Tambah "${esc(filter)}"</span><i class="fa-solid fa-plus"></i>`;
          manualDiv.addEventListener("click", () => {
            inpBarang.value = filter;
            txtBarang.textContent = filter;
            panelBarang.classList.add("hidden");
            chevBarang.classList.remove("rotate-180");
          });
          listContB.prepend(manualDiv);
        }
      }

      function renderSwalKat(filter = "") {
        listContK.innerHTML = "";
        const fLower = filter.toLowerCase();
        let hasRes = false;

        daftarKategori.forEach((k) => {
          if (k.toLowerCase().includes(fLower)) {
            hasRes = true;
            const div = document.createElement("div");
            div.className = "px-3 py-1.5 text-xs rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer font-medium text-slate-700 dark:text-slate-200 transition";
            div.textContent = k;
            div.addEventListener("click", () => {
              inpKat.value = k;
              txtKat.textContent = k;
              panelKat.classList.add("hidden");
              chevKat.classList.remove("rotate-180");
            });
            listContK.appendChild(div);
          }
        });

        if (filter !== "") {
          const manualDiv = document.createElement("div");
          manualDiv.className = "px-3 py-2 text-xs rounded-xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 cursor-pointer flex items-center justify-between font-medium border border-brand-200 dark:border-brand-900";
          manualDiv.innerHTML = `<span>Tambah "${esc(filter)}"</span><i class="fa-solid fa-plus"></i>`;
          manualDiv.addEventListener("click", () => {
            if (!daftarKategori.includes(filter)) daftarKategori.push(filter);
            inpKat.value = filter;
            txtKat.textContent = filter;
            panelKat.classList.add("hidden");
            chevKat.classList.remove("rotate-180");
          });
          listContK.prepend(manualDiv);
        }
      }

      trigBarang.addEventListener("click", (e) => {
        e.stopPropagation();
        panelKat.classList.add("hidden");
        const isOpen = !panelBarang.classList.contains("hidden");
        panelBarang.classList.toggle("hidden", isOpen);
        chevBarang.classList.toggle("rotate-180", !isOpen);
        if (!isOpen) { searchB.value = ""; renderSwalBarang(""); searchB.focus(); }
      });

      searchB.addEventListener("input", (e) => renderSwalBarang(e.target.value.trim()));

      trigKat.addEventListener("click", (e) => {
        e.stopPropagation();
        panelBarang.classList.add("hidden");
        const isOpen = !panelKat.classList.contains("hidden");
        panelKat.classList.toggle("hidden", isOpen);
        chevKat.classList.toggle("rotate-180", !isOpen);
        if (!isOpen) { searchK.value = ""; renderSwalKat(""); searchK.focus(); }
      });

      searchK.addEventListener("input", (e) => renderSwalKat(e.target.value.trim()));

      document.addEventListener("click", () => {
        panelBarang.classList.add("hidden");
        panelKat.classList.add("hidden");
        chevBarang.classList.remove("rotate-180");
        chevKat.classList.remove("rotate-180");
      });
    },
    preConfirm: () => {
      return {
        tanggal: document.getElementById("swalEditTanggal").value,
        namaBarang: document.getElementById("swalEditBarang").value.trim(),
        kategori: document.getElementById("swalEditKategori").value.trim(),
        harga: parseFloat(document.getElementById("swalEditHarga").value) || 0,
        catatan: document.getElementById("swalEditCatatan").value.trim() || "-",
        lokasi: document.getElementById("swalEditLokasi").value.trim(),
      };
    },
  });

  if (formValues) {
    if (!formValues.namaBarang || !formValues.kategori || formValues.harga <= 0) {
      Swal.fire("Peringatan", "Semua kolom harus diisi dengan benar!", "warning");
      return;
    }

    if (!daftarKategori.some((k) => k.toLowerCase() === formValues.kategori.toLowerCase())) {
      daftarKategori.push(formValues.kategori);
    }

    updateDoc(doc(db, "pengeluaran", item.id), {
      tanggal: formValues.tanggal,
      namaBarang: formValues.namaBarang,
      kategori: formValues.kategori,
      harga: formValues.harga,
      catatan: formValues.catatan,
      ...((formValues.lokasi || item.lokasi) && { lokasi: formValues.lokasi }),
    }).catch((error) => {
      console.error("Gagal memperbarui:", error);
      toast("Gagal menyimpan perubahan.", "error");
    });
    toast("Perubahan disimpan.");
  }
}

// ==========================================
// 6. EXPORT TO CSV (SESUAI TAMPILAN TABEL AKTIF)
// ==========================================

// Mengambil data transaksi yang sedang aktif tampil di tabel (termasuk bulan, filter & sort)
function getActiveTableData() {
  return urutkanTransaksi(listTransaksi.filter(lolosFilter));
}

// Helper untuk membuat nama file CSV yang deskriptif sesuai filter aktif
function generateCsvFilename() {
  const parts = ["pengeluaran", activeMonth];

  if (filterHari.value) {
    parts.push(filterHari.value);
  }

  // Satu/dua pilihan: nama disebut semua; lebih dari itu cukup jumlahnya agar nama file tidak kepanjangan
  const slug = (s) => String(s).toLowerCase().replace(/\s+/g, "-");
  const gabung = (set, kata) => (set.size <= 2 ? [...set].map(slug).join("+") : `${set.size}-${kata}`);
  if (selLok.size) parts.push(gabung(selLok, "lokasi"));
  if (selKat.size) parts.push(gabung(selKat, "kategori"));
  if (selBarang.size) parts.push(gabung(selBarang, "barang"));

  return `${parts.join("_")}.csv`;
}

// Helper untuk escape nilai sel CSV agar aman jika mengandung koma atau tanda kutip
function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// Event Listener Tombol Export CSV dengan Konfirmasi SweetAlert2
btnExportCsv.addEventListener("click", async () => {
  const activeData = getActiveTableData();

  if (activeData.length === 0) {
    Swal.fire({
      icon: "info",
      title: "Data Kosong",
      text: "Tidak ada transaksi pada tampilan tabel saat ini untuk di-export.",
      confirmButtonColor: "#3b82f6",
      customClass: { popup: "rounded-3xl dark:bg-slate-900 dark:text-slate-100" },
    });
    return;
  }

  const totalNominal = activeData.reduce((sum, item) => sum + item.harga, 0);
  const fileName = generateCsvFilename();

  // Rangkuman filter aktif untuk ditampilkan di konfirmasi
  const filterInfo = [];
  if (filterHari.value) filterInfo.push(`Tanggal: <b>${formatTanggalShort(filterHari.value)}</b>`);
  if (selLok.size) filterInfo.push(`Lokasi: <b>${[...selLok].map(esc).join(", ")}</b>`);
  if (selKat.size) filterInfo.push(`Kategori: <b>${[...selKat].map(esc).join(", ")}</b>`);
  if (selBarang.size) filterInfo.push(`Barang: <b>${[...selBarang].map(esc).join(", ")}</b>`);
  if (searchQuery) filterInfo.push(`Cari: <b>${esc(searchQuery)}</b>`);

  const filterBadgeHtml =
    filterInfo.length > 0
      ? `<p class="pt-1 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400">Filter aktif: ${filterInfo.join(" • ")}</p>`
      : `<p class="pt-1 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400">Filter: Semua transaksi pada bulan terpilih</p>`;

  const confirmExport = await Swal.fire({
    title: "Export ke CSV?",
    html: `
      <div class="text-left text-xs space-y-1.5 my-3 p-3 bg-slate-100 dark:bg-slate-800/80 rounded-xl text-slate-600 dark:text-slate-300">
        <p><b>Jumlah Baris:</b> ${activeData.length} transaksi</p>
        <p><b>Total Nominal:</b> Rp ${totalNominal.toLocaleString("id-ID")}</p>
        <p><b>Nama File:</b> <span class="font-mono text-[11px] text-brand-600 dark:text-brand-400">${fileName}</span></p>
        ${filterBadgeHtml}
      </div>
    `,
    icon: "question",
    showCancelButton: true,
    confirmButtonText: '<i class="fa-solid fa-download mr-1"></i> Download CSV',
    cancelButtonText: "Batal",
    confirmButtonColor: "#10b981",
    cancelButtonColor: "#64748b",
    customClass: { popup: "rounded-3xl dark:bg-slate-900 dark:text-slate-100" },
  });

  if (confirmExport.isConfirmed) {
    // Sesuaikan header dengan urutan kolom A s.d. G
    const headers = [
      "item",
      "amount",
      "date (dd/mm/yyyy)",
      "category_title",
      "category_type",
      "subcategory_title",
      "note",
    ];

    const rows = activeData.map((item) => [
      item.namaBarang.charAt(0).toUpperCase() + item.namaBarang.slice(1), // A: item
      item.harga,                                                         // B: amount
      formatTanggalDDMMYYYY(item.tanggal),                                // C: date (dd/mm/yyyy)
      item.kategori,                                                      // D: category_title
      "Expense",                                                          // E: category_type
      "",                                                                 // F: subcategory_title
      getCatatan(item) === "-" ? "" : getCatatan(item),                                                                 // G: note
    ]);

    const csvContent = [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((r) => r.map(escapeCsvCell).join(",")),
    ].join("\r\n");

    if (window.SakuWidget) {
      window.SakuWidget.simpanCsv(fileName, "\uFEFF" + csvContent); // di dalam APK
    } else {
    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    }

    Swal.fire({
      icon: "success",
      title: "Berhasil Diunduh!",
      text: `File ${fileName} siap diimpor.`,
      timer: 1600,
      showConfirmButton: false,
      customClass: { popup: "rounded-3xl dark:bg-slate-900 dark:text-slate-100" },
    });
  }
});


// ==========================================
// 7. FITUR TAMBAHAN: BULAN, RINGKASAN, ANGGARAN, FAVORIT, FORM SHEET
// ==========================================

// Rentang pilihan tanggal di filter hari mengikuti bulan aktif
function applyFilterHariRange() {
  const r = getRentangBulan(activeMonth);
  filterHari.min = r.min;
  filterHari.max = r.max;
}

function updateMonthUI() {
  monthLabel.textContent = parseLocalDate(`${activeMonth}-01`).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });
  btnNextMonth.disabled = activeMonth >= getBulanIni();
  applyFilterHariRange();
}

function setActiveMonth(ym) {
  if (ym > getBulanIni()) return;
  activeMonth = ym;
  btnResetFilter.click(); // kosongkan filter bulan sebelumnya + render ulang tabel
  updateMonthUI();
  renderRingkasan();
}

// Anggaran bulanan disimpan di perangkat ini (localStorage)
const BUDGET_KEY = "sakutrack_budget";
function getBudget() {
  try {
    return Number(localStorage.getItem(BUDGET_KEY)) || 0;
  } catch {
    return 0;
  }
}
function setBudget(n) {
  try {
    if (n > 0) localStorage.setItem(BUDGET_KEY, String(n));
    else localStorage.removeItem(BUDGET_KEY);
  } catch {
    /* penyimpanan tidak tersedia */
  }
}

async function bukaFormAnggaran() {
  const sekarang = getBudget();
  const res = await Swal.fire({
    title: "Anggaran bulanan",
    text: "Batas pengeluaran per bulan. Disimpan di perangkat ini.",
    input: "text",
    inputValue: sekarang ? sekarang.toLocaleString("id-ID") : "",
    inputPlaceholder: "Contoh: 3.000.000",
    inputAttributes: { inputmode: "numeric", autocomplete: "off" },
    showCancelButton: true,
    showDenyButton: sekarang > 0,
    confirmButtonText: "Simpan",
    denyButtonText: "Hapus anggaran",
    cancelButtonText: "Batal",
    confirmButtonColor: "#3b82f6",
    denyButtonColor: "#ef4444",
    cancelButtonColor: "#64748b",
    customClass: { popup: "rounded-3xl dark:bg-slate-900 dark:text-slate-100" },
    preConfirm: (v) => {
      const n = Number(String(v).replace(/\D/g, ""));
      if (n <= 0) {
        Swal.showValidationMessage("Isi nominal lebih dari 0.");
        return false;
      }
      return n;
    },
  });
  if (res.isConfirmed) setBudget(res.value);
  else if (res.isDenied) setBudget(0);
  else return;
  renderRingkasan();
}

// Ringkasan bulan aktif (tidak terpengaruh filter tabel)
function renderRingkasan() {
  const bulanData = listTransaksi.filter((t) => t.tanggal && t.tanggal.startsWith(activeMonth));
  const total = bulanData.reduce((s, t) => s + (t.harga || 0), 0);
  const isNow = activeMonth === getBulanIni();
  const hariBerjalan = isNow ? new Date().getDate() : jumlahHari(activeMonth);
  const sisaHari = isNow ? jumlahHari(activeMonth) - hariBerjalan + 1 : 0; // termasuk hari ini (belanjanya belum selesai)

  // Jumlah hari untuk rata-rata & perbandingan: hari ini hanya dihitung jika sudah ada transaksinya.
  // Kalau belum, pembagi berhenti di kemarin supaya rata-rata tidak "ditarik turun" oleh hari yang belum tercatat.
  let hariDihitung = jumlahHari(activeMonth);
  if (isNow) {
    const adaHariIni = bulanData.some((t) => t.tanggal === toYMD(new Date()));
    hariDihitung = adaHariIni ? hariBerjalan : Math.max(hariBerjalan - 1, 1);
  }

  // Anggaran
  const budget = getBudget();
  if (budget > 0) {
    const pct = (total / budget) * 100;
    budgetBar.style.width = `${Math.min(pct, 100)}%`;
    budgetBar.style.background = pct >= 100 ? "#ef4444" : pct >= 75 ? "#f59e0b" : "#10b981";
    let teks = `${formatRingkas(total)} dari ${formatRingkas(budget)} (${Math.round(pct)}%). `;
    if (total > budget) teks += `Lewat ${formatRingkas(total - budget)}.`;
    else if (isNow && sisaHari > 0)
      teks += `Sisa ${formatRingkas(budget - total)}, sekitar ${formatRingkas((budget - total) / sisaHari)} per hari.`;
    else teks += `Sisa ${formatRingkas(budget - total)}.`;
    budgetText.textContent = teks;
  } else {
    budgetBar.style.width = "0%";
    budgetText.textContent = 'Belum ada anggaran. Ketuk "Atur" untuk menetapkan batas bulanan.';
  }

  // Rata-rata per hari
  statAvg.textContent = bulanData.length ? formatRingkas(total / hariDihitung) : "-";

  // Kategori terbesar
  const perKat = {};
  bulanData.forEach((t) => {
    const k = t.kategori || "Lainnya";
    perKat[k] = (perKat[k] || 0) + (t.harga || 0);
  });
  const top = Object.entries(perKat).sort((a, b) => b[1] - a[1])[0];
  statTopKat.textContent = top ? `${top[0]} ${Math.round((top[1] / total) * 100)}%` : "-";
  statTopKat.title = top ? `${top[0]}: ${formatRp(top[1])}` : "";

  // Dibanding bulan lalu (bulan berjalan dibandingkan sampai tanggal yang sama)
  const prev = geserBulan(activeMonth, -1);
  const batasHari = isNow ? hariDihitung : 31;
  const prevTotal = listTransaksi
    .filter((t) => t.tanggal && t.tanggal.startsWith(prev) && Number(t.tanggal.slice(8, 10)) <= batasHari)
    .reduce((s, t) => s + (t.harga || 0), 0);
  statDeltaLabel.textContent = isNow ? `vs bulan lalu (s/d tgl ${hariDihitung})` : "vs bulan lalu";
  statDelta.className = "stat-val";
  if (prevTotal > 0 && total > 0) {
    const d = ((total - prevTotal) / prevTotal) * 100;
    const arah = d > 0 ? "up" : d < 0 ? "down" : "right";
    statDelta.innerHTML = `<i class="fa-solid fa-arrow-${arah} text-[10px]"></i> ${Math.abs(Math.round(d))}%`;
    if (d > 0) statDelta.classList.add("text-rose-500");
    else if (d < 0) statDelta.classList.add("text-emerald-500");
  } else {
    statDelta.textContent = "-";
  }
}

// Chip "Cepat isi" (grid 2 kolom, maks. 6): barang yang paling sering dibeli dalam 120 hari terakhir
function renderFavorit() {
  const batas = new Date();
  batas.setDate(batas.getDate() - 120);
  const batasStr = toYMD(batas);
  const peta = new Map();

  listTransaksi.forEach((t) => {
    if (!t.namaBarang || !t.tanggal || t.tanggal < batasStr) return;
    const key = t.namaBarang.toLowerCase();
    const cur = peta.get(key) || { nama: t.namaBarang, kategori: t.kategori || "Lainnya", harga: t.harga, tanggal: t.tanggal, n: 0 };
    cur.n++;
    if (t.tanggal >= cur.tanggal) {
      cur.tanggal = t.tanggal;
      cur.harga = t.harga;
      cur.kategori = t.kategori || cur.kategori;
    }
    peta.set(key, cur);
  });

  const daftar = [...peta.values()]
    .sort((a, b) => b.n - a.n || b.tanggal.localeCompare(a.tanggal))
    .slice(0, 6);

  favWrap.classList.toggle("hidden", daftar.length === 0);
  favContainer.innerHTML = "";
  daftar.forEach((f) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fav-chip";
    btn.innerHTML = `<span class="fav-name">${esc(f.nama)}</span><span class="fav-price">${formatBadge(f.harga)}</span>`;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      selectBarang(f.nama, f.kategori);
      hargaOtomatis = 0;
      catatanOtomatis = "";
      setHargaValue(0);
      catatanInput.value = "";
      isiHargaTerakhir(f.nama); // isi dari transaksi terakhir bila tersedia
      fokusSetelahPilihBarang();
    });
    favContainer.appendChild(btn);
  });
}

// Form tambah transaksi sebagai lembar yang naik dari bawah
function openFormSheet() {
  jumlahTambahSesi = 0;
  formSection.classList.add("open");
  formBackdrop.classList.remove("hidden");
  document.body.classList.add("no-scroll");
  isiLokasi();
}

function closeFormSheet() {
  closeAllDropdowns();
  formSection.classList.remove("open");
  formBackdrop.classList.add("hidden");
  document.body.classList.remove("no-scroll");
}

// Kirim total hari ini & bulan ini ke widget Android (hanya ada di dalam APK)
function kirimKeWidget() {
  if (!window.SakuWidget) return;
  const d = new Date();
  if (window.SakuWidget.kirimData) {
    const awal = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    const batas = `${awal.getFullYear()}-${String(awal.getMonth() + 1).padStart(2, "0")}-01`;
    const harian = {};
    listTransaksi.forEach((t) => {
      if (t.tanggal >= batas) harian[t.tanggal] = (harian[t.tanggal] || 0) + (Number(t.harga) || 0);
    });
    window.SakuWidget.kirimData(JSON.stringify(harian));
    return;
  }
  const hariIni = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const bulanIni = hariIni.slice(0, 7);
  let hari = 0;
  let bulan = 0;
  listTransaksi.forEach((t) => {
    const harga = Number(t.harga) || 0;
    if (t.tanggal === hariIni) hari += harga;
    if (String(t.tanggal).startsWith(bulanIni)) bulan += harga;
  });
  window.SakuWidget.update(hariIni, `Rp ${hari.toLocaleString("id-ID")}`, `Rp ${bulan.toLocaleString("id-ID")}`);
}

function updateNetBadge() {
  netBadge.classList.toggle("hidden", navigator.onLine);
}

// Satu tombol gulir: gulir ke bawah sedikit = panah ke bawah, gulir ke atas sedikit = panah ke atas
function setupKembaliKeAtas() {
  const tombol = document.getElementById("btnTop");
  const ikon = tombol.querySelector("i");
  const AMBANG_GERAK = 6; // abaikan gerakan lebih kecil dari ini (getaran jari)
  let yTerakhir = window.scrollY;
  let keBawah = false;
  let menunggu = false;

  const atur = (arahBawah) => {
    keBawah = arahBawah;
    ikon.className = `fa-solid ${arahBawah ? "fa-arrow-down" : "fa-arrow-up"}`;
    const label = arahBawah ? "Ke paling bawah" : "Kembali ke atas";
    tombol.setAttribute("aria-label", label);
    tombol.title = label;
  };

  const proses = () => {
    menunggu = false;
    const y = window.scrollY;
    const maks = document.documentElement.scrollHeight - window.innerHeight;
    const selisih = y - yTerakhir;
    if (y < 10) {
      tombol.classList.remove("show"); // di puncak halaman tombol disembunyikan
    } else if (y >= maks - 10) {
      atur(false); // sudah mentok bawah: hanya bisa ke atas
      tombol.classList.add("show");
    } else if (Math.abs(selisih) >= AMBANG_GERAK) {
      atur(selisih > 0);
      tombol.classList.add("show");
    } else {
      return; // gerakan kecil dikumpulkan sampai cukup besar
    }
    yTerakhir = y;
  };

  window.addEventListener(
    "scroll",
    () => {
      if (!menunggu) {
        menunggu = true;
        requestAnimationFrame(proses);
      }
    },
    { passive: true },
  );

  tombol.addEventListener("click", () => {
    const kurangiGerak = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({
      top: keBawah ? document.documentElement.scrollHeight : 0,
      behavior: kurangiGerak ? "auto" : "smooth",
    });
  });
}

function setupAppExtras() {
  // Tinggi bar filter dipakai agar judul kolom tabel menempel tepat di bawahnya saat menggulir
  const filterBar = document.getElementById("filterBar");
  const headTabel = document.querySelector(".tx-table thead");
  const setTinggiFilter = () => {
    const tFilter = filterBar.offsetHeight;
    const tHead = headTabel ? headTabel.offsetHeight : 0;
    document.documentElement.style.setProperty("--filter-h", `${tFilter}px`);
    // posisi menempel header tanggal = di bawah bar filter + judul kolom
    document.documentElement.style.setProperty("--sticky-tanggal", `${tFilter + tHead}px`);
  };
  setTinggiFilter();
  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(setTinggiFilter);
    ro.observe(filterBar);
    if (headTabel) ro.observe(headTabel);
  }
  window.addEventListener("resize", setTinggiFilter);

  setupKembaliKeAtas();

  // Status koneksi
  updateNetBadge();
  window.addEventListener("online", updateNetBadge);
  window.addEventListener("offline", updateNetBadge);

  // Navigasi bulan
  updateMonthUI();
  btnPrevMonth.addEventListener("click", () => setActiveMonth(geserBulan(activeMonth, -1)));
  btnNextMonth.addEventListener("click", () => setActiveMonth(geserBulan(activeMonth, 1)));
  monthLabel.addEventListener("click", () => setActiveMonth(getBulanIni()));

  // Pencarian riwayat
  searchTx.addEventListener("input", () => {
    searchQuery = searchTx.value.trim().toLowerCase();
    renderTabel();
  });

  // Form sheet
  fabAdd.addEventListener("click", openFormSheet);
  btnCloseForm.addEventListener("click", closeFormSheet);
  formBackdrop.addEventListener("click", closeFormSheet);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && formSection.classList.contains("open")) closeFormSheet();
  });

  // Chip nominal cepat (+5k, +10k, ...)
  document.querySelectorAll("[data-add-harga]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setHargaValue(getHargaValue() + Number(btn.dataset.addHarga));
      hargaDiubahManual();
    });
  });

  // Anggaran
  btnSetBudget.addEventListener("click", bukaFormAnggaran);

  // Klik & geser pada baris riwayat
  setupTableClickHandlers();
  renderRingkasan();

  // PWA: bisa dipasang di layar utama & tetap terbuka saat offline
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Service worker gagal:", err));
  }
}

// ==========================================
// 9. SARAN KATEGORI OTOMATIS
// Barang baru ditebak kategorinya dari riwayat sendiri (nama barang yang mirip),
// ditambah kamus kecil untuk kata umum. Jika tidak yakin, hasilnya kosong dan
// pengguna diminta memilih. Tidak pernah menyarankan "Lainnya".
// ==========================================
const KATA_ABAIKAN = new Set([
  "dan", "n", "yg", "yang", "di", "ke", "dari", "untuk", "pcs", "buah", "biji", "kg", "gr", "gram",
  "ml", "ltr", "liter", "bks", "bungkus", "pak", "kotak", "dus", "sachet", "sct", "isi", "rasa",
  "besar", "kecil", "mini", "jumbo", "botol", "kemasan", "paket",
  // kata cara masak / sifat yang tidak menentukan kategori
  "goreng", "bakar", "rebus", "kukus", "panggang", "crispy", "pedas", "manis", "asin", "original",
  "ori", "spesial", "special", "mix", "hitam", "putih", "merah", "hijau", "cair", "bubuk",
]);

// Kamus kecil: hanya dipakai untuk kategori yang memang ada di aplikasi
const KAMUS_KATEGORI = {
  "Transportasi": ["bensin", "pertalite", "pertamax", "solar", "ojek", "grab", "gojek", "parkir", "tol", "oli", "angkot", "bus", "kereta", "servis"],
  "Minuman": ["kopi", "teh", "susu", "jus", "aqua", "sprite", "cola", "boba", "latte", "coffee"],
  "Makanan": ["nasi", "mie", "soto", "sate", "bubur", "lontong", "geprek", "pecel", "ketoprak", "rawon"],
  "Jajan": ["keripik", "kripik", "kerupuk", "krupuk", "wafer", "permen", "biskuit", "snack", "cilok", "cireng"],
  "Bahan dapur": ["bawang", "cabai", "cabe", "tomat", "sayur", "ikan", "daging", "bumbu", "kecap", "saus", "santan", "jahe", "kunyit", "kangkung", "terong", "buncis", "timun"],
  "Kebutuhan pokok": ["beras", "listrik", "token", "pulsa", "kuota", "internet", "gas", "elpiji", "galon"],
  "Peralatan mandi": ["shampo", "sampo", "odol", "sikat", "handuk"],
  "Perawatan badan": ["lotion", "deodoran", "parfum", "skincare", "serum", "sunscreen", "bedak", "lipstik"],
  "Alat rumah tangga": ["sapu", "pel", "ember", "lampu", "baterai", "pewangi", "sampah", "spons"],
  "Laundry": ["laundry", "setrika"],
  "Hiburan": ["nonton", "bioskop", "game", "netflix", "spotify", "youtube", "langganan", "konser"],
};

function normalisasiNama(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Pecah jadi kata bermakna ("onde2" menjadi "onde", angka & satuan umum dibuang)
function pecahKata(s) {
  return normalisasiNama(s)
    .split(" ")
    .map((w) => w.replace(/^([a-z]{3,})\d+$/, "$1"))
    .filter((w) => w && !/^\d+$/.test(w) && !KATA_ABAIKAN.has(w));
}

function bobotItem(jumlah) {
  return jumlah >= 1 ? 1 + Math.log(jumlah) : 0.6; // kamus bernilai lebih rendah dari data sendiri
}

// Kumpulkan semua nama barang yang dikenal beserta kategori & frekuensinya
function kumpulkanPengetahuan() {
  const peta = new Map();
  const tambah = (nama, kategori, jumlah, nyata) => {
    if (!nama || !kategori || String(kategori).toLowerCase() === "lainnya") return;
    const kunci = normalisasiNama(nama);
    if (!kunci) return;
    let it = peta.get(kunci);
    if (!it) {
      it = { nama, kata: new Set(pecahKata(nama)), kat: new Map(), nyata: false };
      peta.set(kunci, it);
    }
    it.kat.set(kategori, (it.kat.get(kategori) || 0) + jumlah);
    if (nyata) it.nyata = true;
  };

  for (const [kat, daftar] of Object.entries(masterBarang)) daftar.forEach((n) => tambah(n, kat, 1, true));
  listTransaksi.forEach((t) => tambah(t.namaBarang, t.kategori, 1, true));

  const adaKategori = new Map(daftarKategori.map((k) => [k.toLowerCase(), k]));
  for (const [kat, kata] of Object.entries(KAMUS_KATEGORI)) {
    const nama = adaKategori.get(kat.toLowerCase());
    if (nama) kata.forEach((w) => tambah(w, nama, 0.5, false));
  }
  return peta;
}

// Mengembalikan { kategori, alasan } atau null jika tidak cukup yakin
function sarankanKategori(namaBarang) {
  const kata = pecahKata(namaBarang);
  if (!kata.length) return null;
  const pengetahuan = kumpulkanPengetahuan();

  // 1) Nama yang sama persis dengan yang sudah dikenal
  const persis = pengetahuan.get(normalisasiNama(namaBarang));
  if (persis) {
    const [kat] = [...persis.kat.entries()].sort((a, b) => b[1] - a[1])[0];
    return { kategori: kat, alasan: persis.nyata ? "barang yang sama sudah ada" : `kata "${persis.nama}"` };
  }

  // 2) Cocokkan per kata; kata pertama diberi bobot lebih (umumnya jenis barangnya: "telur puyuh")
  const skor = new Map();
  const contoh = new Map();
  let bobotCocok = 0;
  let bobotTotal = 0;

  kata.forEach((k, i) => {
    const bobotKata = i === 0 ? 1.25 : 1;
    bobotTotal += bobotKata;
    const suara = new Map();
    const terbaik = new Map();

    pengetahuan.forEach((it) => {
      // kata yang persis sama lebih kuat daripada yang hanya sama awalan ("kopi" vs "kopiko")
      const persisKata = it.kata.has(k);
      const awalan = !persisKata && k.length >= 4 && [...it.kata].some((w) => w.length >= 4 && (w.startsWith(k) || k.startsWith(w)));
      if (!persisKata && !awalan) return;
      it.kat.forEach((n, kat) => {
        const b = bobotItem(n) * (persisKata ? 1 : 0.5);
        suara.set(kat, (suara.get(kat) || 0) + b);
        const sebelumnya = terbaik.get(kat);
        if (!sebelumnya || b > sebelumnya.b) terbaik.set(kat, { nama: it.nama, b, nyata: it.nyata });
      });
    });

    const total = [...suara.values()].reduce((a, b) => a + b, 0);
    if (!total) return;
    bobotCocok += bobotKata;
    suara.forEach((v, kat) => {
      skor.set(kat, (skor.get(kat) || 0) + bobotKata * (v / total));
      const c = terbaik.get(kat);
      const lama = contoh.get(kat);
      if (!lama || c.b > lama.b) contoh.set(kat, c);
    });
  });

  if (!skor.size) return null;
  const urut = [...skor.entries()].sort((a, b) => b[1] - a[1]);
  const [katTop, nilaiTop] = urut[0];
  const bagian = nilaiTop / urut.reduce((a, [, v]) => a + v, 0); // seberapa dominan kategori teratas
  const cakupan = bobotCocok / bobotTotal; // seberapa banyak kata yang dikenali
  if (bagian < 0.55 || cakupan < 0.4) return null;

  const c = contoh.get(katTop);
  return { kategori: katTop, alasan: c.nyata ? `mirip "${c.nama}"` : `kata "${c.nama}"` };
}

// ==========================================
// ANGGARAN BULANAN (tersimpan di Firestore: pengaturan/anggaran)
// ==========================================
// var: renderTabel boleh memanggil sebelum baris ini dijalankan
var dataAnggaran = {}; // { bulanan: { "2027-01": 8000000 }, jumlah: nilai lama }

// Bulan tanpa anggaran sendiri mengikuti bulan terakhir sebelumnya
function anggaranBulan(bulan) {
  const bulanan = dataAnggaran?.bulanan || {};
  const acuan = Object.keys(bulanan).filter((b) => b <= bulan).sort().pop();
  return Number(acuan ? bulanan[acuan] : dataAnggaran?.jumlah) || 0;
}

function namaBulanAnggaran(bulan) {
  return new Date(`${bulan}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });
}

function perbaruiAnggaran() {
  let kartu = document.getElementById("anggaranCard");
  if (!kartu) {
    kartu = document.createElement("section");
    kartu.id = "anggaranCard";
    kartu.className =
      "bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm";
    document.getElementById("totalCard").after(kartu);
    kartu.addEventListener("click", (e) => e.target.closest("button") && aturAnggaran());
  }
  const anggaran = anggaranBulan(activeMonth);
  const rp = (n) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;
  const judul = (tombol) => `<div class="flex justify-between items-center">
      <h3 class="text-xs font-semibold text-slate-600 dark:text-slate-300">Anggaran ${namaBulanAnggaran(activeMonth)}</h3>
      <button type="button" class="text-xs font-semibold text-orange-600 px-2 py-1">${tombol}</button>
    </div>`;
  if (!anggaran) {
    kartu.innerHTML = judul("Atur") + `<p class="text-xs text-slate-400">Belum ada anggaran.</p>`;
    return;
  }

  const terpakai = listTransaksi.reduce(
    (n, t) => (String(t.tanggal).startsWith(activeMonth) ? n + (Number(t.harga) || 0) : n),
    0,
  );
  const sisa = anggaran - terpakai;
  const persen = Math.round((terpakai / anggaran) * 100);
  const warna = persen >= 100 ? "#dc2626" : persen >= 75 ? "#f59e0b" : "#16a34a";

  const kini = new Date();
  const bulanKini = `${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, "0")}`;
  let saran = "";
  if (activeMonth === bulanKini) {
    const sisaHari = new Date(kini.getFullYear(), kini.getMonth() + 1, 0).getDate() - kini.getDate() + 1;
    saran =
      sisa > 0
        ? `Boleh belanja <b>${rp(sisa / sisaHari)}</b> per hari (${sisaHari} hari lagi)`
        : "Anggaran bulan ini sudah habis";
  }

  kartu.innerHTML = `${judul("Ubah")}
    <p class="text-lg font-bold" style="color:${warna}">${sisa >= 0 ? `Sisa ${rp(sisa)}` : `Lewat ${rp(-sisa)}`}</p>
    <div class="h-2 my-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
      <div style="height:100%;width:${Math.min(100, persen)}%;background:${warna}"></div>
    </div>
    <p class="text-[11px] text-slate-400">${rp(terpakai)} dari ${rp(anggaran)} (${persen}%)</p>
    <p class="text-xs mt-1">${saran}</p>`;
}

async function aturAnggaran() {
  const bulan = activeMonth;
  const anggaran = anggaranBulan(bulan);
  const hasil = await Swal.fire({
    title: `Anggaran ${namaBulanAnggaran(bulan)}`,
    input: "text",
    inputValue: anggaran ? anggaran.toLocaleString("id-ID") : "",
    inputPlaceholder: "Contoh: 8.000.000",
    inputAttributes: { inputmode: "numeric" },
    footer: "Bulan berikutnya ikut angka ini sampai diubah. Kosongkan untuk menghapus.",
    showCancelButton: true,
    confirmButtonText: "Simpan",
    cancelButtonText: "Batal",
    confirmButtonColor: "#f97316",
  });
  if (!hasil.isConfirmed) return;
  const jumlah = Number(String(hasil.value).replace(/\D/g, ""));
  setDoc(doc(db, "pengaturan", "anggaran"), { bulanan: { [bulan]: jumlah } }, { merge: true }).catch((error) => {
    console.error(error);
    Swal.fire("Gagal menyimpan", "Periksa Firestore Rules untuk koleksi 'pengaturan'.", "error");
  });
}

onSnapshot(
  doc(db, "pengaturan", "anggaran"),
  (snap) => {
    dataAnggaran = snap.data() || {};
    perbaruiAnggaran();
    const kini = new Date();
    const bulanKini = `${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, "0")}`;
    if (window.SakuWidget?.kirimAnggaranBulanan) {
      window.SakuWidget.kirimAnggaranBulanan(JSON.stringify(dataAnggaran));
    } else {
      window.SakuWidget?.kirimAnggaran?.(String(anggaranBulan(bulanKini))); // APK versi sebelumnya
    }
  },
  (error) => console.warn("Anggaran tidak terbaca:", error),
);
