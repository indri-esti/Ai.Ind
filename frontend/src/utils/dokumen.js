// =========================================================
// PEMBUAT DOKUMEN AI.Ind
// - buatPrompt   : perintah ke AI (minta JSON saja)
// - ambilJson    : ambil JSON dari jawaban AI
// - bangunDokumen: ubah JSON + isian form jadi "blok" dokumen
// - buatPdf / buatDocx / buatPptx : jadikan file
// - simpanFile   : unduh di web, simpan + bagikan di APK
// Library berat (jspdf, docx, pptxgenjs) dimuat HANYA saat tombol
// unduh ditekan, jadi tidak memperberat aplikasi saat dibuka.
// =========================================================

export const WARNA_AWAL = "#0B5C8A"; // CV & presentasi
export const WARNA_FORMAL = "#111827"; // surat & makalah (hitam formal)

export const normWarna = (h, cadangan) =>
  /^#[0-9a-f]{6}$/i.test(String(h || "")) ? String(h).toLowerCase() : cadangan;

// Campur dua warna (t = 0 -> a, t = 1 -> b). Hasil tanpa tanda #.
export const campur = (a, b, t) => {
  const p = (hex) => {
    const x = hex.replace("#", "");
    return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
  };
  const A = p(a);
  const B = p(b);
  return A.map((v, i) =>
    Math.round(v * (1 - t) + B[i] * t)
      .toString(16)
      .padStart(2, "0")
  ).join("");
};

// Tingkat terang warna (0 gelap ... 1 terang)
const terangnya = (hex) => {
  const x = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

// ---------------------------------------------------------
// Helper kecil
// ---------------------------------------------------------
const str = (x) => (x === null || x === undefined ? "" : String(x).trim());

const arr = (x) =>
  Array.isArray(x)
    ? x.map(str).filter(Boolean)
    : str(x)
    ? [str(x)]
    : [];


export const tanggalIndonesia = (d = new Date()) =>
  d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const namaFileAman = (t) =>
  str(t)
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 50) || "dokumen";

// ---------------------------------------------------------
// PROMPT
// ---------------------------------------------------------
const ATURAN =
  "Balas HANYA dengan satu objek JSON yang valid. Jangan pakai markdown, " +
  "jangan pakai tanda ``` dan jangan ada kalimat di luar JSON. " +
  "Gunakan Bahasa Indonesia yang baik dan benar. " +
  "Jangan mengarang fakta, angka, nama instansi, atau pengalaman yang tidak diberikan pengguna.";

export const buatPrompt = (jenis, f) => {
  if (jenis === "cv") {
    return `Susun isi CV profesional untuk melamar sebagai "${f.posisi}".
Nama: ${f.nama}
Data diri pengguna:
"""
${f.data}
"""

${ATURAN}

Skema JSON:
{"ringkasan":"2-3 kalimat profil singkat","pengalaman":[{"posisi":"","instansi":"","periode":"","poin":["kalimat berawalan kata kerja aktif"]}],"pendidikan":[{"institusi":"","jurusan":"","periode":"","keterangan":""}],"keahlian":["..."],"sertifikasi":["..."]}

Jika suatu bagian tidak ada datanya, isi dengan array kosong [].`;
  }

  if (jenis === "surat") {
    return `Tulis isi surat lamaran kerja untuk posisi "${f.posisi}" di "${f.perusahaan}".
Nama pelamar: ${f.nama}
Data diri pelamar:
"""
${f.data}
"""

${ATURAN}

Skema JSON:
{"paragraf":["paragraf pembuka (menyatakan minat pada posisi)","paragraf tentang pendidikan dan pengalaman","paragraf tentang kemampuan dan alasan cocok","paragraf penutup (harapan dipanggil wawancara dan ucapan terima kasih)"]}

Setiap paragraf 2-4 kalimat. Jangan menulis salam pembuka, tanggal, alamat, maupun tanda tangan.`;
  }

  if (jenis === "ppt") {
    const n = Number(f.jumlah) || 8;
    return `Buat isi presentasi tentang "${f.topik}".
Tujuan / audiens: ${f.tujuan || "umum"}
Catatan tambahan: ${f.catatan || "-"}

${ATURAN}

Skema JSON:
{"judul":"judul presentasi","subjudul":"1 kalimat pendukung","slide":[{"judul":"judul slide","poin":["poin singkat","poin singkat"]}]}

Buat TEPAT ${n} slide isi. Tiap slide 3 sampai 5 poin, setiap poin maksimal 14 kata. Urutan: pengantar, pembahasan inti, lalu kesimpulan.`;
  }

  // makalah
  const sedang = f.panjang === "sedang";
  return `Tulis makalah/tugas sekolah dengan judul "${f.judul}" untuk tingkat ${f.jenjang || "SMA"}.

${ATURAN}

Skema JSON:
{"judul":"judul makalah","latar_belakang":["paragraf","paragraf"],"rumusan_masalah":["pertanyaan"],"tujuan":["tujuan"],"pembahasan":[{"judul":"judul subbab","paragraf":["paragraf"]}],"kesimpulan":["paragraf"],"saran":["paragraf"]}

Latar belakang ${sedang ? "3" : "2"} paragraf. Rumusan masalah dan tujuan masing-masing ${sedang ? "3" : "2"} butir. Pembahasan ${sedang ? "4" : "3"} subbab, tiap subbab ${sedang ? "3" : "2"} paragraf. Tiap paragraf 3-5 kalimat. Jangan membuat daftar pustaka dan jangan menyebut nama buku, jurnal, atau tautan.`;
};

