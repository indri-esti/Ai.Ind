import { useState, useEffect, useRef } from "react";
import {
  FiUser,
  FiMail,
  FiMonitor,
  FiBookOpen,
  FiDownload,
  FiArrowLeft,
  FiRefreshCw,
  FiChevronRight,
} from "react-icons/fi";

import api from "../api";

import {
  buatPrompt,
  ambilJson,
  bangunDokumen,
  buatPdf,
  buatDocx,
  buatPptx,
  simpanFile,
  campur,
  WARNA_AWAL,
} from "../utils/dokumen";

// =========================================================
// PILIHAN WARNA
// =========================================================
const PALET = [
  { nama: "Biru", hex: "#0B5C8A" },
  { nama: "Hijau", hex: "#15803D" },
  { nama: "Teal", hex: "#0F766E" },
  { nama: "Merah", hex: "#B91C1C" },
  { nama: "Oranye", hex: "#C2410C" },
  { nama: "Ungu", hex: "#6D28D9" },
  { nama: "Pink", hex: "#BE185D" },
  { nama: "Hitam", hex: "#111827" },
];

function PilihWarna({ nilai, onUbah }) {
  const adaDiPalet = PALET.some((p) => p.hex.toLowerCase() === String(nilai).toLowerCase());

  return (
    <div className="dg-warna" role="radiogroup" aria-label="Warna dokumen">
      {PALET.map((p) => {
        const aktif = p.hex.toLowerCase() === String(nilai).toLowerCase();

        return (
          <button
            key={p.hex}
            type="button"
            role="radio"
            aria-checked={aktif}
            aria-label={p.nama}
            title={p.nama}
            className={`dg-warna-btn ${aktif ? "aktif" : ""}`}
            style={{ background: p.hex }}
            onClick={() => onUbah(p.hex)}
          />
        );
      })}

      <span
        className={`dg-warna-btn dg-warna-kustom ${!adaDiPalet ? "aktif" : ""}`}
        style={!adaDiPalet ? { background: nilai } : undefined}
        title="Warna lain"
      >
        <span aria-hidden="true">+</span>
        <input
          type="color"
          value={nilai}
          onChange={(e) => onUbah(e.target.value)}
          aria-label="Pilih warna lain"
        />
      </span>
    </div>
  );
}

// =========================================================
// PILIH FOTO (otomatis dipotong ke ukuran 3x4)
// =========================================================
function PilihFoto({ nilai, onUbah }) {
  const [salah, setSalah] = useState("");

  const pilih = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // supaya file yang sama bisa dipilih lagi
    if (!file) return;

    const url = URL.createObjectURL(file);
    const gambar = new Image();

    gambar.onload = () => {
      const kanvas = document.createElement("canvas");
      kanvas.width = 450;
      kanvas.height = 600;
      const ctx = kanvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 450, 600);

      const skala = Math.max(450 / gambar.width, 600 / gambar.height);
      const w = gambar.width * skala;
      const h = gambar.height * skala;
      ctx.drawImage(gambar, (450 - w) / 2, (600 - h) / 2, w, h);

      URL.revokeObjectURL(url);
      setSalah("");
      onUbah(kanvas.toDataURL("image/jpeg", 0.9));
    };
    gambar.onerror = () => {
      URL.revokeObjectURL(url);
      setSalah("Gambar tidak bisa dibaca. Coba foto JPG atau PNG.");
    };
    gambar.src = url;
  };

  return (
    <div className="dg-foto">
      {nilai && <img src={nilai} alt="Foto CV" />}

      <label className="dg-btn dg-btn-ghost">
        {nilai ? "Ganti foto" : "+ Tambah foto"}
        <input type="file" accept="image/*" onChange={pilih} hidden />
      </label>

      {nilai && (
        <button type="button" className="dg-btn dg-btn-ghost" onClick={() => onUbah("")}>
          Hapus
        </button>
      )}

      {salah && <div className="dg-galat" role="alert">{salah}</div>}
    </div>
  );
}

