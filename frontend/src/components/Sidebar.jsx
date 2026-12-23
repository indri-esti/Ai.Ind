import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";

import axios from "../api";

import {
  FiPlus,
  FiMessageSquare,
  FiChevronDown,
  FiChevronUp,
  FiX,
  FiInfo,
  FiCheck,
  FiUser,
  FiSettings,
  FiLogOut,
  FiTrash2,
  FiMail,
  FiLock,
  FiSearch,
} from "react-icons/fi";

const getPhotoUrl = (u) => {
  const p = u?.foto || u?.picture || u?.photo || "";

  return typeof p === "string" && /^https?:\/\//i.test(p)
    ? p
    : "";
};

const getInitial = (u) => {
  const c = String(u?.nama || u?.name || u?.email || "P")
    .trim()
    .charAt(0)
    .toUpperCase();

  return !c || /[<>&"']/.test(c) ? "P" : c;
};

// Avatar: pakai foto akun (mis. dari Google) kalau ada.
// Kalau tidak ada / gagal dimuat, otomatis jadi huruf awal nama.
function Avatar({ user, size = 40 }) {
  const [gagal, setGagal] = useState(false);

  const foto = getPhotoUrl(user);
  const inisial = getInitial(user);

  useEffect(() => {
    setGagal(false);
  }, [foto]);

  return (
    <div
      className="ai-avatar-wrap"
      style={{ width: size, height: size, minWidth: size }}
    >
      <div
        className="ai-avatar"
        style={{ fontSize: Math.round(size * 0.4) }}
      >
        {!user ? (
          <FiUser size={Math.round(size * 0.5)} strokeWidth={1.8} />
        ) : foto && !gagal ? (
          <img
            src={foto}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setGagal(true)}
          />
        ) : (
          inisial
        )}
      </div>

      {user && <span className="ai-avatar-dot" />}
    </div>
  );
}