// ---------------------------------------------------------
// AMBIL JSON DARI JAWABAN AI
// ---------------------------------------------------------
export const ambilJson = (teks) => {
  let t = String(teks || "")
    .replace(/```(?:json)?/gi, "")
    .trim();

  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");

  if (a < 0 || b <= a) {
    throw new Error("Jawaban AI tidak berbentuk dokumen. Coba lagi.");
  }

  t = t.slice(a, b + 1);

  try {
    return JSON.parse(t);
  } catch (e) {
    // perbaiki koma berlebih sebelum } atau ]
    return JSON.parse(t.replace(/,\s*([}\]])/g, "$1"));
  }
};

// ---------------------------------------------------------
// BANGUN DOKUMEN (JSON + isian form -> blok)
// Jenis blok:
//  nama, kontak, h, h2, p, li, kv, sp, right, center, cover, pb
// ---------------------------------------------------------
export const bangunDokumen = (jenis, f, d) => {
  const data = d && typeof d === "object" ? d : {};

  // Warna pilihan pengguna (CV/presentasi biru, surat/makalah hitam formal)
  const warna = jenis === "surat" && f.desain === "Tanpa desain" ? WARNA_FORMAL : normWarna(
    f.warna,
    jenis === "surat" && f.desain === "Tanpa desain" ? WARNA_FORMAL : WARNA_AWAL
  );
  const tema = f.tema === "terang" ? "terang" : "gelap";

  // ----- CV -----
  if (jenis === "cv") {
    const blok = [];
    // Kepala CV: nama, posisi, kontak (satu per baris), dan foto
    blok.push({
      t: "kepala",
      nama: str(f.nama),
      posisi: str(f.posisi),
      kontak: str(f.kontak).split(/[,;|\n]+/).map((x) => x.trim()).filter(Boolean),
      foto: str(f.foto),
      tinta: terangnya(warna) > 0.6 ? "#111827" : "#ffffff",
    });

    if (str(data.ringkasan)) {
      blok.push({ t: "h", text: "Ringkasan" });
      blok.push({ t: "p", text: str(data.ringkasan) });
    }

    const kerja = Array.isArray(data.pengalaman) ? data.pengalaman : [];
    if (kerja.length) {
      blok.push({ t: "h", text: "Pengalaman" });
      kerja.forEach((k) => {
        const judul = [str(k.posisi), str(k.instansi)]
          .filter(Boolean)
          .join(" - ");
        if (!judul) return;
        blok.push({ t: "kv", kiri: judul, kanan: str(k.periode) });
        arr(k.poin).forEach((p) => blok.push({ t: "li", text: p }));
        blok.push({ t: "sp", n: 1.5 });
      });
    }

    const sekolah = Array.isArray(data.pendidikan) ? data.pendidikan : [];
    if (sekolah.length) {
      blok.push({ t: "h", text: "Pendidikan" });
      sekolah.forEach((s) => {
        if (!str(s.institusi)) return;
        blok.push({ t: "kv", kiri: str(s.institusi), kanan: str(s.periode) });
        if (str(s.jurusan)) blok.push({ t: "p", text: str(s.jurusan) });
        if (str(s.keterangan)) blok.push({ t: "p", text: str(s.keterangan) });
        blok.push({ t: "sp", n: 1.5 });
      });
    }

    const skill = arr(data.keahlian);
    if (skill.length) {
      blok.push({ t: "h", text: "Keahlian" });
      skill.forEach((x) => blok.push({ t: "li", text: x }));
    }

    const sertif = arr(data.sertifikasi);
    if (sertif.length) {
      blok.push({ t: "sp", n: 1.5 });
      blok.push({ t: "h", text: "Sertifikasi" });
      sertif.forEach((x) => blok.push({ t: "li", text: x }));
    }

    return {
      jenis,
      warna,
      tema,
      judul: `CV ${str(f.nama)}`,
      namaFile: `CV_${namaFileAman(f.nama)}`,
      gaya: { font: "sans", ukuran: 10.5, margin: 18, nomor: false },
      blok,
    };
  }

  // ----- Surat lamaran -----
  if (jenis === "surat") {
    const kota = str(f.kota);
    const tgl = tanggalIndonesia();
    const blok = [];

    if (f.desain !== "Tanpa desain") blok.push({ t: "kop", nama: str(f.nama), ket: `Pelamar ${str(f.posisi)}` });
    blok.push({ t: "right", text: kota ? `${kota}, ${tgl}` : tgl });
    blok.push({ t: "sp", n: 3 });
    blok.push({ t: "p", text: `Perihal: Lamaran Pekerjaan sebagai ${str(f.posisi)}` });
    blok.push({ t: "sp", n: 3 });
    blok.push({ t: "p", text: "Yth. Bapak/Ibu Pimpinan / Bagian Personalia" });
    blok.push({ t: "p", text: str(f.perusahaan), tebal: true });
    blok.push({ t: "p", text: "di Tempat" });
    blok.push({ t: "sp", n: 4 });
    blok.push({ t: "p", text: "Dengan hormat," });
    blok.push({ t: "sp", n: 2 });

    arr(data.paragraf).forEach((p) => {
      blok.push({ t: "p", text: p });
      blok.push({ t: "sp", n: 2 });
    });

    blok.push({ t: "sp", n: 2 });
    blok.push({ t: "p", text: "Hormat saya," });
    blok.push({ t: "sp", n: 14 });
    blok.push({ t: "p", text: str(f.nama), tebal: true, aksen: true });

    return {
      jenis,
      warna,
      tema,
      judul: `Surat Lamaran ${str(f.nama)}`,
      namaFile: `Surat_Lamaran_${namaFileAman(f.nama)}`,
      gaya: { font: "times", ukuran: 12, margin: 25, nomor: false },
      blok,
    };
  }

  // ----- Makalah -----
  if (jenis === "makalah") {
    const judul = str(data.judul) || str(f.judul);
    const blok = [];

    blok.push({
      t: "cover",
      judul: judul.toUpperCase(),
      baris: [
        "Disusun oleh:",
        str(f.nama),
        "",
        str(f.instansi),
        String(new Date().getFullYear()),
      ],
    });

    const bab = (nomor, nama) => {
      blok.push({ t: "h2", text: `BAB ${nomor}` });
      blok.push({ t: "h2", text: nama, sesudah: 3 });
    };

    bab("I", "PENDAHULUAN");
    blok.push({ t: "sub", text: "A. Latar Belakang" });
    arr(data.latar_belakang).forEach((p) => blok.push({ t: "p", text: p }));

    const rumusan = arr(data.rumusan_masalah);
    if (rumusan.length) {
      blok.push({ t: "sub", text: "B. Rumusan Masalah" });
      rumusan.forEach((p, i) => blok.push({ t: "p", text: `${i + 1}. ${p}` }));
    }

    const tujuan = arr(data.tujuan);
    if (tujuan.length) {
      blok.push({ t: "sub", text: "C. Tujuan" });
      tujuan.forEach((p, i) => blok.push({ t: "p", text: `${i + 1}. ${p}` }));
    }

    blok.push({ t: "pb" });
    bab("II", "PEMBAHASAN");

    const bahas = Array.isArray(data.pembahasan) ? data.pembahasan : [];
    bahas.forEach((b, i) => {
      const huruf = String.fromCharCode(65 + i);
      blok.push({ t: "sub", text: `${huruf}. ${str(b.judul)}` });
      arr(b.paragraf).forEach((p) => blok.push({ t: "p", text: p }));
    });

    blok.push({ t: "pb" });
    bab("III", "PENUTUP");
    blok.push({ t: "sub", text: "A. Kesimpulan" });
    arr(data.kesimpulan).forEach((p) => blok.push({ t: "p", text: p }));

    const saran = arr(data.saran);
    if (saran.length) {
      blok.push({ t: "sub", text: "B. Saran" });
      saran.forEach((p) => blok.push({ t: "p", text: p }));
    }

    blok.push({ t: "pb" });
    blok.push({ t: "h2", text: "DAFTAR PUSTAKA", sesudah: 3 });

    const sumber = str(f.sumber)
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);

    if (sumber.length) {
      sumber.forEach((s) => blok.push({ t: "p", text: s }));
    } else {
      blok.push({
        t: "p",
        text: "(Isi dengan buku, jurnal, atau situs yang benar-benar kamu pakai. AI.Ind tidak membuat daftar pustaka karangan.)",
        miring: true,
      });
    }

    return {
      jenis,
      warna,
      tema,
      judul,
      namaFile: `Makalah_${namaFileAman(judul)}`,
      gaya: { font: "times", ukuran: 12, margin: 25, nomor: true },
      blok,
    };
  }

  // ----- Presentasi -----
  const slide = (Array.isArray(data.slide) ? data.slide : [])
    .map((s) => ({ judul: str(s.judul), poin: arr(s.poin) }))
    .filter((s) => s.judul || s.poin.length);

  const judul = str(data.judul) || str(f.topik);

  return {
    jenis: "ppt",
    warna,
    tema,
    judul,
    subjudul: str(data.subjudul),
    slide,
    namaFile: `Presentasi_${namaFileAman(judul)}`,
    blok: [],
  };
};

// ---------------------------------------------------------
// PDF
// ---------------------------------------------------------
const rgb = (hex) => {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
};

const bersihPdf = (t) =>
  String(t)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x09\x0A\x20-\x7E\u00A0-\u00FF\u2022]/g, "");

export async function buatPdf(dok) {
  const { jsPDF } = await import("jspdf");

  const { gaya, blok } = dok;
  const AKSEN = dok.warna;
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  const M = gaya.margin;
  const W = 210 - 2 * M;
  const TINGGI = 297;
  const font = gaya.font === "times" ? "times" : "helvetica";
  const PT = 0.3528; // 1 pt dalam mm
  let y = M;

  const gayaFont = (tebal, miring) =>
    doc.setFont(
      font,
      tebal && miring ? "bolditalic" : tebal ? "bold" : miring ? "italic" : "normal"
    );

  const barisBaru = (tinggi) => {
    if (y + tinggi > TINGGI - M) {
      doc.addPage();
      y = M;
    }
  };

  // Tulis teks (otomatis dipecah per baris dan pindah halaman)
  const tulis = (teks, o = {}) => {
    const {
      ukuran = gaya.ukuran,
      tebal = false,
      miring = false,
      warna = "#000000",
      indent = 0,
      rata = "left",
      jarak = 1.4,
      sesudah = 0,
    } = o;

    gayaFont(tebal, miring);
    doc.setFontSize(ukuran);
    doc.setTextColor(...rgb(warna));

    const tinggi = ukuran * PT * jarak;
    const lebar = W - indent;
    const baris = doc.splitTextToSize(bersihPdf(teks), lebar);

    baris.forEach((ln) => {
      barisBaru(tinggi);
      const x = rata === "center" ? 105 : rata === "right" ? 210 - M : M + indent;
      doc.text(ln, x, y + tinggi * 0.75, { align: rata });
      y += tinggi;
    });

    y += sesudah;
  };

  blok.forEach((b) => {
    if (b.t === "kepala") {
      const lebar = b.foto ? W - 36 : W;
      const bagian = [
        [b.nama, 22, true, 1.2, 1],
        [b.posisi, 12, false, 1.3, 3],
        ...b.kontak.map((k) => [k, 9.5, false, 1.45, 0]),
      ]
        .filter((x) => x[0])
        .map(([t, ukuran, tebal, jarak, sesudah]) => {
          gayaFont(tebal, false);
          doc.setFontSize(ukuran);
          const baris = doc.splitTextToSize(bersihPdf(t), lebar);
          return { baris, ukuran, tebal, tinggi: ukuran * PT * jarak, sesudah };
        });
      const isi = bagian.reduce((n, x) => n + x.baris.length * x.tinggi + x.sesudah, 0);
      const tinggiKepala = Math.max(isi, b.foto ? 40 : 0) + 20;

      doc.setFillColor(...rgb(AKSEN));
      doc.rect(0, 0, 210, tinggiKepala, "F");

      let posY = 10;
      doc.setTextColor(...rgb(b.tinta));
      bagian.forEach((x) => {
        gayaFont(x.tebal, false);
        doc.setFontSize(x.ukuran);
        x.baris.forEach((ln) => {
          doc.text(ln, M, posY + x.tinggi * 0.75);
          posY += x.tinggi;
        });
        posY += x.sesudah;
      });

      if (b.foto) {
        doc.setFillColor(255, 255, 255);
        doc.rect(M + W - 31, 9, 31, 41, "F");
        doc.addImage(b.foto, "JPEG", M + W - 30, 10, 29, 39);
      }
      y = tinggiKepala + 3;
    } else if (b.t === "kop") {
      doc.setFillColor(...rgb(AKSEN));
      doc.rect(0, 0, 210, 6, "F");
      y = 14;
      tulis(b.nama, { ukuran: 20, tebal: true, warna: AKSEN, jarak: 1.2 });
      tulis(b.ket, { ukuran: 11, warna: "#555555", sesudah: 2 });
      doc.setDrawColor(...rgb(AKSEN));
      doc.setLineWidth(1);
      doc.line(M, y, M + W, y);
      doc.setLineWidth(0.3);
      doc.line(M, y + 1.4, M + W, y + 1.4);
      y += 7;
    } else if (b.t === "nama") {
      tulis(b.text, { ukuran: 22, tebal: true, warna: AKSEN, jarak: 1.2, sesudah: 1 });
    } else if (b.t === "kontak") {
      tulis(b.text, { ukuran: 9.5, warna: "#555555", sesudah: 3 });
    } else if (b.t === "h") {
      y += 4;
      barisBaru(20); // judul bagian jangan tertinggal di dasar halaman
      doc.setFillColor(...rgb("#" + campur(AKSEN, "#ffffff", 0.9)));
      doc.rect(M, y, W, 7.5, "F");
      doc.setFillColor(...rgb(AKSEN));
      doc.rect(M, y, 1.6, 7.5, "F");
      y += 0.9;
      tulis(b.text.toUpperCase(), { ukuran: 11, tebal: true, warna: AKSEN, indent: 4 });
      y += 3.6;
    } else if (b.t === "h2") {
      y += 1;
      tulis(b.text, { ukuran: 13, tebal: true, warna: AKSEN, rata: "center", sesudah: b.sesudah || 0 });
      if (b.sesudah) {
        doc.setFillColor(...rgb(AKSEN));
        doc.rect(90, y - 2, 30, 0.9, "F");
      }
    } else if (b.t === "sub") {
      y += 2;
      barisBaru(16);
      doc.setFillColor(...rgb(AKSEN));
      doc.rect(M, y + 0.8, 1.2, 4.6, "F");
      tulis(b.text, { tebal: true, warna: AKSEN, indent: 4, sesudah: 1.5 });
    } else if (b.t === "p") {
      tulis(b.text, { tebal: !!b.tebal, miring: !!b.miring, warna: b.aksen ? AKSEN : "#000000", sesudah: 1.5 });
    } else if (b.t === "li") {
      const tinggi = gaya.ukuran * PT * 1.4;
      barisBaru(tinggi);
      gayaFont(false, false);
      doc.setFontSize(gaya.ukuran);
      doc.setTextColor(0, 0, 0);
      doc.text("\u2022", M + 2, y + tinggi * 0.75);
      tulis(b.text, { indent: 6, sesudah: 0.6 });
    } else if (b.t === "kv") {
      const ukuran = gaya.ukuran;
      const tinggi = ukuran * PT * 1.4;
      gayaFont(true, false);
      doc.setFontSize(ukuran);
      const kiri = doc.splitTextToSize(bersihPdf(b.kiri), W * 0.7);
      barisBaru(tinggi * Math.min(kiri.length, 2));

      kiri.forEach((ln, i) => {
        barisBaru(tinggi);
        gayaFont(true, false);
        doc.setFontSize(ukuran);
        doc.setTextColor(0, 0, 0);
        doc.text(ln, M, y + tinggi * 0.75);

        if (i === 0 && b.kanan) {
          gayaFont(false, true);
          doc.setTextColor(...rgb("#555555"));
          doc.text(bersihPdf(b.kanan), M + W, y + tinggi * 0.75, { align: "right" });
        }
        y += tinggi;
      });
    } else if (b.t === "sp") {
      y += (b.n || 1) * 2.2;
    } else if (b.t === "right") {
      tulis(b.text, { rata: "right" });
    } else if (b.t === "center") {
      tulis(b.text, { rata: "center", tebal: !!b.tebal });
    } else if (b.t === "cover") {
      doc.setFillColor(...rgb(AKSEN));
      doc.rect(0, 0, 210, 22, "F");
      doc.rect(0, TINGGI - 22, 210, 22, "F");
      doc.setDrawColor(...rgb(AKSEN));
      doc.setLineWidth(1);
      doc.rect(14, 30, 182, TINGGI - 60);
      doc.setLineWidth(0.3);
      doc.rect(16.5, 32.5, 177, TINGGI - 65);
      y = 85;
      tulis(b.judul, { ukuran: 20, tebal: true, warna: AKSEN, rata: "center", jarak: 1.5, sesudah: 30 });
      b.baris.forEach((t) => {
        if (!t) {
          y += 8;
          return;
        }
        tulis(t, { ukuran: 13, rata: "center", sesudah: 2 });
      });
      doc.addPage();
      y = M;
    } else if (b.t === "pb") {
      doc.addPage();
      y = M;
    }
  });

  // Nomor halaman (halaman sampul tidak diberi nomor)
  if (gaya.nomor) {
    const total = doc.getNumberOfPages();
    for (let i = 2; i <= total; i++) {
      doc.setPage(i);
      doc.setFont(font, "normal");
      doc.setFontSize(10);
      doc.setTextColor(80, 80, 80);
      doc.text(String(i), 105, TINGGI - 12, { align: "center" });
    }
  }

  return doc.output("blob");
}

// ---------------------------------------------------------
// WORD (.docx)
// ---------------------------------------------------------
export async function buatDocx(dok) {
  const D = await import("docx");
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    AlignmentType,
    BorderStyle,
    TabStopType,
    PageBreak,
    Footer,
    PageNumber,
    Table,
    TableRow,
    TableCell,
    WidthType,
    ImageRun,
    ShadingType,
  } = D;

  const { gaya, blok } = dok;
  const font = gaya.font === "times" ? "Times New Roman" : "Calibri";
  const pt = (n) => Math.round(n * 2);
  const twip = (mm) => Math.round(mm * 56.69);
  const lebarTab = 11906 - 2 * twip(gaya.margin);
  const aksen = dok.warna.replace("#", "");
  const out = [];

  const teks = (text, o = {}) =>
    new TextRun({
      text: str(text),
      font,
      size: pt(o.ukuran || gaya.ukuran),
      bold: !!o.tebal,
      italics: !!o.miring,
      color: o.warna,
    });

  blok.forEach((b) => {
    if (b.t === "kepala") {
      const tinta = b.tinta.replace("#", "");
      const garis = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
      const tanpaGaris = { top: garis, bottom: garis, left: garis, right: garis };
      const baris = (t, ukuran, tebal, after = 20) =>
        new Paragraph({
          children: [teks(t, { ukuran, tebal, warna: tinta })],
          spacing: { after },
        });
      const lebarFoto = b.foto ? 2200 : 0;
      const sel = (width, children, rata) =>
        new TableCell({
          width: { size: width, type: WidthType.DXA },
          borders: tanpaGaris,
          shading: { type: ShadingType.CLEAR, color: "auto", fill: aksen },
          margins: { top: 240, bottom: 240, left: 240, right: 240 },
          verticalAlign: "center",
          children: rata
            ? [new Paragraph({ alignment: AlignmentType.RIGHT, children })]
            : children,
        });

      const sels = [
        sel(lebarTab - lebarFoto, [
          baris(b.nama, 22, true, 40),
          baris(b.posisi, 12, false, 120),
          ...b.kontak.map((k) => baris(k, 9.5, false)),
        ]),
      ];

      if (b.foto) {
        const data = Uint8Array.from(atob(b.foto.split(",")[1]), (c) => c.charCodeAt(0));
        sels.push(
          sel(
            lebarFoto,
            [new ImageRun({ type: "jpg", data, transformation: { width: 108, height: 144 } })],
            true
          )
        );
      }

      out.push(
        new Table({
          width: { size: lebarTab, type: WidthType.DXA },
          columnWidths: b.foto ? [lebarTab - lebarFoto, lebarFoto] : [lebarTab],
          borders: { ...tanpaGaris, insideHorizontal: garis, insideVertical: garis },
          rows: [new TableRow({ children: sels })],
        })
      );
    } else if (b.t === "kop") {
      out.push(
        new Paragraph({
          children: [teks(b.nama, { ukuran: 20, tebal: true, warna: aksen })],
        }),
        new Paragraph({
          children: [teks(b.ket, { ukuran: 11, warna: "555555" })],
          border: { bottom: { style: BorderStyle.THICK_THIN_SMALL_GAP, size: 24, color: aksen, space: 6 } },
          spacing: { after: 240 },
        })
      );
    } else if (b.t === "nama") {
      out.push(
        new Paragraph({
          children: [teks(b.text, { ukuran: 22, tebal: true, warna: aksen })],
          spacing: { after: 40 },
        })
      );
    } else if (b.t === "kontak") {
      out.push(
        new Paragraph({
          children: [teks(b.text, { ukuran: 9.5, warna: "555555" })],
          spacing: { after: 120 },
        })
      );
    } else if (b.t === "h") {
      out.push(
        new Paragraph({
          children: [teks(b.text.toUpperCase(), { ukuran: 11, tebal: true, warna: aksen })],
          shading: { type: ShadingType.CLEAR, color: "auto", fill: campur(dok.warna, "#ffffff", 0.9) },
          border: {
            left: { style: BorderStyle.SINGLE, size: 24, color: aksen, space: 6 },
          },
          keepNext: true,
          spacing: { before: 200, after: 100 },
        })
      );
    } else if (b.t === "h2") {
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [teks(b.text, { ukuran: 13, tebal: true, warna: aksen })],
          spacing: { before: 60, after: b.sesudah ? 200 : 0 },
          border: b.sesudah
            ? { bottom: { style: BorderStyle.SINGLE, size: 12, color: aksen, space: 4 } }
            : undefined,
        })
      );
    } else if (b.t === "sub") {
      out.push(
        new Paragraph({
          children: [teks(b.text, { tebal: true, warna: aksen })],
          border: { left: { style: BorderStyle.SINGLE, size: 18, color: aksen, space: 6 } },
          keepNext: true,
          spacing: { before: 160, after: 80 },
        })
      );
    } else if (b.t === "p") {
      out.push(
        new Paragraph({
          children: [teks(b.text, { tebal: !!b.tebal, miring: !!b.miring, warna: b.aksen ? aksen : undefined })],
          alignment: gaya.font === "times" ? AlignmentType.JUSTIFIED : AlignmentType.LEFT,
          spacing: { after: 80, line: 300 },
        })
      );
    } else if (b.t === "li") {
      out.push(
        new Paragraph({
          children: [teks(b.text)],
          bullet: { level: 0 },
          spacing: { after: 40, line: 276 },
        })
      );
    } else if (b.t === "kv") {
      out.push(
        new Paragraph({
          children: [
            teks(b.kiri, { tebal: true }),
            new TextRun({ text: "\t", font }),
            teks(b.kanan, { miring: true, warna: "555555" }),
          ],
          tabStops: [{ type: TabStopType.RIGHT, position: lebarTab }],
          spacing: { after: 40 },
        })
      );
    } else if (b.t === "sp") {
      out.push(
        new Paragraph({
          children: [],
          spacing: { after: Math.round((b.n || 1) * 60) },
        })
      );
    } else if (b.t === "right") {
      out.push(
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [teks(b.text)],
        })
      );
    } else if (b.t === "center") {
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [teks(b.text, { tebal: !!b.tebal })],
        })
      );
    } else if (b.t === "cover") {
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 3200, after: 1200 },
          border: {
            top: { style: BorderStyle.SINGLE, size: 36, color: aksen, space: 18 },
            bottom: { style: BorderStyle.SINGLE, size: 36, color: aksen, space: 18 },
          },
          children: [teks(b.judul, { ukuran: 20, tebal: true, warna: aksen })],
        })
      );
      b.baris.forEach((t) => {
        out.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 100 },
            children: [teks(t, { ukuran: 13 })],
          })
        );
      });
      out.push(new Paragraph({ children: [new PageBreak()] }));
    } else if (b.t === "pb") {
      out.push(new Paragraph({ children: [new PageBreak()] }));
    }
  });

  const bagian = {
    properties: {
      page: {
        size: { width: 11906, height: 16838 },
        margin: {
          top: twip(gaya.margin),
          bottom: twip(gaya.margin),
          left: twip(gaya.margin),
          right: twip(gaya.margin),
        },
      },
    },
    children: out,
  };

  if (gaya.nomor) {
    bagian.footers = {
      default: new Footer({
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ children: [PageNumber.CURRENT], font, size: 20 })],
          }),
        ],
      }),
    };
  }

  const dokumen = new Document({
    creator: "AI.Ind",
    title: dok.judul,
    sections: [bagian],
  });

  return Packer.toBlob(dokumen);
}

// ---------------------------------------------------------
// POWERPOINT (.pptx)
// ---------------------------------------------------------
export async function buatPptx(dok, tipeKeluaran = "blob") {
  const mod = await import("pptxgenjs");
  const Pptx = mod.default || mod;

  const pptx = new Pptx();
  pptx.layout = "LAYOUT_WIDE"; // 13.33 x 7.5 inci
  pptx.title = dok.judul;
  pptx.author = "AI.Ind";

  const FONT = "Calibri";
  const gelap = dok.tema !== "terang";
  const warna = dok.warna;
  const acc = warna.replace("#", "");

  // Warna turunan dari warna pilihan
  const aksenGelap = terangnya(warna) < 0.3 ? campur(warna, "#ffffff", 0.55) : acc;
  const aksen = gelap ? aksenGelap : acc;
  const latarJudul = gelap ? campur(warna, "#000000", 0.84) : acc;
  const latarIsi = gelap ? campur(warna, "#000000", 0.78) : "FFFFFF";
  const tintaJudul = gelap ? "FFFFFF" : "1F2937";
  const tintaIsi = gelap ? "E2EAF1" : "374151";
  const tintaNomor = gelap ? "8CA0B0" : "9CA3AF";
  const garisJudul = gelap ? aksenGelap : "FFFFFF";
  const subJudul = gelap ? aksenGelap : campur(warna, "#ffffff", 0.8);

  // Slide judul
  const s0 = pptx.addSlide();
  s0.background = { color: latarJudul };
  s0.addShape(pptx.ShapeType.rect, { x: 0.8, y: 2.55, w: 1.1, h: 0.09, fill: { color: garisJudul }, line: { color: garisJudul } });
  s0.addText(dok.judul, {
    x: 0.8, y: 2.8, w: 11.7, h: 1.8,
    fontFace: FONT, fontSize: 40, bold: true, color: "FFFFFF", valign: "top", fit: "shrink",
  });
  if (dok.subjudul) {
    s0.addText(dok.subjudul, {
      x: 0.8, y: 4.7, w: 11.7, h: 0.9,
      fontFace: FONT, fontSize: 20, color: subJudul, valign: "top", fit: "shrink",
    });
  }

  // Hiasan lingkaran di slide judul
  const bulat = (sl, x, y, d, c, t) =>
    sl.addShape(pptx.ShapeType.ellipse, { x, y, w: d, h: d, fill: { color: c, transparency: t }, line: { color: c, transparency: 100 } });
  bulat(s0, 10.4, 0.3, 2.6, garisJudul, 75);
  bulat(s0, 11.6, 2.0, 1.2, garisJudul, 55);

  // Slide isi
  dok.slide.forEach((s, i) => {
    const sl = pptx.addSlide();
    sl.background = { color: latarIsi };
    sl.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.22, h: 7.5, fill: { color: aksen }, line: { color: aksen } });
    bulat(sl, 12.1, 0.25, 0.9, aksen, 65);
    bulat(sl, 11.7, 0.85, 0.45, aksen, 40);
    sl.addShape(pptx.ShapeType.rect, { x: 0.22, y: 7.38, w: 13.11, h: 0.12, fill: { color: aksen }, line: { color: aksen } });
    sl.addText(s.judul, {
      x: 0.8, y: 0.45, w: 10.8, h: 1.0,
      fontFace: FONT, fontSize: 30, bold: true, color: tintaJudul, valign: "middle", fit: "shrink",
    });
    sl.addShape(pptx.ShapeType.rect, { x: 0.8, y: 1.5, w: 1.0, h: 0.06, fill: { color: aksen }, line: { color: aksen } });

    if (s.poin.length) {
      sl.addText(
        s.poin.map((p) => ({
          text: p,
          options: { bullet: { indent: 24 }, breakLine: true, paraSpaceAfter: 14 },
        })),
        {
          x: 0.9, y: 1.9, w: 11.6, h: 4.9,
          fontFace: FONT, fontSize: 22, color: tintaIsi, valign: "top", fit: "shrink",
        }
      );
    }

    sl.addText(String(i + 2), {
      x: 12.0, y: 6.95, w: 0.9, h: 0.35,
      fontFace: FONT, fontSize: 11, color: tintaNomor, align: "right",
    });
  });

  // Slide penutup
  const sx = pptx.addSlide();
  sx.background = { color: latarJudul };
  sx.addText("Terima kasih", {
    x: 0.8, y: 2.9, w: 11.7, h: 1.4,
    fontFace: FONT, fontSize: 44, bold: true, color: "FFFFFF", align: "center",
  });
  sx.addText("Dibuat dengan AI.Ind", {
    x: 0.8, y: 4.3, w: 11.7, h: 0.6,
    fontFace: FONT, fontSize: 16, color: subJudul, align: "center",
  });

  return pptx.write({ outputType: tipeKeluaran });
}

// ---------------------------------------------------------
// SIMPAN FILE
// Web  : unduh biasa.
// APK  : simpan ke cache lalu buka menu Bagikan/Simpan
//        (unduhan biasa sering tidak jalan di WebView Capacitor).
// ---------------------------------------------------------
const blobKeBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(r.error || new Error("Gagal membaca file"));
    r.readAsDataURL(blob);
  });

export async function simpanFile(blob, nama) {
  const { Capacitor } = await import("@capacitor/core");

  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import("@capacitor/filesystem"),
      import("@capacitor/share"),
    ]);

    const data = await blobKeBase64(blob);

    const hasil = await Filesystem.writeFile({
      path: nama,
      data,
      directory: Directory.Cache,
    });

    await Share.share({
      title: nama,
      url: hasil.uri,
      dialogTitle: "Simpan atau bagikan dokumen",
    });

    return "dibagikan";
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nama;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return "diunduh";
}