// =========================================================
// DAFTAR JENIS DOKUMEN + ISIAN FORM
// =========================================================
const JENIS = [
  {
    id: "cv",
    nama: "CV",
    ket: "Curriculum vitae siap kirim",
    ikon: FiUser,
    format: ["pdf", "docx"],
    isian: [
      { k: "foto", label: "Foto (opsional)", tipe: "foto" },
      { k: "nama", label: "Nama lengkap", wajib: true },
      {
        k: "kontak",
        label: "Kontak",
        placeholder: "email, no. HP, kota",
      },
      { k: "posisi", label: "Posisi yang dilamar", wajib: true },
      {
        k: "data",
        label: "Data dirimu",
        tipe: "area",
        wajib: true,
        placeholder:
          "Pendidikan, pengalaman kerja/organisasi/magang, keahlian, sertifikat. Tulis apa adanya, AI yang merapikan.",
      },
      { k: "warna", label: "Warna CV", tipe: "warna", awal: WARNA_AWAL },
    ],
  },
  {
    id: "surat",
    nama: "Surat Lamaran",
    ket: "Surat lamaran kerja formal",
    ikon: FiMail,
    format: ["pdf", "docx"],
    isian: [
      { k: "nama", label: "Nama lengkap", wajib: true },
      { k: "posisi", label: "Posisi yang dilamar", wajib: true },
      { k: "perusahaan", label: "Nama perusahaan", wajib: true },
      { k: "kota", label: "Kota", placeholder: "contoh: Jakarta" },
      {
        k: "data",
        label: "Tentang kamu",
        tipe: "area",
        wajib: true,
        placeholder:
          "Pendidikan terakhir, pengalaman, keahlian, alasan tertarik.",
      },
      { k: "desain", label: "Desain surat", tipe: "pilih", pilihan: ["Pakai desain", "Tanpa desain"], awal: "Pakai desain" },
      { k: "warna", label: "Warna nama (opsional)", tipe: "warna", awal: WARNA_AWAL },
    ],
  },
  {
    id: "ppt",
    nama: "Presentasi",
    ket: "Slide PowerPoint",
    ikon: FiMonitor,
    format: ["pptx"],
    isian: [
      { k: "topik", label: "Topik presentasi", wajib: true },
      {
        k: "jumlah",
        label: "Jumlah slide isi",
        tipe: "pilih",
        pilihan: ["5", "8", "10", "12"],
        awal: "8",
      },
      {
        k: "tujuan",
        label: "Untuk siapa / tujuan",
        placeholder: "contoh: tugas kelas, rapat tim",
      },
      {
        k: "catatan",
        label: "Catatan tambahan",
        tipe: "area",
        placeholder: "Opsional. Poin yang wajib ada, gaya bahasa, dll.",
      },
      { k: "warna", label: "Warna presentasi", tipe: "warna", awal: WARNA_AWAL },
      {
        k: "tema",
        label: "Gaya latar",
        tipe: "pilih",
        pilihan: ["gelap", "terang"],
        awal: "gelap",
      },
    ],
  },
  {
    id: "makalah",
    nama: "Makalah / Tugas",
    ket: "Cover, bab, dan penutup",
    ikon: FiBookOpen,
    format: ["pdf", "docx"],
    isian: [
      { k: "judul", label: "Judul / topik", wajib: true },
      {
        k: "jenjang",
        label: "Tingkat",
        tipe: "pilih",
        pilihan: ["SMP", "SMA/SMK", "Kuliah"],
        awal: "SMA/SMK",
      },
      { k: "nama", label: "Nama penulis", wajib: true },
      { k: "instansi", label: "Sekolah / kampus" },
      {
        k: "panjang",
        label: "Panjang",
        tipe: "pilih",
        pilihan: ["singkat", "sedang"],
        awal: "singkat",
      },
      {
        k: "sumber",
        label: "Daftar pustaka (opsional)",
        tipe: "area",
        placeholder:
          "Satu sumber per baris. Kosongkan kalau belum ada, AI tidak akan mengarang sumber.",
      },
      { k: "warna", label: "Warna judul (opsional)", tipe: "warna", awal: WARNA_AWAL },
    ],
  },
];

const NAMA_FORMAT = { pdf: "PDF", docx: "Word", pptx: "PowerPoint" };

const awalIsian = (jenis) => {
  const o = {};
  jenis.isian.forEach((i) => {
    o[i.k] = i.awal || "";
  });
  return o;
};

