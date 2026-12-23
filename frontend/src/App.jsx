import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { AdMob } from "@capgo/capacitor-admob";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import About from "./pages/About";
import { initNotif } from "./notif"; // NOTIF

// Test Banner Ad Unit ID Google
const BANNER_AD_UNIT_ID = "ca-app-pub-3940256099942544/6300978111";

// Kunci penyimpanan halaman terakhir yang dibuka
const KUNCI_RUTE_TERAKHIR = "aiind_rute_terakhir";

// Baca halaman terakhir yang tersimpan (aman kalau storage gagal)
const bacaRuteTerakhir = () => {
  try {
    return localStorage.getItem(KUNCI_RUTE_TERAKHIR);
  } catch (err) {
    return null;
  }
};

function App() {
  const location = useLocation();
  const navigate = useNavigate();

  // Diambil sekali saat app pertama dibuka, sebelum sempat tertimpa
  const [ruteAwal] = useState(bacaRuteTerakhir);

  // NOTIF
  useEffect(() => {
    initNotif().catch((error) => console.error("Notif Error:", error));
  }, []);

  // Kembalikan ke halaman terakhir kalau app dibuka ulang
  // (misal setelah Android mematikan app di background)
  useEffect(() => {
    if (
      location.pathname === "/" &&
      ruteAwal &&
      ruteAwal !== "/" &&
      ruteAwal.startsWith("/")
    ) {
      navigate(ruteAwal, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Simpan halaman yang sedang dibuka setiap kali berpindah
  useEffect(() => {
    try {
      localStorage.setItem(
        KUNCI_RUTE_TERAKHIR,
        location.pathname + location.search
      );
    } catch (err) {
      // abaikan
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    const showBanner = async () => {
      // Jangan jalankan AdMob ketika dibuka melalui browser/Vite
      if (!Capacitor.isNativePlatform()) {
        console.log("AdMob: bukan aplikasi Android/iOS");
        return;
      }

      try {
        console.log("AdMob: memulai...");

        // Memulai AdMob SDK
        await AdMob.start();

        console.log("AdMob: SDK berhasil dimulai");

        // Membuat instance banner
        await AdMob.adCreate({
          adUnitId: BANNER_AD_UNIT_ID,
        });

        console.log("AdMob: banner berhasil dibuat");

        // Memuat iklan
        await AdMob.adLoad({
          id: 1,
        });

        console.log("AdMob: banner berhasil dimuat");

        // Menampilkan iklan
        await AdMob.adShow({
          id: 1,
        });

        console.log("AdMob: banner berhasil ditampilkan");
      } catch (error) {
        console.error("AdMob Error:", error);
      }
    };

    showBanner();
  }, []);

  return (
    <Routes>
      <Route path="/" element={<Home />} />

      <Route path="/login" element={<Login />} />

      <Route path="/register" element={<Register />} />

      {/* Halaman About utama */}
      <Route path="/about" element={<About />} />

      {/* Alihkan alamat About yang salah */}
      <Route
        path="/about d"
        element={<Navigate to="/about" replace />}
      />
    </Routes>
  );
}

export default App;