import { Row, Col } from "react-bootstrap";

import { FiX, FiImage, FiArrowDown } from "react-icons/fi";

import { useState, useEffect, useRef } from "react";

import { AdMob, BannerAd } from "@capgo/capacitor-admob";

import axios from "../api";
import { notifBalasan } from "../notif"; // NOTIF

import Header from "../components/Header";

import ChatBox from "../components/ChatBox";

import ChatInput from "../components/ChatInput";

import Loading from "../components/Loading";

import Typing from "../components/Typing";

import Sidebar from "../components/Sidebar";

import Welcome from "../components/Welcome";
import VideoGenerator from "../components/VideoGenerator";


// ==========================================
// ADMOB
// ==========================================
// Untuk memastikan tombol + tidak tertutup native
// AdMob saat debugging, sementara false.
// Kalau tombol + sudah stabil, bisa ubah ke true.
const AKTIFKAN_ADMOB = false;

// Kunci penyimpanan chat yang sedang dibuka (supaya tidak
// balik ke layar kosong saat aplikasi dibuka ulang)
const KUNCI_CHAT_AKTIF = "aiind_chat_aktif";

function Home() {
  // ==========================================
  // BERSIHKAN RESPONSE AI
  // ==========================================
  const bersihkanJawabanAI = (teks) => {
    if (!teks) return "";

    let hasil = String(teks);

    hasil = hasil.replace(
      /<think>[\s\S]*?<\/think>/gi,
      ""
    );

    hasil = hasil.replace(
      /<think>[\s\S]*$/gi,
      ""
    );

    hasil = hasil.replace(
      /<\/?think>/gi,
      ""
    );

    hasil = hasil.replace(
      /^(Here's|Heres|Here is)\s+a\s+thinking\s+process\s*:[\s\S]*$/i,
      ""
    );

    hasil = hasil.replace(
      /\n{3,}/g,
      "\n\n"
    );

    return hasil.trim();
  };

  // ==========================================
  // STATE
  // ==========================================
  const [message, setMessage] = useState("");
  const [videoGeneratorTerbuka, setVideoGeneratorTerbuka] = useState(false);
  const [messages, setMessages] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  const fileInputRef = useRef(null);

  const [history, setHistory] = useState([]);
  // Percakapan yang sedang menunggu jawaban AI (bisa lebih dari satu)
  const [pendingIds, setPendingIds] = useState([]);
  const [pageLoading, setPageLoading] = useState(true);
  const [currentChatId, setCurrentChatId] = useState(null);

  // ==========================================
  // REF
  // ==========================================
  const activeHistoryIdRef = useRef(null);
  const historyLoadedRef = useRef(false);
  const historySaveTimeoutRef = useRef(null);
  const chatEndRef = useRef(null);
  const messagesRef = useRef(null);
  const [tampilTombolBawah, setTampilTombolBawah] = useState(false);
  const historyRef = useRef([]);
  const resumeJalanRef = useRef(false);

  // Riwayat terbaru, dipakai untuk menyimpan saat aplikasi ditinggalkan
  historyRef.current = history;

  // "loading" hanya berlaku untuk percakapan yang sedang dibuka,
  // jadi pindah ke chat baru tidak ikut menunggu jawaban chat lama.
  const loading = pendingIds.includes(
    String(activeHistoryIdRef.current)
  );

  // ==========================================
  // USER KEY
  // ==========================================
  const getUserKey = (user) => {
    if (!user) return null;

    const identifier =
      user.email ||
      user.id ||
      user.googleId ||
      user.nama;

    if (!identifier) {
      return null;
    }

    return `history_${String(identifier)
      .trim()
      .toLowerCase()}`;
  };

  // ==========================================
  // CHAT KEY
  // ==========================================
  const getChatKey = (chat) => {
    if (!chat) return null;

    if (
      chat.chatId !== undefined &&
      chat.chatId !== null
    ) {
      return `backend_${String(chat.chatId)}`;
    }

    if (
      chat.id !== undefined &&
      chat.id !== null
    ) {
      return `local_${String(chat.id)}`;
    }

    if (
      Array.isArray(chat.messages) &&
      chat.messages.length > 0
    ) {
      const first = chat.messages[0];

      const text =
        first?.content ||
        first?.text ||
        first?.message ||
        "";

      if (text) {
        return `content_${String(text)
          .trim()
          .toLowerCase()
          .slice(0, 150)}`;
      }
    }

    return `title_${String(
      chat.title || "Percakapan baru"
    )
      .trim()
      .toLowerCase()}`;
  };

  // ==========================================
  // CLEAN HISTORY
  // ==========================================
  const cleanHistory = (list) => {
    if (!Array.isArray(list)) {
      return [];
    }

    const map = new Map();

    list.forEach((chat, index) => {
      if (!chat) return;

      const key = getChatKey(chat);

      if (!key) return;

      const normalized = {
        ...chat,

        id:
          chat.id ??
          chat.chatId ??
          `local_${Date.now()}_${index}`,

        chatId:
          chat.chatId !== undefined &&
          chat.chatId !== null
            ? Number(chat.chatId)
            : null,

        title:
          chat.title ||
          "Percakapan baru",

        messages:
          Array.isArray(chat.messages)
            ? chat.messages
            : [],

        updatedAt:
          chat.updatedAt ||
          chat.createdAt ||
          Date.now(),
      };

      const existing = map.get(key);

      if (!existing) {
        map.set(key, normalized);
        return;
      }

      const existingLength =
        Array.isArray(existing.messages)
          ? existing.messages.length
          : 0;

      const currentLength =
        normalized.messages.length;

      const existingTime = Number(
        existing.updatedAt || 0
      );

      const currentTime = Number(
        normalized.updatedAt || 0
      );

      if (
        currentLength > existingLength ||
        currentTime > existingTime
      ) {
        map.set(key, normalized);
      }
    });

    return Array.from(map.values()).sort(
      (a, b) =>
        Number(b.updatedAt || 0) -
        Number(a.updatedAt || 0)
    );
  };

  // ==========================================
  // LOAD USER HISTORY
  // ==========================================
  useEffect(() => {
    const loadHistory = () => {
      try {
        const savedUser =
          localStorage.getItem("user");

        if (!savedUser) {
          setHistory([]);
          historyLoadedRef.current = true;
          return;
        }

        const user = JSON.parse(savedUser);
        const userKey = getUserKey(user);

        if (!userKey) {
          setHistory([]);
          historyLoadedRef.current = true;
          return;
        }

        const savedHistory =
          localStorage.getItem(userKey);

        if (!savedHistory) {
          setHistory([]);
          historyLoadedRef.current = true;
          return;
        }

        const parsed = JSON.parse(savedHistory);
        const cleaned =
          siapkanHistoryUntukDisimpan(
            cleanHistory(parsed)
          );

        setHistory(cleaned);

        localStorage.setItem(
          userKey,
          JSON.stringify(cleaned)
        );

        historyLoadedRef.current = true;
      } catch (error) {
        console.error(
          "History load error:",
          error
        );

        setHistory([]);
        historyLoadedRef.current = true;
      }
    };

    loadHistory();

    window.addEventListener(
      "storage",
      loadHistory
    );

    window.addEventListener(
      "aiind-user-updated",
      loadHistory
    );

    return () => {
      window.removeEventListener(
        "storage",
        loadHistory
      );

      window.removeEventListener(
        "aiind-user-updated",
        loadHistory
      );
    };
  }, []);

  // ==========================================
  // HISTORY UPDATE DARI SIDEBAR
  // ==========================================
  useEffect(() => {
    const handleHistoryUpdate = (event) => {
      const incoming =
        event.detail?.history;

      if (!Array.isArray(incoming)) {
        return;
      }

      const cleaned =
        cleanHistory(incoming);

      setHistory(cleaned);
    };

    window.addEventListener(
      "aiind-history-updated",
      handleHistoryUpdate
    );

    return () => {
      window.removeEventListener(
        "aiind-history-updated",
        handleHistoryUpdate
      );
    };
  }, []);

  // ==========================================
  // AUTO SAVE HISTORY
  // ==========================================
  useEffect(() => {
    if (!historyLoadedRef.current) {
      return;
    }

    const savedUser =
      localStorage.getItem("user");

    if (!savedUser) {
      return;
    }

    let user;

    try {
      user = JSON.parse(savedUser);
    } catch {
      return;
    }

    const userKey = getUserKey(user);

    if (!userKey) {
      return;
    }

    const cleaned = siapkanHistoryUntukDisimpan(
      cleanHistory(history)
    );

    if (historySaveTimeoutRef.current) {
      clearTimeout(
        historySaveTimeoutRef.current
      );
    }

    historySaveTimeoutRef.current =
      setTimeout(() => {
        try {
          localStorage.setItem(
            userKey,
            JSON.stringify(cleaned)
          );
        } catch (error) {
          console.error(
            "Gagal menyimpan history:",
            error
          );

          // Penyimpanan penuh: simpan teksnya saja
          // tanpa gambar supaya riwayat tidak hilang.
          try {
            localStorage.setItem(
              userKey,
              JSON.stringify(
                siapkanHistoryUntukDisimpan(
                  cleaned,
                  true
                )
              )
            );
          } catch (error2) {
            console.error(
              "Gagal menyimpan history (tanpa gambar):",
              error2
            );
          }
        }
      }, 200);

    return () => {
      if (historySaveTimeoutRef.current) {
        clearTimeout(
          historySaveTimeoutRef.current
        );
      }
    };
  }, [history]);

  // ==========================================
  // AUTO SAVE CHAT AKTIF
  // ==========================================
  useEffect(() => {
    if (
      !historyLoadedRef.current ||
      messages.length === 0
    ) {
      return;
    }

    try {
      const savedUser =
        localStorage.getItem("user");

      if (!savedUser) {
        return;
      }

      const user = JSON.parse(savedUser);
      const userKey = getUserKey(user);

      if (!userKey) {
        return;
      }

      if (!activeHistoryIdRef.current) {
        activeHistoryIdRef.current =
          `local_${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 8)}`;
      }

      const historyId =
        activeHistoryIdRef.current;

      const firstUserMessage =
        messages.find(
          (item) => item?.role === "user"
        );

      const title =
        firstUserMessage?.content
          ?.trim()
          ?.slice(0, 80) ||
        "Percakapan baru";

      const updatedChat = {
        id: historyId,

        chatId:
          currentChatId !== null &&
          currentChatId !== undefined
            ? Number(currentChatId)
            : null,

        title,

        messages: [...messages],

        updatedAt: Date.now(),
      };

      setHistory((prev) => {
        const cleaned = cleanHistory(prev);

        const existingIndex =
          cleaned.findIndex(
            (chat) =>
              String(chat.id) ===
              String(historyId)
          );

        let newHistory;

        if (existingIndex >= 0) {
          newHistory = [...cleaned];

          newHistory[existingIndex] =
            updatedChat;
        } else {
          const withoutDuplicate =
            cleaned.filter(
              (chat) =>
                getChatKey(chat) !==
                getChatKey(updatedChat)
            );

          newHistory = [
            updatedChat,
            ...withoutDuplicate,
          ];
        }

        return cleanHistory(newHistory);
      });
    } catch (error) {
      console.error(
        "Auto history error:",
        error
      );
    }
  }, [messages, currentChatId]);

  // ==========================================
  // SIMPAN CHAT YANG SEDANG DIBUKA
  // ==========================================
  useEffect(() => {
    if (messages.length === 0) return;

    const historyId = activeHistoryIdRef.current;

    if (!historyId) return;

    try {
      localStorage.setItem(
        KUNCI_CHAT_AKTIF,
        JSON.stringify({
          historyId: String(historyId),
          chatId:
            currentChatId !== null &&
            currentChatId !== undefined
              ? Number(currentChatId)
              : null,
        })
      );
    } catch (error) {
      // abaikan
    }
  }, [messages, currentChatId]);

  // ==========================================
  // PULIHKAN CHAT TERAKHIR SAAT APLIKASI DIBUKA
  // (misal setelah Android mematikan app di background)
  // ==========================================
  useEffect(() => {
    try {
      const tersimpan = JSON.parse(
        localStorage.getItem(KUNCI_CHAT_AKTIF) ||
          "null"
      );

      if (!tersimpan?.historyId) return;

      const savedUser =
        localStorage.getItem("user");

      if (!savedUser) return;

      const userKey = getUserKey(
        JSON.parse(savedUser)
      );

      if (!userKey) return;

      const riwayat = cleanHistory(
        JSON.parse(
          localStorage.getItem(userKey) || "[]"
        )
      );

      const chat = riwayat.find(
        (c) =>
          String(c.id) ===
          String(tersimpan.historyId)
      );

      if (!chat || chat.messages.length === 0) {
        return;
      }

      activeHistoryIdRef.current = chat.id;

      setCurrentChatId(
        chat.chatId !== null &&
          chat.chatId !== undefined
          ? Number(chat.chatId)
          : null
      );

      setMessages(chat.messages);
    } catch (error) {
      console.error(
        "Gagal memulihkan chat terakhir:",
        error
      );
    }
  }, []);

  // ==========================================
  // TERIMA CHAT DARI SIDEBAR
  // ==========================================
  useEffect(() => {
    const handleLoadChat = (event) => {
      const detail =
        event.detail || {};

      if (
        detail.historyId !== undefined &&
        detail.historyId !== null
      ) {
        activeHistoryIdRef.current =
          detail.historyId;
      }

      if (
        detail.chatId !== undefined &&
        detail.chatId !== null
      ) {
        setCurrentChatId(
          Number(detail.chatId)
        );
      } else {
        setCurrentChatId(null);
      }
    };

    window.addEventListener(
      "aiind-load-chat",
      handleLoadChat
    );

    return () => {
      window.removeEventListener(
        "aiind-load-chat",
        handleLoadChat
      );
    };
  }, []);

  // ==========================================
  // VIEWPORT HEIGHT
  // ==========================================
  useEffect(() => {
    const setViewportHeight = () => {
      const height =
        window.visualViewport?.height ||
        window.innerHeight;

      document.documentElement.style.setProperty(
        "--app-height",
        `${height}px`
      );
    };

    setViewportHeight();

    window.addEventListener(
      "resize",
      setViewportHeight
    );

    window.addEventListener(
      "orientationchange",
      setViewportHeight
    );

    window.visualViewport?.addEventListener(
      "resize",
      setViewportHeight
    );

    return () => {
      window.removeEventListener(
        "resize",
        setViewportHeight
      );

      window.removeEventListener(
        "orientationchange",
        setViewportHeight
      );

      window.visualViewport?.removeEventListener(
        "resize",
        setViewportHeight
      );
    };
  }, []);

  // ==========================================
  // ADMOB
  // ==========================================
  useEffect(() => {
    let banner = null;

    const resetBannerHeight = () => {
      document.documentElement.style.setProperty(
        "--admob-banner-height",
        "0px"
      );
    };

    resetBannerHeight();

    const platform =
      window.Capacitor?.getPlatform?.();

    if (
      AKTIFKAN_ADMOB &&
      (platform === "android" ||
        platform === "ios")
    ) {
      document.documentElement.style.setProperty(
        "--admob-banner-height",
        "60px"
      );
    }

    const handleBannerSize = (event) => {
      const height =
        event?.detail?.size?.height ||
        event?.detail?.height ||
        0;

      if (height > 0) {
        document.documentElement.style.setProperty(
          "--admob-banner-height",
          `${height}px`
        );
      }
    };

    document.addEventListener(
      "admob.banner.size",
      handleBannerSize
    );

    const tampilkanBanner = async () => {
      try {
        await AdMob.start();

        banner = new BannerAd({
          adUnitId:
            "ca-app-pub-5699049952148750/4400311367",
          position: "bottom",
        });

        await banner.show();

        console.log(
          "Banner AdMob berhasil ditampilkan"
        );
      } catch (error) {
        console.error(
          "AdMob error:",
          error
        );

        resetBannerHeight();
      }
    };

    if (AKTIFKAN_ADMOB) {
      tampilkanBanner();
    } else {
      console.log(
        "AdMob dimatikan sementara untuk debugging tombol +."
      );
    }

    return () => {
      document.removeEventListener(
        "admob.banner.size",
        handleBannerSize
      );

      resetBannerHeight();

      if (banner) {
        banner.hide().catch(() => {});
      }
    };
  }, []);

  // ==========================================
  // IMAGE
  // ==========================================
  const pilihGambar = (event) => {
    const input = event?.target;
    const file = input?.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert(
        "Silakan pilih file gambar."
      );

      event.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert(
        "Ukuran gambar maksimal 10 MB."
      );

      event.target.value = "";
      return;
    }

    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }

    setSelectedImage(file);

    const previewUrl =
      URL.createObjectURL(file);

    setImagePreview(previewUrl);
  };

  const hapusGambar = () => {
    setSelectedImage(null);

    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }

    setImagePreview(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // ==========================================
  // AUTO SCROLL
  // ==========================================
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages.length, loading]);

  // ==========================================
  // TOMBOL PANAH SCROLL KE BAWAH
  // Muncul kalau posisi chat tidak di paling bawah.
  // Sekali tekan, chat meluncur otomatis ke pesan terakhir.
  // ==========================================
  const cekPosisiScroll = () => {
    const el = messagesRef.current;

    if (!el) return;

    const jarak =
      el.scrollHeight - el.scrollTop - el.clientHeight;

    setTampilTombolBawah(jarak > 160);
  };

  const scrollKeBawah = () => {
    const el = messagesRef.current;

    if (!el) return;

    el.scrollTo({
      top: el.scrollHeight,
      behavior: "smooth",
    });
  };

  useEffect(() => {
    // tunggu auto scroll selesai dulu baru cek posisi
    const timer = setTimeout(cekPosisiScroll, 450);

    return () => clearTimeout(timer);
  }, [messages, loading]);

  // ==========================================
  // PAGE LOADING
  // ==========================================
  useEffect(() => {
    const timer = setTimeout(() => {
      setPageLoading(false);
    }, 1800);

    return () => clearTimeout(timer);
  }, []);

  // ==========================================
  // CLEAN IMAGE URL
  // ==========================================
  useEffect(() => {
    return () => {
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  // ==========================================
  // CHAT BARU
  // ==========================================
  const chatBaru = () => {
    setMessages([]);
    setCurrentChatId(null);
    activeHistoryIdRef.current = null;
    hapusGambar();
    setMessage("");

    try {
      localStorage.removeItem(KUNCI_CHAT_AKTIF);
    } catch (error) {
      // abaikan
    }
  };

  // ==========================================
  // FILE TO BASE64
  // ==========================================
  const fileToBase64 = (file) => {
    return new Promise(
      (resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
          resolve(reader.result);
        };

        reader.onerror = () => {
          reject(
            new Error(
              "Gagal membaca gambar."
            )
          );
        };

        reader.readAsDataURL(file);
      }
    );
  };

  // ==========================================
  // KOMPRES GAMBAR
  // Semua gambar diubah jadi JPEG yang lebih kecil.
  // - Versi besar (1280px) dikirim ke AI
  // - Versi kecil (thumbnail) dipakai untuk tampilan
  //   & riwayat, supaya localStorage tidak penuh
  // ==========================================
  const kompresGambar = (
    file,
    maxSide = 1280,
    quality = 0.8
  ) => {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        try {
          const skala = Math.min(
            1,
            maxSide /
              Math.max(img.width, img.height)
          );

          const w = Math.max(
            1,
            Math.round(img.width * skala)
          );

          const h = Math.max(
            1,
            Math.round(img.height * skala)
          );

          const canvas =
            document.createElement("canvas");

          canvas.width = w;
          canvas.height = h;

          const ctx = canvas.getContext("2d");

          // Latar putih supaya PNG transparan tidak jadi hitam
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          URL.revokeObjectURL(url);

          resolve(
            canvas.toDataURL(
              "image/jpeg",
              quality
            )
          );
        } catch (error) {
          URL.revokeObjectURL(url);
          reject(error);
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);

        reject(
          new Error("Gagal membaca gambar.")
        );
      };

      img.src = url;
    });
  };

  // ==========================================
  // BERSIHKAN GAMBAR UNTUK DISIMPAN
  // - blob: URL sudah tidak berlaku setelah aplikasi
  //   dibuka ulang, jadi dibuang
  // - gambar besar dibuang agar tidak memenuhi
  //   localStorage (batas sekitar 5 MB)
  // ==========================================
  const MAKS_GAMBAR_SIMPAN = 120000;

  const gambarBolehDisimpan = (image) => {
    if (typeof image !== "string") return false;
    if (!image.startsWith("data:image/")) return false;
    return image.length <= MAKS_GAMBAR_SIMPAN;
  };

  const siapkanHistoryUntukDisimpan = (
    list,
    tanpaGambar = false
  ) => {
    if (!Array.isArray(list)) return [];

    return list.map((chat) => {
      if (!chat || !Array.isArray(chat.messages)) {
        return chat;
      }

      return {
        ...chat,

        messages: chat.messages.map((msg) => {
          if (tanpaGambar && msg?.dokumen?.nilai?.foto) {
            return {
              ...msg,
              dokumen: {
                ...msg.dokumen,
                nilai: { ...msg.dokumen.nilai, foto: "" },
              },
            };
          }

          if (!msg || !msg.image) return msg;

          if (
            tanpaGambar ||
            !gambarBolehDisimpan(msg.image)
          ) {
            return { ...msg, image: null };
          }

          return msg;
        }),
      };
    });
  };

  // ==========================================
  // PERMINTAAN KE AI (PER PERCAKAPAN)
  // - Jawaban selalu masuk ke percakapan asalnya,
  //   bukan ke percakapan yang sedang dibuka.
  // - Kalau aplikasi ditinggalkan saat AI menjawab,
  //   permintaan dikirim ulang begitu aplikasi aktif lagi.
  // - Kalau aplikasi benar-benar tertutup, permintaan
  //   yang belum terjawab dilanjutkan saat dibuka lagi.
  // ==========================================
  const tambahPending = (historyId) => {
    const id = String(historyId);

    setPendingIds((prev) =>
      prev.includes(id) ? prev : [...prev, id]
    );
  };

  const hapusPending = (historyId) => {
    const id = String(historyId);

    setPendingIds((prev) =>
      prev.filter((item) => item !== id)
    );
  };

  // Daftar permintaan yang belum terjawab, disimpan di perangkat
  const kunciPendingDisk = () => {
    try {
      const savedUser = localStorage.getItem("user");

      if (!savedUser) return null;

      const userKey = getUserKey(JSON.parse(savedUser));

      return userKey ? `${userKey}_pending` : null;
    } catch {
      return null;
    }
  };

  const bacaPendingDisk = () => {
    const kunci = kunciPendingDisk();

    if (!kunci) return [];

    try {
      const data = JSON.parse(
        localStorage.getItem(kunci) || "[]"
      );

      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  };

  const tulisPendingDisk = (daftar) => {
    const kunci = kunciPendingDisk();

    if (!kunci) return;

    try {
      if (daftar.length > 0) {
        localStorage.setItem(
          kunci,
          JSON.stringify(daftar)
        );
      } else {
        localStorage.removeItem(kunci);
      }
    } catch (error) {
      console.error(
        "Gagal menyimpan permintaan tertunda:",
        error
      );
    }
  };

  const simpanPendingDisk = (item) => {
    tulisPendingDisk([
      ...bacaPendingDisk().filter(
        (x) =>
          String(x?.historyId) !==
          String(item.historyId)
      ),
      item,
    ]);
  };

  const hapusPendingDisk = (historyId) => {
    tulisPendingDisk(
      bacaPendingDisk().filter(
        (x) =>
          String(x?.historyId) !==
          String(historyId)
      )
    );
  };

  // Simpan riwayat ke perangkat saat itu juga
  const simpanHistoryKeDisk = (list) => {
    try {
      const savedUser = localStorage.getItem("user");

      if (!savedUser) return;

      const userKey = getUserKey(JSON.parse(savedUser));

      if (!userKey) return;

      const siap = siapkanHistoryUntukDisimpan(
        cleanHistory(list)
      );

      try {
        localStorage.setItem(
          userKey,
          JSON.stringify(siap)
        );
      } catch {
        try {
          localStorage.setItem(
            userKey,
            JSON.stringify(
              siapkanHistoryUntukDisimpan(siap, true)
            )
          );
        } catch (error2) {
          console.error(
            "Gagal menyimpan history:",
            error2
          );
        }
      }
    } catch (error) {
      console.error("Simpan history error:", error);
    }
  };

  // Tunggu sampai aplikasi aktif lagi dan ada internet
  const tungguAplikasiAktif = () =>
    new Promise((resolve) => {
      const siap = () =>
        document.visibilityState === "visible" &&
        navigator.onLine !== false;

      if (siap()) {
        setTimeout(resolve, 1500);
        return;
      }

      const bersih = () => {
        document.removeEventListener(
          "visibilitychange",
          cek
        );
        document.removeEventListener("resume", cek);
        window.removeEventListener("online", cek);
        window.removeEventListener("focus", cek);
      };

      const cek = () => {
        if (!siap()) return;

        bersih();
        setTimeout(resolve, 800);
      };

      document.addEventListener(
        "visibilitychange",
        cek
      );
      document.addEventListener("resume", cek);
      window.addEventListener("online", cek);
      window.addEventListener("focus", cek);
    });

  // Kirim ke backend. Kalau gagal karena aplikasi sempat
  // ditinggalkan atau internet putus, coba lagi otomatis.
  const kirimKeBackend = async (payload) => {
    let pernahTersembunyi =
      document.visibilityState === "hidden";

    const tandai = () => {
      if (document.visibilityState === "hidden") {
        pernahTersembunyi = true;
      }
    };

    document.addEventListener(
      "visibilitychange",
      tandai
    );

    try {
      let percobaan = 0;

      while (true) {
        try {
          return await axios.post("/chat", payload);
        } catch (err) {
          const gagalJaringan =
            !err.response &&
            (err.request ||
              err.code === "ERR_NETWORK" ||
              /network/i.test(err.message || ""));

          const bolehUlang =
            gagalJaringan &&
            (pernahTersembunyi ||
              navigator.onLine === false);

          if (bolehUlang && percobaan < 3) {
            percobaan += 1;
            await tungguAplikasiAktif();
            continue;
          }

          throw err;
        }
      }
    } finally {
      document.removeEventListener(
        "visibilitychange",
        tandai
      );
    }
  };

  // Taruh pesan ke percakapan asalnya
  const taruhPesan = (
    historyId,
    pesan,
    chatIdBaru
  ) => {
    const punyaChatId =
      chatIdBaru !== undefined &&
      chatIdBaru !== null;

    const masihDibuka =
      String(activeHistoryIdRef.current) ===
      String(historyId);

    if (masihDibuka) {
      if (punyaChatId) {
        setCurrentChatId(Number(chatIdBaru));
      }

      setMessages((prev) => [...prev, pesan]);

      requestAnimationFrame(() => {
        chatEndRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "end",
        });
      });

      return;
    }

    // Percakapan sudah ditinggalkan (misal pindah ke chat baru):
    // jawaban dimasukkan ke riwayat percakapan itu saja.
    setHistory((prev) => {
      const daftar = cleanHistory(prev);

      const index = daftar.findIndex(
        (chat) =>
          String(chat.id) === String(historyId)
      );

      // Percakapan sudah dihapus pengguna
      if (index < 0) return prev;

      const lama = daftar[index];

      const baru = {
        ...lama,

        chatId: punyaChatId
          ? Number(chatIdBaru)
          : lama.chatId,

        messages: [...lama.messages, pesan],

        updatedAt: Date.now(),
      };

      const salinan = [...daftar];

      salinan[index] = baru;

      return cleanHistory(salinan);
    });
  };

  const buatIdPesan = (awalan) =>
    `${awalan}_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;

  const jalankanPermintaan = async (
    historyId,
    payload
  ) => {
    tambahPending(historyId);

    try {
      const res = await kirimKeBackend(payload);

      const jawabanAI = bersihkanJawabanAI(
        res.data?.reply
      );

      taruhPesan(
        historyId,
        {
          id: buatIdPesan("assistant"),
          role: "assistant",
          content:
            jawabanAI ||
            "AI tidak memberikan jawaban.",

          // Sumber jawaban untuk badge di ChatMessage
          // ("kamus" | "koreksi" | "ai"), dikirim oleh backend
          sumber: res.data?.sumber,
        },
        res.data?.chat_id
      );

      // NOTIF: muncul hanya kalau AI.Ind sedang tidak dibuka
      notifBalasan(jawabanAI || "Balasan sudah masuk.").catch(
        (error) => console.error("Notif Error:", error)
      );
    } catch (err) {
      console.error("Kirim pesan error:", err);

      let errorMessage =
        "Terjadi kesalahan saat menghubungi AI.";

      if (err.response) {
        const backendError =
          err.response?.data?.error ||
          err.response?.data?.message;

        errorMessage =
          backendError ||
          `Backend mengembalikan error ${err.response.status}.`;
      } else if (err.request) {
        errorMessage =
          "Backend tidak dapat dihubungi. Periksa koneksi internet atau status server.";
      } else if (err.message) {
        errorMessage = err.message;
      }

      taruhPesan(
        historyId,
        {
          id: buatIdPesan("error"),
          role: "assistant",
          content: errorMessage,
        },
        null
      );
    } finally {
      hapusPendingDisk(historyId);
      hapusPending(historyId);
    }
  };

  // ==========================================
  // SIMPAN SAAT APLIKASI DITINGGALKAN
  // ==========================================
  useEffect(() => {
    const simpanSekarang = () => {
      if (!historyLoadedRef.current) return;

      simpanHistoryKeDisk(historyRef.current);
    };

    const saatBerubah = () => {
      if (document.visibilityState === "hidden") {
        simpanSekarang();
      }
    };

    document.addEventListener(
      "visibilitychange",
      saatBerubah
    );
    document.addEventListener("pause", simpanSekarang);
    window.addEventListener("pagehide", simpanSekarang);

    return () => {
      document.removeEventListener(
        "visibilitychange",
        saatBerubah
      );
      document.removeEventListener(
        "pause",
        simpanSekarang
      );
      window.removeEventListener(
        "pagehide",
        simpanSekarang
      );
    };
  }, []);

  // ==========================================
  // LANJUTKAN PERMINTAAN YANG BELUM TERJAWAB
  // (misal aplikasi sempat tertutup saat AI menjawab)
  // ==========================================
  useEffect(() => {
    if (resumeJalanRef.current) return;

    resumeJalanRef.current = true;

    const daftar = bacaPendingDisk();

    if (daftar.length === 0) return;

    let riwayat = [];

    try {
      const savedUser = localStorage.getItem("user");
      const userKey = savedUser
        ? getUserKey(JSON.parse(savedUser))
        : null;

      if (userKey) {
        riwayat = cleanHistory(
          JSON.parse(
            localStorage.getItem(userKey) || "[]"
          )
        );
      }
    } catch {
      riwayat = [];
    }

    const lanjut = daftar.filter((item) => {
      if (!item || !item.payload) return false;

      const umur =
        Date.now() - Number(item.startedAt || 0);

      if (umur > 10 * 60 * 1000) return false;

      const chat = riwayat.find(
        (c) =>
          String(c.id) === String(item.historyId)
      );

      if (!chat) return false;

      const terakhir =
        chat.messages[chat.messages.length - 1];

      // Kalau pesan terakhir bukan dari pengguna,
      // berarti sudah terjawab.
      return terakhir?.role === "user";
    });

    tulisPendingDisk(lanjut);

    lanjut.forEach((item) => {
      jalankanPermintaan(
        item.historyId,
        item.payload
      );
    });
  }, []);

  // ==========================================
  // KIRIM PESAN
  // ==========================================
  const kirimPesan = async () => {
    if (
      (!message.trim() && !selectedImage) ||
      loading
    ) {
      return;
    }

    const savedUser =
      localStorage.getItem("user");

    let currentUser = {};

    try {
      currentUser = savedUser
        ? JSON.parse(savedUser)
        : {};
    } catch (error) {
      console.error(
        "Data user tidak valid:",
        error
      );

      currentUser = {};
    }

    const userId = Number(
      currentUser?.id
    );

    if (
      !Number.isInteger(userId) ||
      userId <= 0
    ) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "Sesi login kamu tidak valid. Silakan logout lalu login kembali.",
        },
      ]);

      return;
    }

    const pesanText =
      message.trim() ||
      "Tolong analisis gambar ini.";

    const imageFile =
      selectedImage;

    const userMessageId =
      `user_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 8)}`;

    if (!activeHistoryIdRef.current) {
      activeHistoryIdRef.current =
        `local_${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 8)}`;
    }

    // Percakapan tempat pesan ini dikirim. Jawaban AI
    // akan kembali ke percakapan ini, apa pun yang
    // dibuka pengguna selagi menunggu.
    const historyId =
      activeHistoryIdRef.current;

    const chatIdAwal = currentChatId
      ? Number(currentChatId)
      : null;

    let payload;

    try {
      tambahPending(historyId);

      // Kompres dulu SEBELUM pesan ditampilkan.
      // thumbnail = untuk tampilan & riwayat
      // imageBase64 = untuk dikirim ke AI
      let imageBase64 = null;
      let thumbnail = null;

      if (imageFile) {
        thumbnail = await kompresGambar(
          imageFile,
          400,
          0.6
        );

        imageBase64 = await kompresGambar(
          imageFile,
          2000,
          0.88
        );
      }

      const userMessage = {
        id: userMessageId,
        role: "user",
        content: pesanText,
        image: thumbnail,
      };

      setMessages((prev) => [
        ...prev,
        userMessage,
      ]);

      setMessage("");

      requestAnimationFrame(() => {
        chatEndRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "end",
        });
      });

      if (imageFile) {
        hapusGambar();
      }

      payload = {
        message: pesanText,
        user_id: userId,
        chat_id: chatIdAwal,
        image: imageBase64,
      };

      // Catat permintaan ini di perangkat supaya bisa
      // dilanjutkan kalau aplikasi tertutup sebelum
      // jawaban datang.
      simpanPendingDisk({
        historyId: String(historyId),
        startedAt: Date.now(),
        payload: {
          ...payload,
          image:
            imageBase64 &&
            imageBase64.length <= 700000
              ? imageBase64
              : null,
        },
      });
    } catch (err) {
      console.error(
        "Siapkan pesan error:",
        err
      );

      hapusPending(historyId);

      setMessages((prev) => [
        ...prev,
        {
          id: buatIdPesan("error"),
          role: "assistant",
          content:
            err?.message ||
            "Gagal menyiapkan pesan.",
        },
      ]);

      return;
    }

    await jalankanPermintaan(historyId, payload);
  };

  // ==========================================
  // DOKUMEN DI DALAM CHAT (tanpa modal)
  // ==========================================

  const bukaDokumen = () => {
    if (!activeHistoryIdRef.current) {
      activeHistoryIdRef.current = buatIdPesan("local");
    }

    const historyId = activeHistoryIdRef.current;

    setMessages((prev) => {
      const terakhir = prev[prev.length - 1];

      // Jangan menumpuk kartu kosong
      if (terakhir?.dokumen && !terakhir.dokumen.data) return prev;

      return [
        ...prev,
        {
          id: buatIdPesan("dokumen"),
          role: "assistant",
          content: "",
          dokumen: { historyId: String(historyId) },
        },
      ];
    });
  };

  // Simpan isi kartu dokumen ke percakapan asalnya,
  // walaupun pengguna sudah pindah ke chat lain.
  const simpanDokumen = (idPesan, dokumen, ringkas) => {
    const perbarui = (daftar) => {
      const i = daftar.findIndex((m) => m.id === idPesan);
      if (i < 0) return daftar;

      const baru = [...daftar];
      baru[i] = { ...baru[i], dokumen };

      // Catat permintaan pengguna di atas kartu
      if (ringkas) {
        const idUser = `${idPesan}_user`;
        const pesan = { id: idUser, role: "user", content: ringkas };
        const u = baru.findIndex((m) => m.id === idUser);

        if (u >= 0) baru[u] = pesan;
        else baru.splice(i, 0, pesan);
      }

      return baru;
    };

    if (String(activeHistoryIdRef.current) === String(dokumen.historyId)) {
      setMessages(perbarui);
      return;
    }

    setHistory((prev) =>
      prev.map((chat) =>
        String(chat.id) === String(dokumen.historyId)
          ? { ...chat, messages: perbarui(chat.messages), updatedAt: Date.now() }
          : chat
      )
    );
  };

  // ==========================================
  // LOADING
  // ==========================================
  if (pageLoading) {
    return <Loading />;
  }

  // ==========================================
  // RENDER
  // ==========================================
  return (
    <>
      <style>{`
        * {
          box-sizing: border-box;
        }

        .home-page {
          width: 100%;
          min-height: var(--app-height, 100dvh);
          height: var(--app-height, 100dvh);
          display: flex;
          overflow: hidden;
          color: #fff;

          background:
            radial-gradient(
              circle at 50% -20%,
              rgba(0,194,255,.09),
              transparent 35%
            ),
            #081420;
        }

        .home-main {
          flex: 1;
          min-width: 0;
          min-height: 0;
          height: 100%;
          display: flex;
          flex-direction: column;
          position: relative;
          overflow: hidden;
        }

        .home-header {
          flex: 0 0 auto;
          position: relative;
          z-index: 30;
        }

        .home-header-container {
          width: 100%;
          max-width: none;
          margin: 0;
          padding: 0;
        }

        /*
         * PENTING:
         * Area chat sekarang menjadi satu-satunya bagian
         * yang scroll.
         */
        .home-chat-area {
          flex: 1 1 auto;
          min-height: 0;
          overflow: hidden;
          position: relative;
          z-index: 1;
        }

        .home-chat-container {
          width: 100%;
          height: 100%;
          max-width: 1100px;
          margin: auto;
          padding: 0 22px;
        }

        .home-chat-column {
          height: 100%;
          min-height: 0;
          display: flex;
          flex-direction: column;
        }

        .home-messages {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          overflow-x: hidden;

          /*
           * Tidak perlu padding 165px lagi karena
           * input sekarang bukan absolute overlay.
           */
          padding: 12px 4px 20px;

          display: flex;
          flex-direction: column;
          gap: 12px;

          scrollbar-width: thin;
          scrollbar-color: #1B3445 transparent;

          -webkit-overflow-scrolling: touch;
          overscroll-behavior: contain;
        }

        .home-welcome {
          flex: 1;
          min-height: 0;

          display: flex;
          justify-content: center;
          align-items: center;

          padding: 25px 10px 40px;
        }
                                                                                                                                                                                  
        .home-welcome-content {
          width: 100%;
          max-width: 720px;
          text-align: center;
        }

        .home-logo-wrapper {
          position: relative;
          width: 96px;
          height: 96px;
          margin: 0 auto 24px;
        }

        .home-logo-glow {
          position: absolute;
          inset: -28px;
          border-radius: 50%;
          background: rgba(0,194,255,.08);
          filter: blur(28px);
        }

        .home-logo-box {
          position: relative;
          width: 96px;
          height: 96px;
          border-radius: 27px;
          overflow: hidden;

          border: 1px solid rgba(24,216,255,.2);

          box-shadow:
            0 18px 55px rgba(0,194,255,.15);
        }

        .home-logo-box img {
          width: 100%;
          height: 100%;
          display: block;
          object-fit: cover;
        }

        .home-title {
          margin: 0;
          color: #fff;
          font-size: clamp(28px, 5vw, 43px);
          font-weight: 800;
          letter-spacing: -1.5px;
          line-height: 1.15;
        }

        .home-title span {
          color: #00C2FF;
        }

        .home-subtitle {
          margin: 12px 0 0;
          color: #CDE4ED;
          font-size: clamp(14px, 2vw, 18px);
          font-weight: 600;
        }

        .home-description {
          max-width: 570px;
          margin: 10px auto 0;
          color: #71899A;
          font-size: 13px;
          line-height: 1.7;
        }

        .home-suggestions {
          margin-top: 22px;

          display: flex;
          justify-content: center;
          flex-wrap: wrap;

          gap: 8px;
        }

        .home-suggestion-button {
          padding: 9px 14px;

          border: 1px solid rgba(0,194,255,.13);
          border-radius: 999px;

          background: rgba(13,35,49,.72);
          color: #8EACBC;

          font-size: 11px;
          cursor: pointer;

          transition: .2s ease;

          touch-action: manipulation;
        }

        .home-suggestion-button:hover {
          color: #DDF8FF;
          border-color: rgba(0,194,255,.35);
          background: rgba(0,194,255,.08);
          transform: translateY(-1px);
        }

        /*
         * ==========================================
         * INPUT AREA — FIX UTAMA TOMBOL +
         * ==========================================
         *
         * Sebelumnya:
         * position: absolute
         *
         * Itu berisiko membuat ChatBox/area scroll
         * bertumpuk dengan ChatInput di Android WebView.
         *
         * Sekarang:
         * position: relative
         * flex-shrink: 0
         *
         * Jadi ChatInput benar-benar mendapat area
         * sendiri dan tidak tertutup elemen lain.
         */
        .home-input-area {
          position: relative;

          flex: 0 0 auto;
          flex-shrink: 0;

          width: 100%;

          z-index: 50;

          pointer-events: auto;

          padding-top: 18px;
          padding-left: 22px;
          padding-right: 22px;

          /*
           * Safe area + ruang native AdMob.
           */
          padding-bottom:
            calc(
              18px +
              env(safe-area-inset-bottom, 0px) +
              var(--admob-banner-height, 0px)
            );

          background:
            linear-gradient(
              to top,
              #081420 72%,
              rgba(8,20,32,.97) 88%,
              rgba(8,20,32,.75)
            );

          isolation: isolate;
        }

        .home-input-container {
          width: 100%;
          max-width: 1100px;
          margin: auto;

          position: relative;
          z-index: 51;

          pointer-events: auto;
        }

        .home-input-row {
          width: 100%;
          min-width: 0;

          position: relative;
          z-index: 52;

          pointer-events: auto;
        }

        .home-input-row > * {
          width: 100%;
          min-width: 0;

          position: relative;
          z-index: 53;

          pointer-events: auto;
        }

        /*
         * Ini sengaja dibuat sangat eksplisit.
         * Semua kontrol ChatInput harus menerima touch.
         */
        .home-input-row button,
        .home-input-row label,
        .home-input-row input,
        .home-input-row textarea,
        .home-input-row [role="button"] {
          pointer-events: auto !important;
          touch-action: manipulation;
        }

        .home-input-row input[type="file"] {
          pointer-events: auto;
        }

        .home-disclaimer {
          margin-top: 7px;

          text-align: center;

          color: #435C6D;
          font-size: 9px;
        }

        .home-image-preview {
          margin-bottom: 9px;

          position: relative;
          z-index: 54;

          pointer-events: auto;
        }

        .home-image-preview-inner {
          position: relative;

          width: min(210px, 70vw);
          max-height: 140px;

          overflow: hidden;

          border-radius: 15px;
          border: 1px solid rgba(24,216,255,.18);

          background: rgba(10,31,45,.95);
        }

        .home-image-preview-inner img {
          display: block;

          width: 100%;
          max-height: 140px;

          object-fit: cover;
        }

        .home-image-remove {
          position: absolute;

          top: 6px;
          right: 6px;

          width: 29px;
          height: 29px;

          border: 0;
          border-radius: 50%;

          background: rgba(5,15,24,.82);
          color: #fff;

          display: flex;
          align-items: center;
          justify-content: center;

          cursor: pointer;

          z-index: 55;

          pointer-events: auto !important;
          touch-action: manipulation;
        }

        .home-image-label {
          position: absolute;

          left: 7px;
          bottom: 7px;

          display: flex;
          align-items: center;
          gap: 5px;

          padding: 5px 8px;

          border-radius: 999px;

          background: rgba(5,15,24,.78);
          color: #D8F6FF;

          font-size: 9px;

          pointer-events: none;
        }

        /*
         * ==========================================
         * MOBILE
         * ==========================================
         */
        @media (max-width: 767px) {
          .home-page {
            min-height: var(--app-height, 100dvh);
            height: var(--app-height, 100dvh);
          }

          .home-header-container {
            padding: 0;
            margin: 0;
            max-width: none;
          }

          .home-chat-container {
            padding: 0 8px;
          }

          .home-messages {
            padding: 6px 2px 12px;
            gap: 10px;
          }

          .home-welcome {
            padding: 15px 8px 30px;
          }

          .home-logo-wrapper,
          .home-logo-box {
            width: 78px;
            height: 78px;
          }

          .home-logo-wrapper {
            margin-bottom: 17px;
          }

          .home-title {
            font-size: clamp(25px, 8vw, 34px);
            letter-spacing: -.9px;
          }

          .home-subtitle {
            font-size: 14px;
            margin-top: 9px;
          }

          .home-description {
            padding: 0 12px;
            font-size: 11px;
            line-height: 1.6;
          }

          .home-suggestions {
            margin-top: 15px;
            gap: 6px;
          }

          .home-suggestion-button {
            padding: 8px 10px;
            font-size: 10px;
          }

          /*
           * Input benar-benar berada di bawah chat,
           * bukan menumpuk di atas ChatBox.
           */
          .home-input-area {
            padding-top: 12px;
            padding-left: 8px;
            padding-right: 8px;

            padding-bottom:
              calc(
                9px +
                env(safe-area-inset-bottom, 0px) +
                var(--admob-banner-height, 0px)
              );
          }

          .home-disclaimer {
            font-size: 8px;
            margin-top: 5px;
          }
        }

        /*
         * ==========================================
         * HP SANGAT KECIL
         * ==========================================
         */
        @media (max-width: 380px) {
          .home-input-area {
            padding-left: 6px;
            padding-right: 6px;
          }

          .home-chat-container {
            padding-left: 5px;
            padding-right: 5px;
          }
        }

        /*
         * ==========================================
         * TAMPILAN MODERN + ANIMASI
         * (tambahan saja, gaya di atas tidak diubah)
         * ==========================================
         */
        @keyframes homeFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes homeRiseIn {
          from { opacity: 0; transform: translateY(18px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes homeDropIn {
          from { opacity: 0; transform: translateY(-14px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes homePopIn {
          from { opacity: 0; transform: scale(.9); }
          to { opacity: 1; transform: scale(1); }
        }

        @keyframes homeFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-7px); }
        }

        @keyframes homeGlowPulse {
          0%, 100% { opacity: .55; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.12); }
        }

        @keyframes homeAurora {
          0% { transform: translate3d(-4%, 0, 0) scale(1); }
          50% { transform: translate3d(4%, 3%, 0) scale(1.08); }
          100% { transform: translate3d(-4%, 0, 0) scale(1); }
        }

        @keyframes homeShine {
          0% { background-position: 0% 50%; }
          100% { background-position: 200% 50%; }
        }

        .home-page {
          position: relative;
          animation: homeFadeIn .5s ease both;
        }

        /* cahaya lembut bergerak di belakang konten */
        .home-page::before {
          content: "";
          position: absolute;
          inset: -10% -10% auto -10%;
          height: 60%;
          z-index: 0;
          pointer-events: none;
          background:
            radial-gradient(
              40% 60% at 25% 30%,
              rgba(0,194,255,.12),
              transparent 70%
            ),
            radial-gradient(
              35% 55% at 75% 20%,
              rgba(124,92,255,.10),
              transparent 70%
            );
          filter: blur(20px);
          animation: homeAurora 14s ease-in-out infinite;
        }

        .home-header {
          animation: homeDropIn .5s cubic-bezier(.22,1,.36,1) both;
        }

        .home-welcome-content {
          animation: homeRiseIn .7s cubic-bezier(.22,1,.36,1) .1s both;
        }

        .home-logo-wrapper {
          animation: homeFloat 5s ease-in-out infinite;
        }

        .home-logo-glow {
          animation: homeGlowPulse 3.2s ease-in-out infinite;
        }

        .home-title span {
          background: linear-gradient(
            90deg,
            #00C2FF,
            #7FE3FF,
            #7C5CFF,
            #00C2FF
          );
          background-size: 200% auto;
          -webkit-background-clip: text;
          background-clip: text;
          -webkit-text-fill-color: transparent;
          animation: homeShine 4s linear infinite;
        }

        .home-subtitle {
          animation: homeRiseIn .7s cubic-bezier(.22,1,.36,1) .25s both;
        }

        .home-description {
          animation: homeRiseIn .7s cubic-bezier(.22,1,.36,1) .35s both;
        }

        .home-suggestion-button {
          animation: homeRiseIn .6s cubic-bezier(.22,1,.36,1) both;
          -webkit-tap-highlight-color: transparent;
        }

        .home-suggestion-button:nth-child(1) { animation-delay: .45s; }
        .home-suggestion-button:nth-child(2) { animation-delay: .52s; }
        .home-suggestion-button:nth-child(3) { animation-delay: .59s; }
        .home-suggestion-button:nth-child(4) { animation-delay: .66s; }
        .home-suggestion-button:nth-child(5) { animation-delay: .73s; }
        .home-suggestion-button:nth-child(6) { animation-delay: .80s; }

        .home-suggestion-button:hover {
          transform: translateY(-3px);
        }

        .home-suggestion-button:active {
          transform: scale(.96);
        }

        /* pesan baru muncul dengan halus */
        .home-messages > * {
          animation: homeRiseIn .4s cubic-bezier(.22,1,.36,1) both;
        }

        .home-input-area {
          animation: homeRiseIn .6s cubic-bezier(.22,1,.36,1) .2s both;
        }

        .home-image-preview {
          animation: homePopIn .3s cubic-bezier(.34,1.56,.64,1) both;
        }

        .home-image-remove {
          transition: transform .25s cubic-bezier(.34,1.56,.64,1);
        }

        .home-image-remove:hover {
          transform: rotate(90deg) scale(1.1);
        }

        .home-image-remove:active {
          transform: scale(.9);
        }

        .home-disclaimer {
          animation: homeFadeIn .8s ease .6s both;
        }

        /* hormati pengaturan "kurangi animasi" di HP */
        /* ---------- Tombol panah scroll ke bawah ---------- */
        .home-scroll-down {
          position: absolute;
          left: 50%;
          bottom: 14px;
          z-index: 5;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 44px;
          height: 44px;
          padding: 0;
          border-radius: 50%;
          border: 1px solid rgba(0, 194, 255, 0.45);
          background: linear-gradient(
            160deg,
            rgba(24, 48, 74, 0.95),
            rgba(14, 30, 49, 0.95)
          );
          color: #00C2FF;
          cursor: pointer;
          box-shadow:
            0 8px 24px rgba(0, 0, 0, 0.4),
            0 0 0 4px rgba(0, 194, 255, 0.08);
          -webkit-backdrop-filter: blur(10px);
          backdrop-filter: blur(10px);
          -webkit-tap-highlight-color: transparent;
          touch-action: manipulation;

          opacity: 0;
          pointer-events: none;
          transform: translate(-50%, 14px) scale(0.8);
          transition:
            opacity .25s ease,
            transform .35s cubic-bezier(.34, 1.56, .64, 1);
        }

        .home-scroll-down.show {
          opacity: 1;
          pointer-events: auto;
          transform: translate(-50%, 0) scale(1);
        }

        .home-scroll-down.show svg {
          animation: homeArrowBounce 1.6s ease-in-out infinite;
        }

        .home-scroll-down:active {
          transform: translate(-50%, 0) scale(.9);
        }

        @keyframes homeArrowBounce {
          0%, 100% { transform: translateY(-2px); }
          50% { transform: translateY(3px); }
        }

        /*
         * ==========================================
         * RESPONSIF MODERN: HP, TABLET, DESKTOP
         * (tambahan saja, gaya di atas tidak diubah)
         * ==========================================
         */

        /* ---------- HP: scrollbar disembunyikan, aman dari notch ---------- */
        @media (max-width: 767px) {
          .home-messages {
            scrollbar-width: none;
            padding-left: max(2px, env(safe-area-inset-left, 0px));
            padding-right: max(2px, env(safe-area-inset-right, 0px));
          }

          .home-messages::-webkit-scrollbar {
            display: none;
            width: 0;
            height: 0;
          }

          .home-input-area {
            padding-left: max(8px, env(safe-area-inset-left, 0px));
            padding-right: max(8px, env(safe-area-inset-right, 0px));
          }

          .home-image-preview-inner {
            width: min(190px, 62vw);
            border-radius: 14px;
          }
        }

        /* ---------- HP mode landscape (tinggi layar pendek) ---------- */
        @media (max-height: 480px) and (orientation: landscape) {
          .home-welcome {
            padding: 8px 8px 12px;
          }

          .home-logo-wrapper,
          .home-logo-box {
            width: 56px;
            height: 56px;
          }

          .home-logo-wrapper {
            margin-bottom: 10px;
          }

          .home-input-area {
            padding-top: 8px;
          }

          .home-disclaimer {
            display: none;
          }
        }

        /* ---------- Tablet & Desktop ---------- */
        @media (min-width: 768px) {
          /*
           * Scrollbar menempel di tepi kanan layar (bukan di
           * tengah), konten chat tetap rapi di kolom tengah.
           */
          .home-chat-container {
            max-width: none;
            padding: 0;
          }

          .home-messages {
            padding: 20px max(24px, calc((100% - 860px) / 2)) 28px;
            gap: 16px;
          }

          .home-messages::-webkit-scrollbar {
            width: 8px;
          }

          .home-messages::-webkit-scrollbar-track {
            background: transparent;
          }

          .home-messages::-webkit-scrollbar-thumb {
            background: #1B3445;
            border-radius: 999px;
          }

          .home-messages::-webkit-scrollbar-thumb:hover {
            background: #27506b;
          }

          .home-welcome {
            padding: 32px 16px 56px;
          }

          .home-welcome-content {
            max-width: 680px;
          }

          .home-logo-wrapper,
          .home-logo-box {
            width: 108px;
            height: 108px;
          }

          .home-logo-box {
            border-radius: 30px;
          }

          .home-description {
            max-width: 600px;
            font-size: 15px;
            line-height: 1.75;
          }

          .home-suggestions {
            margin-top: 28px;
            gap: 10px;
          }

          .home-suggestion-button {
            padding: 11px 20px;
            font-size: 13px;
          }

          .home-input-area {
            padding-top: 16px;
            padding-left: 24px;
            padding-right: 24px;
            padding-bottom:
              calc(
                22px +
                env(safe-area-inset-bottom, 0px) +
                var(--admob-banner-height, 0px)
              );
          }

          .home-input-container {
            max-width: 860px;
          }

          .home-disclaimer {
            margin-top: 10px;
            font-size: 11px;
          }

          .home-image-preview-inner {
            width: min(260px, 70vw);
            max-height: 170px;
          }

          .home-image-preview-inner img {
            max-height: 170px;
          }

          .home-image-label {
            font-size: 11px;
          }
        }

        /* ---------- Layar lebar ---------- */
        @media (min-width: 1280px) {
          .home-messages {
            padding-left: max(32px, calc((100% - 920px) / 2));
            padding-right: max(32px, calc((100% - 920px) / 2));
          }

          .home-input-container {
            max-width: 920px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .home-page,
          .home-page::before,
          .home-header,
          .home-welcome-content,
          .home-logo-wrapper,
          .home-logo-glow,
          .home-title span,
          .home-subtitle,
          .home-description,
          .home-suggestion-button,
          .home-messages > *,
          .home-input-area,
          .home-image-preview,
          .home-scroll-down.show svg,
          .home-disclaimer {
            animation: none !important;
          }
        }
      `}</style>

      <div className="home-page">
        <Sidebar
          messages={messages}
          setMessages={setMessages}
          history={history}
          setHistory={setHistory}
          chatBaru={chatBaru}
        />

        <main className="home-main">
          {/* HEADER */}
          <div className="home-header">
            <div className="home-header-container">
              <Header />
            </div>
          </div>

          {/* CHAT */}
          <div className="home-chat-area">
            <div className="home-chat-container">
              <Row
                style={{
                  height: "100%",
                  margin: 0,
                }}
              >
                <Col
                  xs={12}
                  className="home-chat-column"
                  style={{
                    padding: 0,
                  }}
                >
                  <div
                    className="home-messages"
                    ref={messagesRef}
                    onScroll={cekPosisiScroll}
                  >
                    {messages.length === 0 &&
                      !loading && (
                        <Welcome
                          message={message}
                          setMessage={setMessage}
                        />
                      )}

                    {messages.length > 0 && (
                      <ChatBox
                        messages={messages}
                        loading={false}
                        chatEndRef={chatEndRef}
                        onSimpanDokumen={simpanDokumen}
                      />
                    )}

                    {loading && <Typing />}

                    <div ref={chatEndRef} />
                  </div>
                </Col>
              </Row>
            </div>

            <button
              type="button"
              className={`home-scroll-down ${
                tampilTombolBawah ? "show" : ""
              }`}
              onClick={scrollKeBawah}
              aria-label="Gulir ke pesan terbawah"
              tabIndex={tampilTombolBawah ? 0 : -1}
            >
              <FiArrowDown size={20} />
            </button>
          </div>

          {/* INPUT */}
          <div className="home-input-area">
            <div className="home-input-container">
              {imagePreview && (
                <div className="home-image-preview">
                  <div className="home-image-preview-inner">
                    <img
                      src={imagePreview}
                      alt="Preview gambar"
                    />

                    <button
                      type="button"
                      className="home-image-remove"
                      onClick={hapusGambar}
                      title="Hapus gambar"
                    >
                      <FiX size={15} />
                    </button>

                    <div className="home-image-label">
                      <FiImage size={13} />
                      Gambar siap dianalisis
                    </div>
                  </div>
                </div>
              )}

              <div className="home-input-row">
                <ChatInput
                  message={message}
                  setMessage={setMessage}
                  kirimPesan={kirimPesan}
                  loading={loading}
                  fileInputRef={fileInputRef}
                  pilihGambar={pilihGambar}
                  imagePreview={imagePreview}
                  hapusGambar={hapusGambar}
                  onBuatVideo={() => setVideoGeneratorTerbuka(true)}
                  onBuatDokumen={bukaDokumen}
                />
              </div>

              <div className="home-disclaimer">
                AI.Ind dapat membuat
                kesalahan. Periksa kembali
                informasi penting.
              </div>
            </div>
          </div>
        </main>
      </div>

      <VideoGenerator
        show={videoGeneratorTerbuka}
        onClose={() => setVideoGeneratorTerbuka(false)}
      />

    </>
  );
}

export default Home;