// =========================================================
// PRATINJAU
// =========================================================
function Pratinjau({ dok }) {
  if (dok.jenis === "ppt") {
    const gelap = dok.tema !== "terang";
    const latar = gelap ? `#${campur(dok.warna, "#000000", 0.78)}` : "#ffffff";
    const gaya = {
      "--a": dok.warna,
      "--k": `#${campur(dok.warna, "#000000", gelap ? 0.62 : 0)}`,
      "--kt": gelap ? "#e2eaf1" : "#374151",
      "--j": gelap ? "#ffffff" : "#1f2937",
      background: latar,
    };
    if (!gelap) gaya["--k"] = `#${campur(dok.warna, "#ffffff", 0.92)}`;

    return (
      <div className="dg-slides">
        <div className="dg-cv dg-cv-sampul" style={gaya}>
          <small>PRESENTASI</small>
          <strong>{dok.judul}</strong>
          {dok.subjudul && <span>{dok.subjudul}</span>}
        </div>

        {dok.slide.map((s, i) => (
          <div className={`dg-cv dg-cv-${i % 3}`} key={i} style={gaya}>
            <b>{s.judul}</b>
            <ol>
              {s.poin.map((p, j) => (
                <li key={j}>{p}</li>
              ))}
            </ol>
            <em>{i + 2}</em>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={`dg-kertas ${dok.gaya.font === "times" ? "serif" : ""}`}
      style={{ "--aksen": dok.warna }}
    >
      {dok.blok.map((b, i) => {
        switch (b.t) {
          case "kepala":
            return (
              <div key={i} className="dg-k-kepala" style={{ color: b.tinta }}>
                <div>
                  <div className="dg-k-nama">{b.nama}</div>
                  <div className="dg-k-posisi">{b.posisi}</div>
                  {b.kontak.map((k, j) => (
                    <div key={j} className="dg-k-kontak">{k}</div>
                  ))}
                </div>
                {b.foto && <img src={b.foto} alt="Foto" />}
              </div>
            );
          case "kop":
            return (
              <div key={i} className="dg-k-kop">
                <div className="dg-k-nama">{b.nama}</div>
                <div className="dg-k-kontak">{b.ket}</div>
              </div>
            );
          case "nama":
            return <div key={i} className="dg-k-nama">{b.text}</div>;
          case "kontak":
            return <div key={i} className="dg-k-kontak">{b.text}</div>;
          case "h":
            return <div key={i} className="dg-k-h">{b.text}</div>;
          case "h2":
            return <div key={i} className="dg-k-h2">{b.text}</div>;
          case "sub":
            return <div key={i} className="dg-k-sub">{b.text}</div>;
          case "li":
            return <div key={i} className="dg-k-li">{b.text}</div>;
          case "kv":
            return (
              <div key={i} className="dg-k-kv">
                <b>{b.kiri}</b>
                <em>{b.kanan}</em>
              </div>
            );
          case "sp":
            return <div key={i} style={{ height: (b.n || 1) * 3 }} />;
          case "right":
            return <div key={i} style={{ textAlign: "right" }}>{b.text}</div>;
          case "cover":
            return (
              <div key={i} className="dg-k-cover">
                <strong>{b.judul}</strong>
                {b.baris.map((t, j) => (
                  <span key={j}>{t || "\u00A0"}</span>
                ))}
              </div>
            );
          case "pb":
            return <hr key={i} className="dg-k-pb" />;
          case "p":
            return (
              <p
                key={i}
                style={{
                  fontWeight: b.tebal ? 700 : 400,
                  fontStyle: b.miring ? "italic" : "normal",
                  color: b.aksen ? dok.warna : undefined,
                }}
              >
                {b.text}
              </p>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}

// =========================================================
// KOMPONEN UTAMA
// =========================================================
function DocumentGenerator({ id, arsip, onSimpan }) {
  // Pulihkan kartu yang sudah pernah jadi (dari riwayat chat)
  const pulih = (() => {
    try {
      if (!arsip?.data || !arsip?.jenisId) return null;
      const j = JENIS.find((x) => x.id === arsip.jenisId);
      if (!j) return null;
      const n = { ...awalIsian(j), ...(arsip.nilai || {}) };
      return { j, n, d: arsip.data, h: bangunDokumen(j.id, n, arsip.data) };
    } catch (e) {
      return null;
    }
  })();

  const [tahap, setTahap] = useState(pulih ? "hasil" : "pilih"); // pilih | form | memuat | hasil
  const [jenis, setJenis] = useState(pulih ? pulih.j : null);
  const [nilai, setNilai] = useState(pulih ? pulih.n : {});
  const [dok, setDok] = useState(pulih ? pulih.h : null);
  const [dataAI, setDataAI] = useState(pulih ? pulih.d : null);
  const [galat, setGalat] = useState("");
  const [info, setInfo] = useState("");
  const [unduh, setUnduh] = useState("");
  const jalanRef = useRef(0);
  const simpanRef = useRef(onSimpan);
  simpanRef.current = onSimpan;

  // Simpan isi kartu ke percakapan asalnya
  const simpanKartu = (j, n, d, ringkas) => {
    if (typeof simpanRef.current !== "function" || !arsip) return;
    simpanRef.current(
      id,
      { historyId: arsip.historyId, jenisId: j.id, nilai: n, data: d },
      ringkas
    );
  };

  const pilihJenis = (j) => {
    setJenis(j);
    setNilai(awalIsian(j));
    setGalat("");
    setInfo("");
    setTahap("form");
  };

  const ubah = (k, v) => setNilai((p) => ({ ...p, [k]: v }));

  const lengkap =
    jenis && jenis.isian.every((i) => !i.wajib || String(nilai[i.k] || "").trim());

  const buatDenganAI = async () => {
    if (!jenis || !lengkap) return;

    const giliran = jalanRef.current + 1;
    jalanRef.current = giliran;

    setTahap("memuat");
    setGalat("");
    setInfo("");

    try {
      let user = {};
      try {
        const saved = localStorage.getItem("user");
        user = saved ? JSON.parse(saved) : {};
      } catch (e) {
        user = {};
      }

      const userId = Number(user?.id);

      if (!Number.isInteger(userId) || userId <= 0) {
        throw new Error("Sesi login tidak valid. Silakan logout lalu login kembali.");
      }

      const prompt = buatPrompt(jenis.id, nilai);
      let data = null;
      let galatTerakhir = null;

      // Kalau AI membalas bukan JSON, coba sekali lagi
      for (let i = 0; i < 2 && !data; i++) {
        try {
          const res = await api.post("/chat", {
            message: prompt,
            user_id: userId,
            chat_id: null,
            image: null,
          });

          if (jalanRef.current !== giliran) return;

          data = ambilJson(res.data?.reply);
        } catch (e) {
          galatTerakhir = e;
          if (e.response || e.request) break; // masalah jaringan/server, jangan diulang
        }
      }

      if (jalanRef.current !== giliran) return;
      if (!data) throw galatTerakhir || new Error("Gagal menyusun dokumen.");

      const hasil = bangunDokumen(jenis.id, nilai, data);
      setDataAI(data);

      if (jenis.id === "ppt" && hasil.slide.length === 0) {
        throw new Error("AI belum menghasilkan slide. Coba lagi.");
      }

      setDok(hasil);
      setTahap("hasil");

      const judulDok = nilai.nama || nilai.topik || nilai.judul || "";
      simpanKartu(
        jenis,
        nilai,
        data,
        `Buat ${jenis.nama}${judulDok ? `: ${judulDok}` : ""}`
      );
    } catch (e) {
      if (jalanRef.current !== giliran) return;

      let pesan = e?.message || "Gagal menyusun dokumen.";

      if (e?.response) {
        pesan =
          e.response.data?.error ||
          e.response.data?.message ||
          `Server mengembalikan error ${e.response.status}.`;
      } else if (e?.request) {
        pesan = "Server tidak dapat dihubungi. Periksa koneksi internet.";
      }

      setGalat(pesan);
      setTahap("form");
    }
  };

  const unduhFile = async (format) => {
    if (!dok || unduh) return;

    setUnduh(format);
    setGalat("");
    setInfo("");

    try {
      const blob =
        format === "pdf"
          ? await buatPdf(dok)
          : format === "docx"
          ? await buatDocx(dok)
          : await buatPptx(dok);

      const nama = `${dok.namaFile}.${format}`;
      const hasil = await simpanFile(blob, nama);

      setInfo(
        hasil === "dibagikan"
          ? "Pilih tempat menyimpan di menu yang muncul."
          : `Terunduh: ${nama}`
      );
    } catch (e) {
      const pesan = String(e?.message || e || "");

      // Pengguna menutup menu bagikan: bukan kesalahan
      if (!/cancel/i.test(pesan)) {
        console.error("Unduh dokumen:", e);
        setGalat(`Gagal membuat file. ${pesan}`);
      }
    } finally {
      setUnduh("");
    }
  };

  // Ganti warna / gaya latar setelah dokumen jadi (tanpa memanggil AI lagi)
  const ubahTampilan = (k, v) => {
    const baru = { ...nilai, [k]: v };
    setNilai(baru);

    if (dataAI && jenis) {
      setDok(bangunDokumen(jenis.id, baru, dataAI));
      simpanKartu(jenis, baru, dataAI);
    }
  };

  const kembali = () => {
    jalanRef.current += 1;
    setGalat("");
    setInfo("");

    if (tahap === "hasil") setTahap("form");
    else if (tahap === "form") setTahap("pilih");
    else if (tahap === "memuat") setTahap("form");
  };

  const judulSheet =
    tahap === "pilih"
      ? "Buat Dokumen"
      : tahap === "hasil"
      ? "Hasil dokumen"
      : jenis?.nama;

  return (
    <div className="dg-inline-wrap">
      <style>{`
        @keyframes dgFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes dgUp { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes dgSpin { to { transform: rotate(360deg); } }
        @keyframes dgBar { 0% { transform: translateX(-100%); } 100% { transform: translateX(260%); } }

        .dg-inline-wrap { width: 100%; display: flex; justify-content: flex-start; animation: dgFade 0.2s ease both; }

        .dg-sheet {
          width: 100%; max-width: 640px;
          display: flex; flex-direction: column;
          background: linear-gradient(170deg, #0d1d2d, #081420);
          border: 1px solid rgba(0, 194, 255, 0.18);
          border-radius: 20px;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
          color: #e6eef5; overflow: hidden;
        }

        .dg-bar {
          display: flex; align-items: center; gap: 10px;
          padding: 14px 14px 12px 14px;
          border-bottom: 1px solid rgba(0, 194, 255, 0.12);
        }

        .dg-title { flex: 1; font-size: 16px; font-weight: 700; letter-spacing: -0.2px; }

        .dg-ib {
          width: 36px; height: 36px; display: grid; place-items: center;
          border-radius: 12px; border: 1px solid rgba(159, 180, 196, 0.2);
          background: rgba(255, 255, 255, 0.05); color: #b8cbd9; cursor: pointer;
          -webkit-tap-highlight-color: transparent; touch-action: manipulation;
          transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;
        }
        .dg-ib:hover { background: rgba(0, 194, 255, 0.12); border-color: rgba(0, 194, 255, 0.45); color: #7fdcff; }

        .dg-body {
          flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch;
          padding: 16px 16px calc(env(safe-area-inset-bottom, 0px) + 18px);
        }

        .dg-sub { margin: 0 0 14px; font-size: 13px; color: #8fa9ba; line-height: 1.5; }

        .dg-jenis {
          width: 100%; display: flex; align-items: center; gap: 14px;
          padding: 14px; margin-bottom: 10px; text-align: left;
          border-radius: 18px; border: 1px solid rgba(0, 194, 255, 0.14);
          background: linear-gradient(160deg, rgba(26, 52, 80, 0.7), rgba(13, 28, 46, 0.8));
          color: inherit; font-family: inherit; cursor: pointer;
          -webkit-tap-highlight-color: transparent; touch-action: manipulation;
          transition: transform 0.15s ease, border-color 0.2s ease;
        }
        .dg-jenis:hover { border-color: rgba(0, 194, 255, 0.45); }
        .dg-jenis:active { transform: scale(0.985); }

        .dg-jenis-ikon {
          flex-shrink: 0; width: 44px; height: 44px; display: grid; place-items: center;
          border-radius: 14px; color: #04111a;
          background: linear-gradient(145deg, #3ddcff, #0a9fe0);
          box-shadow: 0 4px 14px rgba(0, 168, 232, 0.35);
        }
        .dg-jenis-isi { flex: 1; min-width: 0; }
        .dg-jenis-isi strong { display: block; font-size: 15px; font-weight: 700; }
        .dg-jenis-isi small { display: block; margin-top: 2px; font-size: 12px; color: #8fa9ba; }
        .dg-jenis > svg:last-child { color: #5f7a8d; flex-shrink: 0; }

        .dg-field { margin-bottom: 14px; }
        .dg-field label { display: block; margin-bottom: 6px; font-size: 12.5px; font-weight: 600; color: #9fb4c4; }
        .dg-field label i { color: #00c2ff; font-style: normal; }

        .dg-input {
          width: 100%; box-sizing: border-box; padding: 11px 13px;
          border-radius: 14px; border: 1px solid rgba(159, 180, 196, 0.22);
          background: rgba(255, 255, 255, 0.05); color: #e6eef5;
          font-family: inherit; font-size: 14.5px; line-height: 1.5; outline: none;
          transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }
        .dg-input::placeholder { color: #5f7a8d; }
        .dg-input:focus { border-color: rgba(0, 194, 255, 0.6); box-shadow: 0 0 0 3px rgba(0, 194, 255, 0.14); }
        textarea.dg-input { min-height: 110px; resize: vertical; }
        select.dg-input option { background: #0d1d2d; color: #e6eef5; }

        .dg-btn {
          width: 100%; height: 48px; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
          border: 0; border-radius: 16px; font-family: inherit; font-size: 15px; font-weight: 700;
          color: #04111a; background: linear-gradient(145deg, #3ddcff, #0a9fe0);
          box-shadow: 0 8px 22px rgba(0, 168, 232, 0.3); cursor: pointer;
          -webkit-tap-highlight-color: transparent; touch-action: manipulation;
          transition: transform 0.15s ease, opacity 0.2s ease;
        }
        .dg-btn:active { transform: scale(0.98); }
        .dg-btn:disabled { opacity: 0.45; cursor: default; box-shadow: none; }

        .dg-btn-ghost {
          color: #b8cbd9; background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(159, 180, 196, 0.2); box-shadow: none;
        }

        .dg-row { display: flex; gap: 10px; margin-top: 12px; }
        .dg-row .dg-btn { flex: 1; }

        .dg-galat {
          margin: 0 0 12px; padding: 10px 12px; border-radius: 12px;
          font-size: 13px; line-height: 1.45; color: #ffb4b4;
          background: rgba(255, 90, 90, 0.1); border: 1px solid rgba(255, 90, 90, 0.3);
        }
        .dg-info {
          margin: 12px 0 0; padding: 10px 12px; border-radius: 12px;
          font-size: 13px; line-height: 1.45; color: #8fe4ff;
          background: rgba(0, 194, 255, 0.1); border: 1px solid rgba(0, 194, 255, 0.3);
        }

        .dg-muat { padding: 44px 10px 36px; text-align: center; }
        .dg-muat-ring {
          width: 46px; height: 46px; margin: 0 auto 18px; border-radius: 50%;
          border: 3px solid rgba(0, 194, 255, 0.2); border-top-color: #00c2ff;
          animation: dgSpin 0.9s linear infinite;
        }
        .dg-muat strong { display: block; font-size: 15px; }
        .dg-muat small { display: block; margin-top: 6px; font-size: 12.5px; color: #8fa9ba; }
        .dg-muat-bar { width: 160px; height: 4px; margin: 18px auto 0; overflow: hidden; border-radius: 99px; background: rgba(159, 180, 196, 0.18); }
        .dg-muat-bar span { display: block; width: 40%; height: 100%; border-radius: 99px; background: #00c2ff; animation: dgBar 1.3s ease-in-out infinite; }

        .dg-kertas {
          padding: 18px 16px; margin-bottom: 14px; border-radius: 14px;
          background: #fff; color: #1b1b1b; font-family: Calibri, Arial, sans-serif;
          font-size: 12px; line-height: 1.5; max-height: 46vh; overflow-y: auto;
          box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35); word-break: break-word;
        }
        .dg-kertas.serif { font-family: "Times New Roman", Times, serif; }
        .dg-kertas p { margin: 0 0 6px; }
        .dg-k-nama { font-size: 20px; font-weight: 800; color: var(--aksen); }
        .dg-k-kontak { font-size: 10.5px; color: #666; margin-bottom: 4px; }
        .dg-k-kepala { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: -18px -16px 12px; padding: 20px 16px; background: var(--aksen); }
        .dg-k-kepala > div { min-width: 0; }
        .dg-k-kepala .dg-k-nama, .dg-k-kepala .dg-k-kontak { color: inherit; }
        .dg-k-kepala .dg-k-kontak { margin: 0; }
        .dg-k-posisi { font-size: 12.5px; margin-bottom: 8px; }
        .dg-k-kepala img { width: 72px; height: 96px; flex-shrink: 0; border: 2px solid #fff; border-radius: 4px; }
        .dg-foto { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
        .dg-foto img { width: 54px; height: 72px; border-radius: 8px; }
        .dg-foto .dg-btn { width: auto; padding: 0 16px; box-sizing: border-box; }
        .dg-field .dg-foto label { display: inline-flex; margin: 0; }
        .dg-k-h { margin: 12px 0 6px; padding: 4px 8px; border-left: 4px solid var(--aksen); background: color-mix(in srgb, var(--aksen) 10%, white); font-size: 11px; font-weight: 800; letter-spacing: 0.4px; text-transform: uppercase; color: var(--aksen); }
        .dg-k-kop { margin-bottom: 14px; border-bottom: 4px double var(--aksen); }
        .dg-k-h2 + .dg-k-h2 { padding-bottom: 4px; margin-bottom: 8px; border-bottom: 2px solid var(--aksen); }
        .dg-kertas .dg-k-sub { padding-left: 7px; border-left: 3px solid var(--aksen); color: var(--aksen); }
        .dg-k-h2 { text-align: center; font-weight: 800; font-size: 13px; margin-top: 4px; color: var(--aksen); }
        .dg-k-sub { font-weight: 700; margin: 8px 0 3px; }
        .dg-k-li { position: relative; padding-left: 14px; }
        .dg-k-li::before { content: "\\2022"; position: absolute; left: 3px; }
        .dg-k-kv { display: flex; justify-content: space-between; gap: 8px; margin-top: 5px; }
        .dg-k-kv em { color: #666; white-space: nowrap; }
        .dg-k-cover { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 36px 12px; text-align: center; border: 4px double var(--aksen); border-top-width: 14px; border-bottom-width: 14px; }
        .dg-k-cover strong { font-size: 15px; margin-bottom: 18px; color: var(--aksen); }
        .dg-k-pb { margin: 14px 0; border: 0; border-top: 1px dashed #bbb; }

        .dg-slides { display: grid; gap: 10px; margin-bottom: 14px; max-height: 46vh; overflow-y: auto; }
        .dg-slide {
          position: relative; padding: 14px 16px; border-radius: 12px;
          background: #0b1b2b; border: 1px solid rgba(0, 194, 255, 0.2); border-left: 4px solid #00c2ff;
        }
        .dg-slide::after { content: ""; position: absolute; top: -18px; right: -18px; width: 58px; height: 58px; border-radius: 50%; background: currentColor; opacity: 0.12; pointer-events: none; }
        .dg-slide { overflow: hidden; }
        .dg-slide-judul { color: #fff; }
        .dg-slide b { display: block; font-size: 14px; margin-bottom: 6px; }
        .dg-slide ul { margin: 0; padding-left: 18px; font-size: 12.5px; color: #cfe0ec; line-height: 1.55; }
        .dg-slide em { position: absolute; right: 12px; bottom: 8px; font-size: 10px; color: #7f9bb0; font-style: normal; }
        .dg-slide-judul { padding: 22px 16px; background: #081420; }
        .dg-slide-judul strong { display: block; font-size: 17px; }
        .dg-slide-judul span { display: block; margin-top: 6px; font-size: 12.5px; color: #2bd6ff; }

        .dg-warna { display: flex; flex-wrap: wrap; gap: 10px; }
        .dg-warna-btn {
          position: relative; width: 34px; height: 34px; padding: 0; border-radius: 50%;
          border: 2px solid rgba(255, 255, 255, 0.18); cursor: pointer;
          -webkit-tap-highlight-color: transparent; touch-action: manipulation;
          transition: transform 0.15s ease, box-shadow 0.2s ease, border-color 0.2s ease;
        }
        .dg-warna-btn:active { transform: scale(0.9); }
        .dg-warna-btn.aktif {
          border-color: #fff; transform: scale(1.08);
          box-shadow: 0 0 0 3px rgba(0, 194, 255, 0.45);
        }
        .dg-warna-kustom {
          display: grid; place-items: center; overflow: hidden;
          background: conic-gradient(#f43f5e, #f59e0b, #22c55e, #06b6d4, #6366f1, #f43f5e);
        }
        .dg-warna-kustom span { font-size: 18px; font-weight: 800; line-height: 1; color: #fff; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6); pointer-events: none; }
        .dg-warna-kustom input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }

        .dg-ganti { margin-bottom: 14px; }
        .dg-ganti .dg-field { margin-bottom: 12px; }

        .dg-unduh-judul { margin: 0 0 8px; font-size: 12.5px; font-weight: 600; color: #9fb4c4; }

        .dg-spin-kecil { width: 16px; height: 16px; border-radius: 50%; border: 2px solid rgba(4, 17, 26, 0.25); border-top-color: #04111a; animation: dgSpin 0.8s linear infinite; }

        @media (prefers-reduced-motion: reduce) {
          .dg-inline-wrap { animation-duration: 0.01ms !important; }
        }

        /* ---------- tampilan modern ---------- */
        .dg-sheet { border-radius: 22px; }
        .dg-jenis { border-radius: 18px; padding: 14px; }
        .dg-jenis-ikon { width: 46px; height: 46px; border-radius: 14px; color: #fff; background: #0e7fc0; }
        .dg-jenis:nth-of-type(2) .dg-jenis-ikon { background: #c2571c; }
        .dg-jenis:nth-of-type(3) .dg-jenis-ikon { background: #7c3aed; }
        .dg-jenis:nth-of-type(4) .dg-jenis-ikon { background: #15803d; }
        .dg-input { border-radius: 14px; }
        .dg-btn { border-radius: 999px; box-shadow: none; }

        /* ---------- pratinjau slide ---------- */
        .dg-slides { display: flex; flex-direction: column; gap: 10px; }
        .dg-cv { position: relative; overflow: hidden; container-type: inline-size; aspect-ratio: 16 / 9; border-radius: 12px; color: var(--j); }
        .dg-cv > * { position: absolute; box-sizing: border-box; margin: 0; }
        .dg-cv b { left: 6cqw; top: 5cqw; width: 80cqw; font-size: 5cqw; line-height: 1.15; }
        .dg-cv ol { padding: 0; list-style: none; counter-reset: p; color: var(--kt); font-size: 3cqw; line-height: 1.3; }
        .dg-cv li { counter-increment: p; }
        .dg-cv em { right: 3cqw; bottom: 2cqw; font-size: 2.2cqw; opacity: 0.6; }

        .dg-cv-sampul::after { content: ""; position: absolute; top: 0; right: 0; width: 37%; height: 100%; background: var(--a); }
        .dg-cv-sampul small { left: 6cqw; top: 9cqw; font-size: 2.2cqw; font-weight: 700; letter-spacing: 0.6cqw; color: var(--kt); }
        .dg-cv-sampul strong { left: 6cqw; top: 15cqw; width: 52cqw; font-size: 6cqw; line-height: 1.15; }
        .dg-cv-sampul span { left: 6cqw; bottom: 6cqw; width: 50cqw; font-size: 2.6cqw; color: var(--kt); }

        .dg-cv-0 ol { left: 6cqw; right: 6cqw; top: 16cqw; display: grid; grid-template-columns: 1fr 1fr; gap: 2cqw; }
        .dg-cv-0 li { padding: 2.5cqw; border-radius: 2cqw; background: var(--k); border-left: 1cqw solid var(--a); }

        .dg-cv-1::before { content: ""; position: absolute; inset: 0 auto 0 0; width: 35%; background: var(--a); }
        .dg-cv-1 b { top: 18cqw; width: 27cqw; left: 4cqw; color: #fff; }
        .dg-cv-1 ol { left: 40cqw; right: 4cqw; top: 6cqw; }
        .dg-cv-1 li { padding: 2cqw 0; border-bottom: 1px solid var(--k); }

        .dg-cv-2::before { content: ""; position: absolute; inset: 0 0 auto; height: 13cqw; background: var(--a); }
        .dg-cv-2 b { top: 3.5cqw; color: #fff; }
        .dg-cv-2 ol { left: 6cqw; right: 6cqw; top: 16cqw; }
        .dg-cv-2 li { margin-bottom: 1.5cqw; padding: 1.5cqw 3cqw; border-radius: 1.5cqw; background: var(--k); }
        .dg-cv-2 li:nth-child(even) { margin-left: 3cqw; }

        /* ---------- pratinjau sampul makalah ---------- */
        .dg-kertas .dg-k-cover { align-items: flex-start; text-align: left; border: 0; padding: 0; overflow: hidden; }
        .dg-kertas .dg-k-cover strong { align-self: stretch; margin: -18px -16px 40px; padding: 48px 20px 40px; color: #fff; background: radial-gradient(circle at 100% 0, rgba(255,255,255,0.22) 0 70px, transparent 71px), var(--aksen); font-size: 20px; line-height: 1.3; }
        .dg-kertas .dg-k-cover span { padding-left: 10px; border-left: 3px solid var(--aksen); }
      `}</style>

      <div className="dg-sheet">
        <div className="dg-bar">
          {tahap !== "pilih" && (
            <button type="button" className="dg-ib" onClick={kembali} aria-label="Kembali">
              <FiArrowLeft size={17} />
            </button>
          )}

          <div className="dg-title">{judulSheet}</div>
        </div>

        <div className="dg-body">
          {/* ---------- PILIH JENIS ---------- */}
          {tahap === "pilih" && (
            <>
              <p className="dg-sub">
                Pilih jenis dokumen. AI.Ind menyusun isinya, kamu tinggal unduh.
              </p>

              {JENIS.map((j) => {
                const Ikon = j.ikon;

                return (
                  <button
                    type="button"
                    key={j.id}
                    className="dg-jenis"
                    onClick={() => pilihJenis(j)}
                  >
                    <span className="dg-jenis-ikon"><Ikon size={21} /></span>
                    <span className="dg-jenis-isi">
                      <strong>{j.nama}</strong>
                      <small>
                        {j.ket} · {j.format.map((f) => NAMA_FORMAT[f]).join(" & ")}
                      </small>
                    </span>
                    <FiChevronRight size={18} />
                  </button>
                );
              })}
            </>
          )}

          {/* ---------- FORM ---------- */}
          {tahap === "form" && jenis && (
            <>
              {galat && <div className="dg-galat" role="alert">{galat}</div>}

              {jenis.isian.map((i) => (
                <div className="dg-field" key={i.k}>
                  <label htmlFor={`dg-${i.k}`}>
                    {i.label} {i.wajib && <i>*</i>}
                  </label>

                  {i.tipe === "area" ? (
                    <textarea
                      id={`dg-${i.k}`}
                      className="dg-input"
                      value={nilai[i.k] || ""}
                      placeholder={i.placeholder}
                      onChange={(e) => ubah(i.k, e.target.value)}
                    />
                  ) : i.tipe === "foto" ? (
                    <PilihFoto nilai={nilai[i.k]} onUbah={(v) => ubah(i.k, v)} />
                  ) : i.tipe === "warna" ? (
                    <PilihWarna
                      nilai={nilai[i.k] || i.awal}
                      onUbah={(v) => ubah(i.k, v)}
                    />
                  ) : i.tipe === "pilih" ? (
                    <select
                      id={`dg-${i.k}`}
                      className="dg-input"
                      value={nilai[i.k] || i.awal}
                      onChange={(e) => ubah(i.k, e.target.value)}
                    >
                      {i.pilihan.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`dg-${i.k}`}
                      className="dg-input"
                      type="text"
                      value={nilai[i.k] || ""}
                      placeholder={i.placeholder}
                      onChange={(e) => ubah(i.k, e.target.value)}
                    />
                  )}
                </div>
              ))}

              <button
                type="button"
                className="dg-btn"
                disabled={!lengkap}
                onClick={buatDenganAI}
              >
                Buat dengan AI
              </button>
            </>
          )}

          {/* ---------- MEMUAT ---------- */}
          {tahap === "memuat" && (
            <div className="dg-muat">
              <div className="dg-muat-ring" />
              <strong>AI.Ind sedang menyusun dokumenmu</strong>
              <small>Biasanya 10 sampai 40 detik. Jangan tutup layar ini.</small>
              <div className="dg-muat-bar"><span /></div>
            </div>
          )}

          {/* ---------- HASIL ---------- */}
          {tahap === "hasil" && dok && jenis && (
            <>
              {galat && <div className="dg-galat" role="alert">{galat}</div>}

              <Pratinjau dok={dok} />

              <div className="dg-ganti">
                {jenis.isian
                  .filter((i) => i.tipe === "warna" || i.tipe === "foto" || i.k === "tema" || i.k === "desain")
                  .map((i) => (
                    <div className="dg-field" key={i.k}>
                      <label>{i.k === "warna" ? "Ganti warna" : i.k === "foto" ? "Foto CV" : i.k === "desain" ? "Desain surat" : "Gaya latar"}</label>

                      {i.tipe === "foto" ? (
                        <PilihFoto nilai={nilai[i.k]} onUbah={(v) => ubahTampilan(i.k, v)} />
                      ) : i.tipe === "warna" ? (
                        <PilihWarna
                          nilai={nilai[i.k] || i.awal}
                          onUbah={(v) => ubahTampilan(i.k, v)}
                        />
                      ) : (
                        <select
                          className="dg-input"
                          value={nilai[i.k] || i.awal}
                          onChange={(e) => ubahTampilan(i.k, e.target.value)}
                        >
                          {i.pilihan.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  ))}
              </div>

              <p className="dg-unduh-judul">Unduh sebagai</p>

              <div className="dg-row" style={{ marginTop: 0 }}>
                {jenis.format.map((f) => (
                  <button
                    type="button"
                    key={f}
                    className="dg-btn"
                    disabled={!!unduh}
                    onClick={() => unduhFile(f)}
                  >
                    {unduh === f ? <span className="dg-spin-kecil" /> : <FiDownload size={17} />}
                    {NAMA_FORMAT[f]}
                  </button>
                ))}
              </div>

              <div className="dg-row">
                <button
                  type="button"
                  className="dg-btn dg-btn-ghost"
                  onClick={buatDenganAI}
                  disabled={!!unduh}
                >
                  <FiRefreshCw size={16} /> Buat ulang
                </button>
              </div>

              {info && <div className="dg-info">{info}</div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default DocumentGenerator;