function Sidebar({
  setMessages,
  history = [],
  setHistory,
  chatBaru,
}) {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);

  const [mobile, setMobile] = useState(
    window.innerWidth < 768
  );

  const [open, setOpen] = useState(
    window.innerWidth >= 768
  );

  const [settingOpen, setSettingOpen] = useState(false);

  // Pencarian riwayat percakapan
  const [search, setSearch] = useState("");

  // =====================================================
  // REF
  // =====================================================

  const touchStartX = useRef(null);
  const touchStartY = useRef(null);

  const openingChatRef = useRef(false);
  const lastOpenedKeyRef = useRef(null);
  const lastOpenedTimeRef = useRef(0);

  // =====================================================
  // USER KEY
  // =====================================================

  const getUserKey = (currentUser) => {
    if (!currentUser) return null;

    const identifier =
      currentUser.email ||
      currentUser.id ||
      currentUser.googleId ||
      currentUser.nama;

    if (!identifier) return null;

    return `history_${String(identifier)
      .trim()
      .toLowerCase()}`;
  };

  // =====================================================
  // HISTORY UNIQUE KEY
  // =====================================================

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
      const firstMessage = chat.messages[0];

      const text =
        firstMessage?.content ||
        firstMessage?.text ||
        firstMessage?.message ||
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

  // =====================================================
  // BERSIHKAN DUPLIKAT
  // =====================================================

  const cleanHistory = (list) => {
    if (!Array.isArray(list)) {
      return [];
    }

    const map = new Map();

    list.forEach((chat, index) => {
      if (!chat) return;

      const key = getChatKey(chat);

      if (!key) return;

      const normalizedChat = {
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

        messages: Array.isArray(chat.messages)
          ? chat.messages
          : [],

        title:
          chat.title ||
          "Percakapan baru",

        updatedAt:
          chat.updatedAt ||
          chat.createdAt ||
          Date.now(),
      };

      const existing = map.get(key);

      if (!existing) {
        map.set(key, normalizedChat);
        return;
      }

      const existingLength =
        Array.isArray(existing.messages)
          ? existing.messages.length
          : 0;

      const currentLength =
        normalizedChat.messages.length;

      const existingUpdated =
        Number(existing.updatedAt || 0);

      const currentUpdated =
        Number(normalizedChat.updatedAt || 0);

      if (
        currentLength > existingLength ||
        currentUpdated > existingUpdated
      ) {
        map.set(key, normalizedChat);
      }
    });

    return Array.from(map.values()).sort(
      (a, b) =>
        Number(b.updatedAt || 0) -
        Number(a.updatedAt || 0)
    );
  };

  // =====================================================
  // HISTORY BERSIH
  // =====================================================

  const uniqueHistory = useMemo(() => {
    return cleanHistory(history);
  }, [history]);

  // =====================================================
  // CARI RIWAYAT
  // =====================================================

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();

    if (!q) {
      return uniqueHistory;
    }

    return uniqueHistory.filter((chat) => {
      const title = String(
        chat.title || ""
      ).toLowerCase();

      if (title.includes(q)) {
        return true;
      }

      return (
        Array.isArray(chat.messages) &&
        chat.messages.some(
          (m) =>
            typeof m?.content === "string" &&
            m.content.toLowerCase().includes(q)
        )
      );
    });
  }, [uniqueHistory, search]);

  // =====================================================
  // KELOMPOKKAN RIWAYAT PER TANGGAL
  // =====================================================

  const groupedHistory = useMemo(() => {
    const now = new Date();

    const startToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();

    const day = 24 * 60 * 60 * 1000;

    const labelOf = (timestamp) => {
      const t = Number(timestamp) || 0;

      if (t >= startToday) return "Hari ini";
      if (t >= startToday - day) return "Kemarin";
      if (t >= startToday - 7 * day) {
        return "7 hari terakhir";
      }

      return "Lebih lama";
    };

    const groups = [];

    filteredHistory.forEach((chat) => {
      const label = labelOf(chat.updatedAt);

      let group = groups.find(
        (g) => g.label === label
      );

      if (!group) {
        group = { label, items: [] };
        groups.push(group);
      }

      group.items.push(chat);
    });

    return groups;
  }, [filteredHistory]);

  // =====================================================
  // LOAD USER
  // =====================================================

  useEffect(() => {
    const loadUser = () => {
      try {
        const data =
          localStorage.getItem("user");

        if (!data) {
          setUser(null);
          return;
        }

        const parsed = JSON.parse(data);

        if (
          parsed &&
          typeof parsed === "object"
        ) {
          setUser(parsed);
        } else {
          setUser(null);
        }
      } catch (error) {
        console.log("User error:", error);
        setUser(null);
      }
    };

    loadUser();

    window.addEventListener(
      "storage",
      loadUser
    );

    window.addEventListener(
      "aiind-user-updated",
      loadUser
    );

    return () => {
      window.removeEventListener(
        "storage",
        loadUser
      );

      window.removeEventListener(
        "aiind-user-updated",
        loadUser
      );
    };
  }, []);

  // =====================================================
  // RESPONSIVE
  // =====================================================

  useEffect(() => {
    const handleResize = () => {
      const isMobile =
        window.innerWidth < 768;

      setMobile(isMobile);

      if (!isMobile) {
        setOpen(true);
      }
    };

    window.addEventListener(
      "resize",
      handleResize
    );

    return () => {
      window.removeEventListener(
        "resize",
        handleResize
      );
    };
  }, []);

  // =====================================================
  // BUKA SIDEBAR DARI TOMBOL MENU DI HEADER
  // =====================================================

  useEffect(() => {
    const handleHeaderMenu = (e) => {
      if (e.target.closest?.(".hd-menu")) {
        setOpen(true);
      }
    };

    document.addEventListener("click", handleHeaderMenu);

    return () => {
      document.removeEventListener("click", handleHeaderMenu);
    };
  }, []);

  // =====================================================
  // KUNCI SCROLL SAAT SIDEBAR TERBUKA (HP)
  // =====================================================

  useEffect(() => {
    if (!(mobile && open)) return;

    const previous = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobile, open]);

  // =====================================================
  // SWIPE
  // =====================================================

  const handleTouchStart = (e) => {
    if (!mobile) return;

    const touch = e.touches?.[0];

    if (!touch) return;

    touchStartX.current =
      touch.clientX;

    touchStartY.current =
      touch.clientY;
  };

  const handleTouchMove = (e) => {
    if (
      !mobile ||
      touchStartX.current === null ||
      touchStartY.current === null
    ) {
      return;
    }

    const touch = e.touches?.[0];

    if (!touch) return;

    const diffX =
      touch.clientX -
      touchStartX.current;

    const diffY =
      touch.clientY -
      touchStartY.current;

    if (
      Math.abs(diffY) >
      Math.abs(diffX)
    ) {
      return;
    }

    if (
      !open &&
      touchStartX.current < 45 &&
      diffX > 55
    ) {
      setOpen(true);

      touchStartX.current = null;
      touchStartY.current = null;

      return;
    }

    if (
      open &&
      diffX < -70
    ) {
      setOpen(false);

      touchStartX.current = null;
      touchStartY.current = null;
    }
  };

  const handleTouchEnd = () => {
    touchStartX.current = null;
    touchStartY.current = null;
  };

  // =====================================================
  // CLOSE MOBILE
  // =====================================================

  const closeMobileSidebar = () => {
    if (mobile) {
      setOpen(false);
    }
  };

  // =====================================================
  // CHAT BARU
  // =====================================================

  const handleChatBaru = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (typeof chatBaru === "function") {
      chatBaru();
    }

    closeMobileSidebar();
  };

  // =====================================================
  // OPEN CHAT
  // =====================================================

  const handleOpenChat = (chat, e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (!chat) return;

    const chatKey =
      getChatKey(chat);

    const now = Date.now();

    if (openingChatRef.current) {
      return;
    }

    if (
      lastOpenedKeyRef.current ===
        chatKey &&
      now -
        lastOpenedTimeRef.current <
        700
    ) {
      return;
    }

    openingChatRef.current = true;

    lastOpenedKeyRef.current =
      chatKey;

    lastOpenedTimeRef.current =
      now;

    const chatMessages =
      Array.isArray(chat.messages)
        ? [...chat.messages]
        : [];

    setMessages(chatMessages);

    window.dispatchEvent(
      new CustomEvent(
        "aiind-load-chat",
        {
          detail: {
            chatId:
              chat.chatId !== undefined &&
              chat.chatId !== null
                ? Number(chat.chatId)
                : null,

            historyId:
              chat.id ?? null,

            chatKey,
          },
        }
      )
    );

    closeMobileSidebar();

    setTimeout(() => {
      openingChatRef.current =
        false;
    }, 700);
  };

  // =====================================================
  // DELETE HISTORY
  // =====================================================

  const handleDeleteHistory = (
    e,
    chatToDelete,
    index
  ) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (!chatToDelete) return;

    const deletedKey =
      getChatKey(chatToDelete);

    const newHistory =
      uniqueHistory.filter(
        (chat, i) => {
          if (i === index) {
            return false;
          }

          return (
            getChatKey(chat) !==
            deletedKey
          );
        }
      );

    setHistory(newHistory);

    window.dispatchEvent(
      new CustomEvent(
        "aiind-history-updated",
        {
          detail: {
            history: newHistory,
          },
        }
      )
    );
  };

  // =====================================================
  // PROFILE
  // =====================================================

  const handleProfile = () => {
    if (!user) {
      navigate("/login");
      return;
    }

    const nama =
      user.nama ||
      user.name ||
      "Pengguna";

    const email =
      user.email ||
      "Email belum tersedia";

    const foto = getPhotoUrl(user);
    const inisial = getInitial(user);
    const fotoSafe = foto.replace(/"/g, "&quot;");

    Swal.fire({
      title: "",
      width: 390,

      background: "#0B1D2A",
      color: "#fff",

      confirmButtonText: "Tutup",
      confirmButtonColor: "#00C2FF",

      showDenyButton: true,
      denyButtonText: "Ubah Password",
      denyButtonColor: "#1E3A4C",

      html: `
        <div style="
          text-align:left;
          padding:5px;
        ">

          <div style="
            display:flex;
            flex-direction:column;
            align-items:center;
            margin-bottom:22px;
          ">

            <div style="
              position:relative;
              overflow:hidden;
              width:76px;
              height:76px;
              border-radius:50%;

              display:flex;
              align-items:center;
              justify-content:center;

              background:
                linear-gradient(
                  135deg,
                  rgba(0,194,255,.22),
                  rgba(0,194,255,.05)
                );

              border:
                1px solid
                rgba(0,194,255,.25);

              color:#00C2FF;

              font-size:29px;
              font-weight:800;

              margin-bottom:12px;
            ">
              ${inisial}
              ${
                foto
                  ? `<img src="${fotoSafe}" alt="" referrerpolicy="no-referrer" onerror="this.remove()" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />`
                  : ""
              }
            </div>

            <div style="
              color:#F1FAFF;
              font-size:20px;
              font-weight:800;
            ">
              ${String(nama)
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")}
            </div>

            <div style="
              color:#71899A;
              font-size:12px;
              margin-top:4px;
            ">
              Profil AI.Ind
            </div>

          </div>

          <div style="
            background:rgba(255,255,255,.035);
            border:
              1px solid
              rgba(255,255,255,.06);

            border-radius:15px;
            overflow:hidden;
          ">

            <!-- EMAIL -->

            <div style="
              display:flex;
              align-items:center;
              gap:12px;
              padding:15px 13px;
              border-bottom:
                1px solid
                rgba(255,255,255,.05);
            ">

              <div style="
                width:36px;
                height:36px;
                min-width:36px;
                border-radius:10px;

                display:flex;
                align-items:center;
                justify-content:center;

                background:
                  rgba(0,194,255,.08);

                color:#00C2FF;
                font-size:16px;
              ">
                <span class="ai-swal-icon-mail"></span>
              </div>

              <div style="
                min-width:0;
                flex:1;
              ">

                <div style="
                  color:#5F788A;
                  font-size:10px;
                  font-weight:700;
                  letter-spacing:.6px;
                  margin-bottom:4px;
                ">
                  EMAIL
                </div>

                <div style="
                  color:#DDEBF2;
                  font-size:13px;
                  font-weight:600;
                  word-break:break-all;
                ">
                  ${String(email)
                    .replace(/</g, "&lt;")
                    .replace(/>/g, "&gt;")}
                </div>

              </div>

            </div>

            <!-- PASSWORD -->

            <div style="
              display:flex;
              align-items:center;
              gap:12px;
              padding:15px 13px;
            ">

              <div style="
                width:36px;
                height:36px;
                min-width:36px;
                border-radius:10px;

                display:flex;
                align-items:center;
                justify-content:center;

                background:
                  rgba(0,194,255,.08);

                color:#00C2FF;
                font-size:16px;
              ">
                <span class="ai-swal-icon-lock"></span>
              </div>

              <div style="
                min-width:0;
                flex:1;
              ">

                <div style="
                  color:#5F788A;
                  font-size:10px;
                  font-weight:700;
                  letter-spacing:.6px;
                  margin-bottom:4px;
                ">
                  PASSWORD
                </div>

                <div style="
                  color:#DDEBF2;
                  font-size:15px;
                  font-weight:700;
                  letter-spacing:3px;
                ">
                  ••••••••
                </div>

                <div style="
                  color:#536B7D;
                  font-size:9px;
                  margin-top:4px;
                ">
                  Password disimpan dalam bentuk
                  terenkripsi di sistem.
                </div>

              </div>

            </div>

          </div>

          <div style="
            margin-top:14px;
            padding:11px 12px;
            border-radius:11px;

            background:
              rgba(0,194,255,.045);

            border:
              1px solid
              rgba(0,194,255,.08);

            color:#668394;
            font-size:10px;
            line-height:1.6;
          ">
            Lupa password? Password asli tidak bisa
            ditampilkan karena disimpan terenkripsi (hash),
            tapi kamu bisa menggantinya lewat tombol
            Ubah Password di bawah.
          </div>

          <div
            id="ai-forgot-link"
            style="
              margin-top:10px;
              text-align:center;
              color:#00C2FF;
              font-size:11px;
              font-weight:700;
              cursor:pointer;
              text-decoration:underline;
            "
          >
            Lupa password lama? Reset lewat email
          </div>

        </div>
      `,

      didOpen: () => {
        const mail =
          document.querySelector(
            ".ai-swal-icon-mail"
          );

        const lock =
          document.querySelector(
            ".ai-swal-icon-lock"
          );

        if (mail) {
          mail.innerHTML =
            `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2"></rect>
              <path d="m3 7 9 6 9-6"></path>
            </svg>`;
        }

        if (lock) {
          lock.innerHTML =
            `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="4" y="10" width="16" height="11" rx="2"></rect>
              <path d="M8 10V7a4 4 0 0 1 8 0v3"></path>
            </svg>`;
        }

        const forgotLink = document.getElementById(
          "ai-forgot-link"
        );

        if (forgotLink) {
          forgotLink.addEventListener("click", () => {
            Swal.close();
            handleForgotPassword();
          });
        }
      },
    }).then((result) => {
      if (result.isDenied) {
        handleChangePassword();
      }
    });
  };

  // =====================================================
  // UBAH PASSWORD
  // =====================================================

  const handleChangePassword = () => {
    if (!user?.id) {
      navigate("/login");
      return;
    }

    const EYE =
      `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;

    const EYE_OFF =
      `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

    const esc = (text) =>
      String(text)
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    const field = (
      id,
      label,
      placeholder,
      autocomplete
    ) => `
      <label class="ai-pw-label" for="${id}">
        ${label}
      </label>

      <div class="ai-pw-wrap">
        <input
          id="${id}"
          type="password"
          class="ai-pw-input"
          placeholder="${placeholder}"
          autocomplete="${autocomplete}"
        />

        <button
          type="button"
          class="ai-pw-eye"
          data-target="${id}"
          aria-label="Tampilkan password"
        >
          ${EYE_OFF}
        </button>
      </div>
    `;

    Swal.fire({
      title: "Ubah Password",

      background: "#0B1D2A",
      color: "#fff",

      width: 380,

      html: `
        <div class="ai-pw-form">
          ${field(
            "ai-pw-old",
            "Password lama",
            "Masukkan password lama",
            "current-password"
          )}

          ${field(
            "ai-pw-new",
            "Password baru",
            "Minimal 6 karakter",
            "new-password"
          )}

          ${field(
            "ai-pw-confirm",
            "Ulangi password baru",
            "Ketik ulang password baru",
            "new-password"
          )}
        </div>
      `,

      focusConfirm: false,

      showCancelButton: true,
      confirmButtonText: "Simpan",
      cancelButtonText: "Batal",
      confirmButtonColor: "#00C2FF",
      cancelButtonColor: "#334155",
      reverseButtons: true,

      allowOutsideClick: () => !Swal.isLoading(),

      didOpen: () => {
        document
          .querySelectorAll(".ai-pw-eye")
          .forEach((button) => {
            button.addEventListener(
              "click",
              () => {
                const input =
                  document.getElementById(
                    button.dataset.target
                  );

                if (!input) return;

                const show =
                  input.type === "password";

                input.type = show
                  ? "text"
                  : "password";

                // Ikon mengikuti keadaan password:
                // tampil -> mata terbuka,
                // tersembunyi -> mata tertutup (dicoret).
                button.innerHTML = show
                  ? EYE
                  : EYE_OFF;

                button.setAttribute(
                  "aria-label",
                  show
                    ? "Sembunyikan password"
                    : "Tampilkan password"
                );
              }
            );
          });

        const first =
          document.getElementById("ai-pw-old");

        if (first) first.focus();
      },

      preConfirm: async () => {
        const oldPw =
          document.getElementById("ai-pw-old")
            ?.value || "";

        const newPw =
          document.getElementById("ai-pw-new")
            ?.value || "";

        const confirmPw =
          document.getElementById(
            "ai-pw-confirm"
          )?.value || "";

        if (!oldPw || !newPw || !confirmPw) {
          Swal.showValidationMessage(
            "Semua kolom wajib diisi."
          );
          return false;
        }

        if (newPw.length < 6) {
          Swal.showValidationMessage(
            "Password baru minimal 6 karakter."
          );
          return false;
        }

        if (newPw !== confirmPw) {
          Swal.showValidationMessage(
            "Konfirmasi password tidak sama."
          );
          return false;
        }

        if (newPw === oldPw) {
          Swal.showValidationMessage(
            "Password baru harus berbeda dari password lama."
          );
          return false;
        }

        try {
          const res = await axios.post(
            "/change-password",
            {
              user_id: Number(user.id),
              old_password: oldPw,
              new_password: newPw,
            }
          );

          if (res.data?.success === false) {
            Swal.showValidationMessage(
              esc(
                res.data?.message ||
                  "Gagal mengubah password."
              )
            );
            return false;
          }

          return true;
        } catch (err) {
          const message =
            err?.response?.data?.message ||
            (err?.request
              ? "Server tidak dapat dihubungi. Periksa koneksi internet."
              : "Gagal mengubah password. Coba lagi.");

          Swal.showValidationMessage(
            esc(message)
          );

          return false;
        }
      },
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        Swal.fire({
          icon: "success",
          title: "Password berhasil diubah",
          text: "Gunakan password baru saat login berikutnya.",

          background: "#0B1D2A",
          color: "#fff",

          confirmButtonText: "OK",
          confirmButtonColor: "#00C2FF",
        });
      }
    });
  };

  // =====================================================
  // LUPA PASSWORD (reset tanpa password lama, pakai kode
  // yang dikirim ke email) — Langkah 1: minta kode
  // =====================================================

  const handleForgotPassword = () => {
    if (!user?.id) {
      navigate("/login");
      return;
    }

    const email = user.email || "";

    const esc = (text) =>
      String(text)
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    Swal.fire({
      title: "Lupa Password",
      text:
        `Kode reset akan dikirim ke ${email}. ` +
        "Masukkan kode itu di langkah berikutnya untuk membuat password baru.",

      background: "#0B1D2A",
      color: "#fff",
      width: 380,

      showCancelButton: true,
      confirmButtonText: "Kirim Kode",
      cancelButtonText: "Batal",
      confirmButtonColor: "#00C2FF",
      cancelButtonColor: "#334155",
      reverseButtons: true,

      allowOutsideClick: () => !Swal.isLoading(),
      showLoaderOnConfirm: true,

      preConfirm: async () => {
        try {
          const res = await axios.post(
            "/forgot-password",
            { email }
          );

          if (res.data?.success === false) {
            Swal.showValidationMessage(
              esc(
                res.data?.message ||
                  "Gagal mengirim kode."
              )
            );
            return false;
          }

          return true;
        } catch (err) {
          const message =
            err?.response?.data?.message ||
            (err?.request
              ? "Server tidak dapat dihubungi. Periksa koneksi internet."
              : "Gagal mengirim kode. Coba lagi.");

          Swal.showValidationMessage(esc(message));
          return false;
        }
      },
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        handleResetPasswordDenganKode(email);
      }
    });
  };

  // =====================================================
  // LUPA PASSWORD — Langkah 2: masukkan kode + password baru
  // =====================================================

  const handleResetPasswordDenganKode = (email) => {
    const EYE =
      `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;

    const EYE_OFF =
      `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

    const esc = (text) =>
      String(text)
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    const fieldPw = (id, label, placeholder, autocomplete) => `
      <label class="ai-pw-label" for="${id}">
        ${label}
      </label>

      <div class="ai-pw-wrap">
        <input
          id="${id}"
          type="password"
          class="ai-pw-input"
          placeholder="${placeholder}"
          autocomplete="${autocomplete}"
        />

        <button
          type="button"
          class="ai-pw-eye"
          data-target="${id}"
          aria-label="Tampilkan password"
        >
          ${EYE_OFF}
        </button>
      </div>
    `;

    Swal.fire({
      title: "Masukkan Kode",

      background: "#0B1D2A",
      color: "#fff",
      width: 380,

      html: `
        <div class="ai-pw-form">
          <label class="ai-pw-label" for="ai-reset-code">
            Kode dari email
          </label>

          <input
            id="ai-reset-code"
            type="text"
            inputmode="numeric"
            maxlength="6"
            class="ai-pw-input"
            placeholder="6 digit kode"
            autocomplete="one-time-code"
            style="letter-spacing:4px;text-align:center;"
          />

          ${fieldPw(
            "ai-reset-new",
            "Password baru",
            "Minimal 6 karakter",
            "new-password"
          )}

          ${fieldPw(
            "ai-reset-confirm",
            "Ulangi password baru",
            "Ketik ulang password baru",
            "new-password"
          )}
        </div>
      `,

      focusConfirm: false,

      showCancelButton: true,
      confirmButtonText: "Reset Password",
      cancelButtonText: "Batal",
      confirmButtonColor: "#00C2FF",
      cancelButtonColor: "#334155",
      reverseButtons: true,

      allowOutsideClick: () => !Swal.isLoading(),

      didOpen: () => {
        document
          .querySelectorAll(".ai-pw-eye")
          .forEach((button) => {
            button.addEventListener("click", () => {
              const input = document.getElementById(
                button.dataset.target
              );

              if (!input) return;

              const show = input.type === "password";

              input.type = show ? "text" : "password";

              button.innerHTML = show ? EYE : EYE_OFF;

              button.setAttribute(
                "aria-label",
                show
                  ? "Sembunyikan password"
                  : "Tampilkan password"
              );
            });
          });

        const first = document.getElementById(
          "ai-reset-code"
        );

        if (first) first.focus();
      },

      preConfirm: async () => {
        const code =
          document.getElementById("ai-reset-code")
            ?.value || "";

        const newPw =
          document.getElementById("ai-reset-new")
            ?.value || "";

        const confirmPw =
          document.getElementById("ai-reset-confirm")
            ?.value || "";

        if (!code || !newPw || !confirmPw) {
          Swal.showValidationMessage(
            "Semua kolom wajib diisi."
          );
          return false;
        }

        if (newPw.length < 6) {
          Swal.showValidationMessage(
            "Password baru minimal 6 karakter."
          );
          return false;
        }

        if (newPw !== confirmPw) {
          Swal.showValidationMessage(
            "Konfirmasi password tidak sama."
          );
          return false;
        }

        try {
          const res = await axios.post(
            "/reset-password",
            {
              email,
              code,
              new_password: newPw,
            }
          );

          if (res.data?.success === false) {
            Swal.showValidationMessage(
              esc(
                res.data?.message ||
                  "Gagal mereset password."
              )
            );
            return false;
          }

          return true;
        } catch (err) {
          const message =
            err?.response?.data?.message ||
            (err?.request
              ? "Server tidak dapat dihubungi. Periksa koneksi internet."
              : "Gagal mereset password. Coba lagi.");

          Swal.showValidationMessage(esc(message));
          return false;
        }
      },
    }).then((result) => {
      if (result.isConfirmed && result.value) {
        Swal.fire({
          icon: "success",
          title: "Password berhasil direset",
          text: "Gunakan password baru saat login berikutnya.",

          background: "#0B1D2A",
          color: "#fff",

          confirmButtonText: "OK",
          confirmButtonColor: "#00C2FF",
        });
      }
    });
  };

  // =====================================================
  // HAPUS SEMUA RIWAYAT
  // =====================================================

  const handleClearAllHistory = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (uniqueHistory.length === 0) return;

    Swal.fire({
      title: "Hapus semua riwayat?",

      text: `${uniqueHistory.length} percakapan akan dihapus dari perangkat ini.`,

      icon: "warning",

      background: "#0B1D2A",
      color: "#fff",

      showCancelButton: true,

      confirmButtonText: "Hapus semua",
      cancelButtonText: "Batal",

      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#334155",

      reverseButtons: true,
    }).then((result) => {
      if (!result.isConfirmed) return;

      setHistory([]);

      window.dispatchEvent(
        new CustomEvent(
          "aiind-history-updated",
          {
            detail: {
              history: [],
            },
          }
        )
      );

      if (typeof chatBaru === "function") {
        chatBaru();
      }

      setSearch("");

      closeMobileSidebar();
    });
  };

  // =====================================================
  // LOGOUT
  // =====================================================

  const handleLogout = () => {
    Swal.fire({
      title: "Keluar Akun?",

      text:
        "Apakah kamu yakin ingin keluar?",

      icon: "warning",

      background: "#0B1D2A",
      color: "#fff",

      showCancelButton: true,

      confirmButtonText:
        "Keluar",

      cancelButtonText:
        "Batal",

      confirmButtonColor:
        "#ef4444",

      cancelButtonColor:
        "#334155",

      reverseButtons: true,

    }).then((result) => {
      if (result.isConfirmed) {
        setMessages([]);
        setSettingOpen(false);

        localStorage.removeItem(
          "user"
        );

        setUser(null);

        window.dispatchEvent(
          new Event(
            "aiind-user-updated"
          )
        );

        navigate("/login");
      }
    });
  };

  // =====================================================
  // ABOUT
  // =====================================================

  const handleAbout = () => {
    const chip = (teks) => `
      <span style="
        display:inline-block;
        padding:6px 11px;
        margin:3px;
        border-radius:999px;
        font-size:11.5px;
        font-weight:600;
        color:#BFEAFF;
        background:rgba(0,194,255,.09);
        border:1px solid rgba(0,194,255,.22);
      ">${teks}</span>
    `;

    const baris = (label, nilai, garis) => `
      <div style="
        display:flex;
        align-items:center;
        justify-content:space-between;
        padding:12px 14px;
        ${garis ? "border-bottom:1px solid rgba(255,255,255,.06);" : ""}
      ">
        <span style="
          color:#6F8CA0;
          font-size:12px;
        ">${label}</span>

        <span style="
          color:#E1EEF5;
          font-size:12.5px;
          font-weight:700;
        ">${nilai}</span>
      </div>
    `;

    Swal.fire({
      title: "",
      width: 380,

      background: "#0B1D2A",
      color: "#fff",

      confirmButtonText: "Tutup",
      confirmButtonColor: "#00C2FF",

      html: `
        <div style="
          text-align:center;
          padding:2px 2px 0;
        ">

          <div style="
            position:relative;
            width:76px;
            height:76px;
            margin:4px auto 18px;
          ">
            <div style="
              position:absolute;
              inset:-18px;
              border-radius:50%;
              background:rgba(0,194,255,.16);
              filter:blur(22px);
            "></div>

            <img
              src="/logo.svg"
              alt="AI.Ind"
              onerror="this.style.display='none'"
              style="
                position:relative;
                width:100%;
                height:100%;
                object-fit:cover;
                border-radius:23px;
                border:1px solid rgba(0,194,255,.28);
                box-shadow:0 14px 36px rgba(0,194,255,.2);
              "
            />
          </div>

          <div style="
            display:flex;
            align-items:flex-end;
            justify-content:center;
            font-size:34px;
            line-height:1.1;
            letter-spacing:-1.2px;
          ">
            <span style="font-weight:800;color:#F1F7FB;">AI</span>
            <span style="
              width:6px;
              height:6px;
              margin:0 3px 6px;
              border-radius:50%;
              background:#00C2FF;
              box-shadow:0 0 10px rgba(0,194,255,.85);
            "></span>
            <span style="font-weight:300;color:#00C2FF;">Ind</span>
          </div>

          <div style="
            margin-top:8px;
            color:#CDE4ED;
            font-size:14.5px;
            font-weight:600;
          ">
            Asisten AI buatan Indonesia
          </div>

          <p style="
            margin:10px 6px 0;
            color:#8AA3B4;
            font-size:13px;
            line-height:1.7;
          ">
            Teman cerdas untuk membantu belajar, mencari ide,
            pemrograman, dan berbagai aktivitas lainnya.
          </p>

          <div style="margin:16px 0 4px;">
            ${chip("Belajar")}
            ${chip("Cari ide")}
            ${chip("Coding")}
            ${chip("Analisis gambar")}
            ${chip("Terjemahkan")}
            ${chip("Buat video")}
          </div>

          <div style="
            margin-top:16px;
            text-align:left;
            background:rgba(255,255,255,.035);
            border:1px solid rgba(255,255,255,.07);
            border-radius:15px;
            overflow:hidden;
          ">
            ${baris("Versi", "1.0.0", true)}
            ${baris("Bahasa", "Indonesia", false)}
          </div>

          <div style="
            margin-top:14px;
            color:#536B7D;
            font-size:10.5px;
            line-height:1.6;
          ">
            AI.Ind dapat membuat kesalahan.
            Periksa kembali informasi penting.
          </div>

        </div>
      `,
    });
  };

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <>
      <style>{`

        * {
          box-sizing: border-box;
        }

        .ai-sidebar {
          width: 274px;
          height: 100dvh;
          max-height: 100dvh;

          flex-shrink: 0;

          display: flex;
          flex-direction: column;

          position: relative;

          background:
            linear-gradient(
              180deg,
              #0A1B28 0%,
              #07151F 100%
            );

          border-right:
            1px solid
            rgba(255,255,255,.07);

          z-index: 1000;
          overflow: hidden;
        }

        .ai-sidebar-top {
          flex-shrink: 0;
          padding: 22px 18px 16px;
        }

        .ai-brand-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }

        .ai-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          min-width: 0;
        }

        .ai-brand-logo {
          width: 46px;
          height: 46px;
          min-width: 46px;

          border-radius: 14px;
          object-fit: cover;

          box-shadow:
            0 8px 28px
            rgba(0,194,255,.14);
        }

        .ai-brand-name {
          margin: 0;
          color: #fff;

          font-size: 20px;
          font-weight: 800;

          letter-spacing: -.5px;
        }

        .ai-brand-name span {
          color: #00C2FF;
        }

        .ai-brand-sub {
          margin-top: 3px;
          color: #6F8798;

          font-size: 11px;
          white-space: nowrap;
        }

        .ai-new-chat {
          width: 100%;
          margin-top: 22px;

          padding: 12px 15px;

          border:
            1px solid
            rgba(0,194,255,.18);

          border-radius: 14px;

          background:
            linear-gradient(
              135deg,
              rgba(0,194,255,.16),
              rgba(0,143,232,.08)
            );

          color: #DDF8FF;

          display: flex;
          align-items: center;
          gap: 10px;

          font-size: 13px;
          font-weight: 700;

          cursor: pointer;

          transition:
            background .2s ease,
            border-color .2s ease,
            transform .15s ease;

          -webkit-tap-highlight-color:
            transparent;
        }

        .ai-new-chat:hover {
          background:
            linear-gradient(
              135deg,
              rgba(0,194,255,.25),
              rgba(0,143,232,.12)
            );

          border-color:
            rgba(0,194,255,.35);

          transform:
            translateY(-1px);
        }

        .ai-new-chat:active {
          transform:
            scale(.98);
        }

        .ai-new-chat-icon {
          width: 29px;
          height: 29px;
          min-width: 29px;

          border-radius: 9px;

          background: #00C2FF;
          color: #06131C;

          display: flex;
          align-items: center;
          justify-content: center;
        }

        .ai-history {
          flex: 1 1 0;
          min-height: 0;

          width: 100%;

          overflow-y: auto;
          overflow-x: hidden;

          padding:
            4px
            10px
            18px;

          scrollbar-width: thin;

          scrollbar-color:
            #1C3849
            transparent;

          -webkit-overflow-scrolling:
            touch;

          overscroll-behavior:
            contain;

          touch-action:
            pan-y;

          position: relative;
        }

        .ai-history::-webkit-scrollbar {
          width: 5px;
        }

        .ai-history::-webkit-scrollbar-track {
          background:
            transparent;
        }

        .ai-history::-webkit-scrollbar-thumb {
          background:
            #1C3849;

          border-radius:
            999px;
        }

        .ai-history-title {
          display: flex;
          align-items: center;
          justify-content: space-between;

          padding:
            10px
            7px
            9px;

          color:
            #60798B;

          font-size:
            10px;

          font-weight:
            800;

          letter-spacing:
            1.2px;

          text-transform:
            uppercase;

          position:
            sticky;

          top: 0;

          z-index: 5;

          background:
            linear-gradient(
              180deg,
              #091A27 80%,
              rgba(9,26,39,0)
            );
        }

        .ai-history-count {
          min-width:
            21px;

          padding:
            3px 6px;

          border-radius:
            20px;

          background:
            rgba(255,255,255,.05);

          color:
            #6C8799;

          text-align:
            center;

          font-size:
            10px;
        }

        .ai-empty {
          padding:
            34px
            15px;

          text-align:
            center;

          color:
            #4F697B;
        }

        .ai-empty-icon {
          width:
            46px;

          height:
            46px;

          margin:
            0 auto
            11px;

          border-radius:
            14px;

          background:
            rgba(0,194,255,.06);

          color:
            #00C2FF;

          display:
            flex;

          align-items:
            center;

          justify-content:
            center;
        }

        .ai-empty p {
          margin:
            0;

          color:
            #6B8596;

          font-size:
            12px;
        }

        .ai-empty small {
          display:
            block;

          margin-top:
            5px;

          color:
            #3E5667;

          font-size:
            10px;

          line-height:
            1.5;
        }

        .ai-history-item {
          display:
            flex;

          align-items:
            center;

          gap:
            8px;

          width:
            100%;

          padding:
            8px;

          margin-bottom:
            4px;

          border:
            1px solid
            transparent;

          border-radius:
            13px;

          background:
            transparent;

          cursor:
            pointer;

          transition:
            background .16s ease,
            border-color .16s ease;

          -webkit-tap-highlight-color:
            transparent;

          user-select:
            none;

          touch-action:
            manipulation;
        }

        .ai-history-item:hover {
          background:
            rgba(255,255,255,.035);

          border-color:
            rgba(255,255,255,.045);
        }

        .ai-history-item:active {
          background:
            rgba(0,194,255,.07);
        }

        .ai-history-icon {
          width:
            35px;

          height:
            35px;

          min-width:
            35px;

          border-radius:
            10px;

          background:
            rgba(0,194,255,.07);

          color:
            #00C2FF;

          display:
            flex;

          align-items:
            center;

          justify-content:
            center;
        }

        .ai-history-text {
          flex:
            1;

          min-width:
            0;

          overflow:
            hidden;
        }

        .ai-history-name {
          color:
            #D8EAF2;

          font-size:
            12px;

          line-height:
            1.35;

          white-space:
            nowrap;

          overflow:
            hidden;

          text-overflow:
            ellipsis;
        }

        .ai-history-meta {
          margin-top:
            3px;

          color:
            #506A7B;

          font-size:
            9px;
        }

        .ai-delete {
          width:
            29px;

          height:
            29px;

          min-width:
            29px;

          border:
            0;

          border-radius:
            9px;

          background:
            transparent;

          color:
            #506979;

          display:
            flex;

          align-items:
            center;

          justify-content:
            center;

          cursor:
            pointer;

          opacity:
            0;

          transition:
            background .16s ease,
            color .16s ease,
            opacity .16s ease;

          -webkit-tap-highlight-color:
            transparent;
        }

        .ai-history-item:hover
        .ai-delete {
          opacity:
            1;
        }

        .ai-delete:hover {
          background:
            rgba(239,68,68,.1);

          color:
            #ff6b6b;
        }

        .ai-sidebar-bottom {
          flex-shrink:
            0;

          padding:
            12px;

          border-top:
            1px solid
            rgba(255,255,255,.06);

          background:
            rgba(5,14,21,.5);
        }

        .ai-user-card {
          display:
            flex;

          align-items:
            center;

          gap:
            10px;

          padding:
            10px;

          border-radius:
            13px;

          background:
            rgba(255,255,255,.025);

          border:
            1px solid
            rgba(255,255,255,.045);

          cursor:
            pointer;

          transition:
            background .18s ease,
            border-color .18s ease,
            transform .15s ease;
        }

        .ai-user-card:hover {
          background:
            rgba(0,194,255,.06);

          border-color:
            rgba(0,194,255,.14);

          transform:
            translateY(-1px);
        }

        .ai-user-card:active {
          transform:
            scale(.985);
        }

        .ai-user-icon {
          color:
            #00C2FF;

          flex-shrink:
            0;
        }

        .ai-user-info {
          min-width:
            0;

          flex:
            1;
        }

        .ai-user-name {
          color:
            #EAF8FF;

          font-size:
            12px;

          font-weight:
            700;

          white-space:
            nowrap;

          overflow:
            hidden;

          text-overflow:
            ellipsis;
        }

        .ai-user-email {
          margin-top:
            2px;

          color:
            #60798B;

          font-size:
            9px;

          white-space:
            nowrap;

          overflow:
            hidden;

          text-overflow:
            ellipsis;
        }

        .ai-profile-hint {
          color:
            #4F6878;

          font-size:
            9px;

          margin-top:
            2px;
        }

        .ai-menu {
          display:
            flex;

          align-items:
            center;

          gap:
            10px;

          padding:
            9px 8px;

          margin-top:
            5px;

          border-radius:
            10px;

          color:
            #71899A;

          font-size:
            12px;

          cursor:
            pointer;

          transition:
            background .16s ease,
            color .16s ease;
        }

        .ai-menu:hover {
          background:
            rgba(255,255,255,.035);

          color:
            #C9E5F0;
        }

        .ai-submenu {
          margin-left:
            24px;

          margin-bottom:
            3px;
        }

        .ai-submenu-item {
          display:
            flex;

          align-items:
            center;

          gap:
            9px;

          padding:
            8px;

          border-radius:
            9px;

          color:
            #8197A6;

          font-size:
            11px;

          cursor:
            pointer;

          -webkit-tap-highlight-color:
            transparent;

          transition:
            background .16s ease,
            color .16s ease;
        }

        .ai-submenu-item:hover {
          background:
            rgba(255,255,255,.035);

          color:
            #fff;
        }

        .ai-about {
          border-top:
            1px solid
            rgba(255,255,255,.05);

          padding-top:
            9px;

          margin-top:
            3px;
        }

        .ai-open-btn {
          position: fixed;
          top: calc(env(safe-area-inset-top, 0px) + 17px);
          left: 16px;

          width: 42px;
          height: 42px;
          padding: 0;

          display: flex;
          align-items: center;
          justify-content: center;

          border-radius: 13px;
          border: 1px solid rgba(0,194,255,.22);

          background: rgba(10,27,40,.92);
          -webkit-backdrop-filter: blur(10px);
          backdrop-filter: blur(10px);

          color: #00C2FF;

          box-shadow: 0 6px 18px rgba(0,0,0,.28);

          cursor: pointer;
          z-index: 999;

          -webkit-tap-highlight-color: transparent;
          touch-action: manipulation;

          transition:
            transform .15s ease,
            background .2s ease;
        }

        .ai-open-btn:active {
          transform: scale(.92);
          background: rgba(0,194,255,.16);
        }

        .ai-open-btn svg {
          pointer-events: none;
        }

        .ai-mobile-close {
          display:
            none;
        }


        /* ==================================================
           TAMPILAN MODERN SIDEBAR
        ================================================== */

        @keyframes aiItemIn {
          from { opacity: 0; transform: translateX(-6px); }
          to { opacity: 1; transform: translateX(0); }
        }

        .ai-sidebar {
          background:
            radial-gradient(
              ellipse 120% 38% at 0% 0%,
              rgba(0,194,255,.11),
              transparent 70%
            ),
            linear-gradient(
              180deg,
              #0A1B28 0%,
              #07131D 100%
            );
          border-right: 1px solid rgba(0,194,255,.1);
        }

        .ai-brand-logo {
          border: 1px solid rgba(0,194,255,.24);
          box-shadow: 0 8px 26px rgba(0,194,255,.2);
        }

        .ai-brand-name span {
          font-weight: 300;
        }

        .ai-brand-sub {
          color: #8AA3B4;
        }

        .ai-new-chat {
          border: 1px solid rgba(0,194,255,.35);
          border-radius: 15px;
          background:
            linear-gradient(
              135deg,
              rgba(0,194,255,.28),
              rgba(0,143,232,.14)
            );
          color: #E8FAFF;
          box-shadow:
            0 8px 22px rgba(0,194,255,.14),
            inset 0 1px 0 rgba(255,255,255,.08);
        }

        .ai-new-chat:hover {
          background:
            linear-gradient(
              135deg,
              rgba(0,194,255,.38),
              rgba(0,143,232,.2)
            );
          border-color: rgba(0,194,255,.55);
          box-shadow:
            0 10px 26px rgba(0,194,255,.2),
            inset 0 1px 0 rgba(255,255,255,.1);
        }

        .ai-new-chat-icon {
          border-radius: 10px;
          background: linear-gradient(135deg, #2BD6FF, #00A8E8);
          box-shadow: 0 4px 12px rgba(0,194,255,.4);
        }

        .ai-history-title {
          color: #7D97A9;
        }

        .ai-history-count {
          background: rgba(0,194,255,.1);
          color: #7FDCFF;
        }

        .ai-empty-icon {
          background: rgba(0,194,255,.1);
          border: 1px solid rgba(0,194,255,.16);
          box-shadow: 0 6px 20px rgba(0,194,255,.1);
        }

        .ai-empty p {
          color: #8AA3B4;
        }

        .ai-empty small {
          color: #5D7B8E;
        }

        .ai-history-item {
          border-radius: 14px;
          background: rgba(255,255,255,.02);
          animation: aiItemIn .3s ease both;
        }

        .ai-history-item:hover {
          background: rgba(0,194,255,.07);
          border-color: rgba(0,194,255,.2);
        }

        .ai-history-icon {
          border-radius: 10px;
          background: rgba(0,194,255,.09);
          color: #00C2FF;
        }

        .ai-history-name {
          color: #E1EEF5;
          font-weight: 600;
        }

        .ai-history-meta {
          color: #6D889A;
        }

        .ai-delete:hover {
          background: rgba(255,90,90,.14);
          color: #FF7B7B;
        }

        .ai-sidebar-bottom {
          border-top: 1px solid rgba(0,194,255,.1);
          background:
            linear-gradient(
              180deg,
              rgba(255,255,255,.015),
              rgba(0,0,0,.14)
            );
        }

        .ai-user-card {
          border: 1px solid rgba(0,194,255,.18);
          border-radius: 16px;
          background:
            linear-gradient(
              135deg,
              rgba(0,194,255,.1),
              rgba(255,255,255,.03)
            );
        }

        .ai-user-card:hover {
          border-color: rgba(0,194,255,.4);
          background:
            linear-gradient(
              135deg,
              rgba(0,194,255,.16),
              rgba(255,255,255,.04)
            );
        }

        .ai-user-icon {
          width: 40px;
          height: 40px;
          min-width: 40px;
          padding: 9px;
          border-radius: 50%;
          color: #00C2FF;
          background: rgba(0,194,255,.12);
          border: 1px solid rgba(0,194,255,.25);
        }

        .ai-user-name {
          color: #F1FAFF;
        }

        .ai-user-email {
          color: #8AA3B4;
        }

        .ai-profile-hint {
          color: #5F8EA5;
        }

        .ai-menu {
          border-radius: 12px;
          color: #A9C4D3;
        }

        .ai-menu:hover {
          background: rgba(0,194,255,.08);
          color: #DFF7FF;
        }

        .ai-submenu-item:hover {
          background: rgba(0,194,255,.08);
        }

        @media (prefers-reduced-motion: reduce) {
          .ai-history-item { animation: none; }
        }

        @media (max-width: 767px) {

          .ai-sidebar {
            position:
              fixed;

            top:
              0;

            left:
              0;

            width:
              min(292px, 84vw);

            height:
              100dvh;

            max-height:
              100dvh;

            transform:
              translateX(
                ${open ? "0" : "-105%"}
              );

            transition:
              transform .28s cubic-bezier(.22,.61,.36,1),
              visibility 0s linear ${open ? "0s" : ".28s"};

            visibility:
              ${open ? "visible" : "hidden"};

            box-shadow:
              ${
                open
                  ? "12px 0 45px rgba(0,0,0,.38)"
                  : "none"
              };

            overscroll-behavior:
              contain;
          }

          .ai-sidebar-top {
            padding:
              calc(
                18px +
                env(safe-area-inset-top)
              )
              16px
              15px;
          }

          .ai-history {
            padding:
              4px
              10px
              calc(
                18px +
                env(safe-area-inset-bottom)
              );

            overflow-y:
              scroll;

            touch-action:
              pan-y;

            -webkit-overflow-scrolling:
              touch;

            overscroll-behavior:
              contain;
          }

          .ai-mobile-close {
            width:
              31px;

            height:
              31px;

            min-width:
              31px;

            border:
              0;

            border-radius:
              9px;

            background:
              rgba(255,255,255,.05);

            color:
              #7690A1;

            display:
              flex;

            align-items:
              center;

            justify-content:
              center;

            cursor:
              pointer;

            -webkit-tap-highlight-color:
              transparent;
          }

          .ai-delete {
            opacity:
              1;
          }

          .ai-history-item {
            min-height:
              51px;

            padding:
              8px
              7px;

            margin-bottom:
              5px;
          }

          .ai-history-title {
            padding:
              10px
              7px;
          }

          .ai-new-chat {
            min-height:
              48px;
          }
        }

        /* ---------- Hapus semua + cari riwayat ---------- */
        .ai-history-right {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .ai-history-clear {
          border: 0;
          background: transparent;
          color: #ff7b7b;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: .3px;
          text-transform: none;
          padding: 3px 4px;
          border-radius: 6px;
          cursor: pointer;
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
        }

        .ai-history-clear:hover {
          background: rgba(255,107,107,.1);
        }

        .ai-search {
          position: relative;
          display: flex;
          align-items: center;
          margin: 2px 0 10px;
        }

        .ai-search-icon {
          position: absolute;
          left: 11px;
          color: #60798B;
          pointer-events: none;
        }

        .ai-search-input {
          width: 100%;
          height: 36px;
          padding: 0 32px 0 33px;
          border-radius: 10px;
          border: 1px solid rgba(255,255,255,.07);
          background: rgba(255,255,255,.035);
          color: #DDEBF2;
          font-size: 12px;
          outline: none;
          transition: border-color .16s ease, background .16s ease;
        }

        .ai-search-input::placeholder {
          color: #536B7D;
        }

        .ai-search-input:focus {
          border-color: rgba(0,194,255,.4);
          background: rgba(0,194,255,.05);
        }

        .ai-search-clear {
          position: absolute;
          right: 6px;
          width: 24px;
          height: 24px;
          border: 0;
          border-radius: 50%;
          background: transparent;
          color: #71899A;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          touch-action: manipulation;
        }

        .ai-history-group {
          margin-bottom: 6px;
        }

        .ai-history-group-label {
          padding: 8px 7px 5px;
          color: #4F677A;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: .6px;
        }

        /* ---------- Form ubah password (SweetAlert) ---------- */
        .ai-pw-form {
          text-align: left;
        }

        .ai-pw-label {
          display: block;
          margin: 10px 2px 6px;
          color: #8EACBC;
          font-size: 12px;
          font-weight: 600;
        }

        .ai-pw-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }

        .ai-pw-input {
          width: 100%;
          height: 44px;
          padding: 0 44px 0 14px;
          border-radius: 12px;
          border: 1px solid rgba(255,255,255,.1);
          background: rgba(255,255,255,.04);
          color: #F1FAFF;
          font-size: 14px;
          outline: none;
          box-sizing: border-box;
        }

        .ai-pw-input:focus {
          border-color: rgba(0,194,255,.55);
          background: rgba(0,194,255,.05);
        }

        .ai-pw-input::placeholder {
          color: #536B7D;
        }

        .ai-pw-eye {
          position: absolute;
          right: 6px;
          width: 34px;
          height: 34px;
          border: 0;
          border-radius: 9px;
          background: transparent;
          color: #71899A;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          touch-action: manipulation;
        }

        .ai-pw-eye:hover {
          color: #00C2FF;
        }

        /* ---------- Modern: cari riwayat & grup ---------- */
        .ai-search-input {
          height: 38px;
          border-radius: 12px;
          border: 1px solid rgba(0,194,255,.14);
          background: rgba(255,255,255,.04);
        }

        .ai-search-input:focus {
          border-color: rgba(0,194,255,.5);
          background: rgba(0,194,255,.06);
          box-shadow: 0 0 0 3px rgba(0,194,255,.1);
        }

        .ai-history-group-label {
          color: #6F8CA0;
        }

        .ai-history-clear {
          color: #FF8A8A;
        }

        /* ==================================================
           MODERN MINIMAL (tenang, animasi halus)
        ================================================== */

        @keyframes aiSbFade {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes aiSubIn {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes aiDotPulse {
          0% { box-shadow: 0 0 0 0 rgba(52,211,153,.45); }
          70% { box-shadow: 0 0 0 6px rgba(52,211,153,0); }
          100% { box-shadow: 0 0 0 0 rgba(52,211,153,0); }
        }

        .ai-sidebar {
          background: linear-gradient(180deg, #0A1824 0%, #08131C 100%);
          border-right: 1px solid rgba(255,255,255,.06);
        }

        .ai-sidebar-top,
        .ai-sidebar-bottom {
          animation: aiSbFade .45s ease both;
        }

        .ai-brand-logo {
          border: 1px solid rgba(255,255,255,.08);
          box-shadow: none;
          transition: transform .25s ease;
        }

        .ai-brand:hover .ai-brand-logo {
          transform: rotate(-4deg) scale(1.04);
        }

        .ai-brand-sub {
          color: #7C95A6;
        }

        /* Tombol percakapan baru */
        .ai-new-chat {
          border: 1px solid rgba(0,194,255,.22);
          border-radius: 14px;
          background: rgba(0,194,255,.1);
          box-shadow: none;
          color: #E4F8FF;
        }

        .ai-new-chat:hover {
          background: rgba(0,194,255,.16);
          border-color: rgba(0,194,255,.4);
          box-shadow: 0 6px 18px rgba(0,194,255,.1);
        }

        .ai-new-chat-icon {
          background: #00C2FF;
          box-shadow: none;
          transition: transform .3s ease;
        }

        .ai-new-chat:hover .ai-new-chat-icon {
          transform: rotate(90deg);
        }

        /* Riwayat */
        .ai-history-count {
          background: rgba(255,255,255,.06);
          color: #8AA3B4;
        }

        .ai-history-item {
          position: relative;
          background: transparent;
          border-radius: 12px;
          animation: aiSbFade .35s ease both;
          transition:
            background .2s ease,
            border-color .2s ease,
            transform .2s ease;
        }

        .ai-history-item::before {
          content: "";
          position: absolute;
          left: 0;
          top: 50%;
          width: 3px;
          height: 18px;
          border-radius: 0 3px 3px 0;
          background: #00C2FF;
          transform: translateY(-50%) scaleY(0);
          transition: transform .2s ease;
        }

        .ai-history-item:hover {
          background: rgba(255,255,255,.04);
          border-color: transparent;
          transform: translateX(2px);
        }

        .ai-history-item:hover::before {
          transform: translateY(-50%) scaleY(1);
        }

        .ai-history-item:nth-child(2) { animation-delay: .03s; }
        .ai-history-item:nth-child(3) { animation-delay: .06s; }
        .ai-history-item:nth-child(4) { animation-delay: .09s; }
        .ai-history-item:nth-child(5) { animation-delay: .12s; }
        .ai-history-item:nth-child(n+6) { animation-delay: .15s; }

        .ai-history-icon {
          background: rgba(255,255,255,.05);
          color: #7FDCFF;
          transition: background .2s ease, color .2s ease;
        }

        .ai-history-item:hover .ai-history-icon {
          background: rgba(0,194,255,.14);
          color: #00C2FF;
        }

        .ai-history-name {
          font-weight: 500;
        }

        .ai-history-meta {
          color: #668093;
        }

        /* Pencarian */
        .ai-search-input {
          border: 1px solid rgba(255,255,255,.08);
          background: rgba(255,255,255,.035);
          transition:
            border-color .2s ease,
            background .2s ease,
            box-shadow .2s ease;
        }

        .ai-search-input:focus {
          border-color: rgba(0,194,255,.45);
          background: rgba(0,194,255,.05);
          box-shadow: 0 0 0 3px rgba(0,194,255,.08);
        }

        /* Bawah */
        .ai-sidebar-bottom {
          border-top: 1px solid rgba(255,255,255,.06);
          background: rgba(0,0,0,.12);
        }

        .ai-user-card {
          border: 1px solid rgba(255,255,255,.07);
          border-radius: 14px;
          background: rgba(255,255,255,.035);
        }

        .ai-user-card:hover {
          border-color: rgba(0,194,255,.28);
          background: rgba(0,194,255,.06);
          transform: none;
        }

        .ai-user-card:active {
          transform: scale(.985);
        }

        /* Avatar (foto akun / huruf awal) */
        .ai-avatar-wrap {
          position: relative;
          flex-shrink: 0;
        }

        .ai-avatar {
          width: 100%;
          height: 100%;
          border-radius: 50%;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(
            135deg,
            rgba(0,194,255,.24),
            rgba(0,194,255,.06)
          );
          border: 1px solid rgba(0,194,255,.28);
          color: #00C2FF;
          font-weight: 800;
          transition: transform .25s ease;
        }

        .ai-user-card:hover .ai-avatar {
          transform: scale(1.05);
        }

        .ai-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .ai-avatar-dot {
          position: absolute;
          right: -1px;
          bottom: -1px;
          width: 11px;
          height: 11px;
          border-radius: 50%;
          background: #34D399;
          border: 2px solid #0A1824;
          animation: aiDotPulse 2.4s ease-out infinite;
        }

        .ai-user-name {
          font-weight: 600;
        }

        .ai-profile-hint {
          color: #668093;
        }

        /* Menu */
        .ai-menu {
          transition:
            background .2s ease,
            color .2s ease,
            padding-left .2s ease;
        }

        .ai-menu:hover {
          background: rgba(255,255,255,.05);
          color: #DFF7FF;
          padding-left: 11px;
        }

        .ai-submenu {
          animation: aiSubIn .22s ease both;
        }

        .ai-submenu-item {
          transition:
            background .2s ease,
            color .2s ease,
            padding-left .2s ease;
        }

        .ai-submenu-item:hover {
          background: rgba(255,255,255,.05);
          padding-left: 11px;
        }

        .ai-open-btn {
          border: 1px solid rgba(255,255,255,.1);
          box-shadow: 0 6px 16px rgba(0,0,0,.25);
        }

        @media (prefers-reduced-motion: reduce) {
          .ai-sidebar-top,
          .ai-sidebar-bottom,
          .ai-history-item,
          .ai-submenu,
          .ai-avatar-dot {
            animation: none;
          }

          .ai-history-item:hover,
          .ai-menu:hover,
          .ai-submenu-item:hover {
            transform: none;
            padding-left: 8px;
          }

          .ai-brand:hover .ai-brand-logo,
          .ai-new-chat:hover .ai-new-chat-icon,
          .ai-user-card:hover .ai-avatar {
            transform: none;
          }
        }
      `}</style>

      {/* ==================================================
          AREA SWIPE
      ================================================== */}

      {mobile && !open && (
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          style={{
            position: "fixed",
            // mulai di bawah header supaya tombol menu bisa diklik
            top: "calc(130px + env(safe-area-inset-top, 0px))",
            left: 0,
            bottom: 0,
            width: "45px",
            zIndex: 997,
            pointerEvents: "auto",
            touchAction: "pan-y",
          }}
        />
      )}

      {/* ==================================================
          OVERLAY
      ================================================== */}

      {mobile && open && (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.48)",
            backdropFilter: "blur(3px)",
            WebkitBackdropFilter: "blur(3px)",
            zIndex: 998,
          }}
        />
      )}

      {/* ==================================================
          SIDEBAR
      ================================================== */}

      <aside
        className="ai-sidebar"
        onTouchStart={(e) => {
          if (
            e.target.closest(
              ".ai-history"
            )
          ) {
            return;
          }

          handleTouchStart(e);
        }}
        onTouchMove={(e) => {
          if (
            e.target.closest(
              ".ai-history"
            )
          ) {
            return;
          }

          handleTouchMove(e);
        }}
        onTouchEnd={(e) => {
          if (
            e.target.closest(
              ".ai-history"
            )
          ) {
            return;
          }

          handleTouchEnd(e);
        }}
      >

        {/* ==================================================
            TOP
        ================================================== */}

        <div className="ai-sidebar-top">

          <div className="ai-brand-row">

            <div className="ai-brand">

              <img
                src="/logo.svg"
                alt="AI.Ind"
                className="ai-brand-logo"
              />

              <div>

                <h2 className="ai-brand-name">
                  AI
                  <span>.Ind</span>
                </h2>

                <div className="ai-brand-sub">
                  Asisten AI buatan Indonesia
                </div>

              </div>

            </div>

            {mobile && (
              <button
                type="button"
                className="ai-mobile-close"
                onClick={() =>
                  setOpen(false)
                }
                aria-label="Tutup sidebar"
              >
                <FiX size={17} />
              </button>
            )}

          </div>

          <button
            type="button"
            className="ai-new-chat"
            onClick={handleChatBaru}
          >

            <span className="ai-new-chat-icon">
              <FiPlus size={17} />
            </span>

            <span>
              Percakapan baru
            </span>

          </button>

        </div>

        {/* ==================================================
            HISTORY
        ================================================== */}

        <div className="ai-history">

          <div className="ai-history-title">

            <span>
              Riwayat percakapan
            </span>

            {uniqueHistory.length > 0 && (
              <div className="ai-history-right">

                <span className="ai-history-count">
                  {uniqueHistory.length}
                </span>

                <button
                  type="button"
                  className="ai-history-clear"
                  onClick={handleClearAllHistory}
                >
                  Hapus semua
                </button>

              </div>
            )}

          </div>

          {uniqueHistory.length > 0 && (
            <div className="ai-search">

              <FiSearch
                size={14}
                className="ai-search-icon"
              />

              <input
                type="text"
                className="ai-search-input"
                value={search}
                onChange={(e) =>
                  setSearch(e.target.value)
                }
                placeholder="Cari percakapan..."
                aria-label="Cari percakapan"
              />

              {search && (
                <button
                  type="button"
                  className="ai-search-clear"
                  onClick={() => setSearch("")}
                  aria-label="Hapus pencarian"
                >
                  <FiX size={13} />
                </button>
              )}

            </div>
          )}

          {uniqueHistory.length === 0 ? (

            <div className="ai-empty">

              <div className="ai-empty-icon">
                <FiMessageSquare size={20} />
              </div>

              <p>
                Belum ada percakapan
              </p>

              <small>
                Pesan yang kamu kirim
                akan otomatis tersimpan
              </small>

            </div>

          ) : groupedHistory.length === 0 ? (

            <div className="ai-empty">

              <div className="ai-empty-icon">
                <FiSearch size={20} />
              </div>

              <p>
                Tidak ada hasil
              </p>

              <small>
                Coba kata kunci lain
              </small>

            </div>

          ) : (

            groupedHistory.map((group) => (
              <div
                key={group.label}
                className="ai-history-group"
              >

                <div className="ai-history-group-label">
                  {group.label}
                </div>

                {group.items.map((chat) => {

                const chatKey =
                  getChatKey(chat);

                const index =
                  uniqueHistory.indexOf(chat);

                return (
                  <div
                    key={chatKey}
                    className="ai-history-item"
                    onClick={(e) =>
                      handleOpenChat(
                        chat,
                        e
                      )
                    }
                  >

                    <div className="ai-history-icon">
                      <FiMessageSquare
                        size={15}
                      />
                    </div>

                    <div className="ai-history-text">

                      <div className="ai-history-name">
                        {chat.title ||
                          "Percakapan baru"}
                      </div>

                      <div className="ai-history-meta">
                        {Array.isArray(
                          chat.messages
                        )
                          ? `${chat.messages.length} pesan`
                          : "Percakapan"}
                      </div>

                    </div>

                    <button
                      type="button"
                      className="ai-delete"
                      onClick={(e) =>
                        handleDeleteHistory(
                          e,
                          chat,
                          index
                        )
                      }
                      aria-label="Hapus percakapan"
                    >
                      <FiTrash2 size={13} />
                    </button>

                  </div>
                );
                })}

              </div>
            ))

          )}

        </div>

        {/* ==================================================
            BOTTOM
        ================================================== */}

        <div className="ai-sidebar-bottom">

          {/* ==================================================
              USER CARD
          ================================================== */}

          <div
            className="ai-user-card"
            onClick={handleProfile}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" ||
                e.key === " "
              ) {
                e.preventDefault();
                handleProfile();
              }
            }}
          >

            <Avatar user={user} size={40} />

            <div className="ai-user-info">

              <div className="ai-user-name">
                {user?.nama ||
                  user?.name ||
                  "Belum Login"}
              </div>

              <div className="ai-user-email">
                {user?.email ||
                  "Masuk untuk menggunakan AI.Ind"}
              </div>

              {user && (
                <div className="ai-profile-hint">
                  Klik untuk profil dan ubah password
                </div>
              )}

            </div>

            {user && (
              <FiCheck
                size={14}
                color="#00C2FF"
                strokeWidth={2.5}
              />
            )}

          </div>

          {/* ==================================================
              PENGATURAN
          ================================================== */}

          <div
            className="ai-menu"
            onClick={() =>
              setSettingOpen(
                (prev) => !prev
              )
            }
          >

            <FiSettings
              size={15}
              strokeWidth={1.9}
            />

            <span
              style={{
                flex: 1,
              }}
            >
              Pengaturan
            </span>

            {settingOpen ? (
              <FiChevronUp
                size={14}
              />
            ) : (
              <FiChevronDown
                size={14}
              />
            )}

          </div>

          {settingOpen && (
            <div className="ai-submenu">

              {/* PROFILE */}

              <div
                className="ai-submenu-item"
                onClick={handleProfile}
              >

                <FiUser
                  size={14}
                  color="#00C2FF"
                />

                Profil Akun

              </div>

              {/* LOGOUT */}

              <div
                className="ai-submenu-item"
                style={{
                  color: "#ff6b6b",
                }}
                onClick={
                  handleLogout
                }
              >

                <FiLogOut size={14} />

                Keluar

              </div>

            </div>
          )}

          {/* ==================================================
              ABOUT
          ================================================== */}

          <div
            className="ai-menu ai-about"
            onClick={handleAbout}
          >

            <FiInfo
              size={15}
              strokeWidth={1.9}
            />

            Tentang AI.Ind

          </div>

        </div>

      </aside>
    </>
  );
}

export default Sidebar;