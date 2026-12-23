import { useState, useEffect } from "react";

// Ganti USERNAME dengan username Saweria kamu
const SAWERIA_URL = "https://saweria.co/indridev";

// Baca user dari localStorage (sama seperti Sidebar)
function readStoredUser() {
  try {
    const data = localStorage.getItem("user");
    if (!data) return null;
    const parsed = JSON.parse(data);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (e) {
    return null;
  }
}

// Ambil URL foto (field "foto" dipakai Sidebar)
function pickPhoto(u) {
  if (!u) return "";
  const meta = u.user_metadata || u.userMetadata || {};
  const raw =
    u.foto ||
    u.picture ||
    u.photo ||
    u.photoURL ||
    u.photoUrl ||
    u.avatar ||
    u.avatar_url ||
    u.avatarUrl ||
    u.image ||
    u.imageUrl ||
    meta.avatar_url ||
    meta.picture ||
    (u.providerData && u.providerData[0] && u.providerData[0].photoURL) ||
    "";
  return typeof raw === "string" && /^https?:\/\//i.test(raw) ? raw : "";
}

function pickName(u) {
  if (!u) return "";
  const meta = u.user_metadata || u.userMetadata || {};
  return (
    u.nama ||
    u.displayName ||
    u.full_name ||
    u.name ||
    meta.full_name ||
    meta.name ||
    ""
  );
}

// Huruf yang dipegang robot (x = posisi di tulisan, y = tinggi huruf)
const BOT_STOPS = [
  { x: 90, y: 0 }, // d
  { x: 72, y: 5 }, // n
  { x: 56, y: 0 }, // I (Ind)
  { x: 33, y: 0 }, // I (AI)
  { x: 13, y: 0 }, // A
  { x: 56, y: 0 }, // I (Ind)
];

function Header({
  user = null,
  menuOpen = false,
  onMenuClick = () => {},
  onProfileClick = () => {},
}) {
  const [stored, setStored] = useState(readStoredUser);
  const [imgErr, setImgErr] = useState(false);

  const [botStep, setBotStep] = useState(0);
  const [botWalking, setBotWalking] = useState(false);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let stopTimer;
    const timer = setInterval(() => {
      setBotWalking(true);
      setBotStep((n) => (n + 1) % BOT_STOPS.length);
      stopTimer = setTimeout(() => setBotWalking(false), 1200);
    }, 3800);
    return () => {
      clearInterval(timer);
      clearTimeout(stopTimer);
    };
  }, []);

  useEffect(() => {
    const load = () => setStored(readStoredUser());
    load();
    window.addEventListener("storage", load);
    window.addEventListener("aiind-user-updated", load);
    return () => {
      window.removeEventListener("storage", load);
      window.removeEventListener("aiind-user-updated", load);
    };
  }, []);

  const hasUser = Boolean(user || stored);
  const email = (user && user.email) || (stored && stored.email) || "";
  const name =
    pickName(user) ||
    pickName(stored) ||
    (email ? email.split("@")[0] : "") ||
    "Pengguna";
  const initialRaw = String(name || email || "P").trim().charAt(0).toUpperCase();
  const initial = !initialRaw || /[<>&"']/.test(initialRaw) ? "P" : initialRaw;
  const photo = pickPhoto(user) || pickPhoto(stored);
  const label = email || name;

  useEffect(() => {
    setImgErr(false);
  }, [photo]);

  return (
    <>
      <style>
        {`
          @keyframes hdIn {
            from { opacity: 0; transform: translateY(-6px); }
            to { opacity: 1; transform: translateY(0); }
          }

          @keyframes hdInSide {
            from { opacity: 0; transform: translateX(8px); }
            to { opacity: 1; transform: translateX(0); }
          }

          @keyframes hdStatusPulse {
            0% { box-shadow: 0 0 8px rgba(46, 230, 255, 0.9), 0 0 0 0 rgba(46, 230, 255, 0.6); }
            70% { box-shadow: 0 0 8px rgba(46, 230, 255, 0.9), 0 0 0 7px rgba(46, 230, 255, 0); }
            100% { box-shadow: 0 0 8px rgba(46, 230, 255, 0.9), 0 0 0 0 rgba(46, 230, 255, 0); }
          }

          @keyframes hdLineSweep {
            0% { transform: translateX(-120%); }
            70%, 100% { transform: translateX(520%); }
          }

          .hd-root {
            position: relative;
            z-index: 10;
            flex-shrink: 0;
            align-self: stretch;
            box-sizing: border-box;
            width: 100%;
            min-width: 0;
            min-height: 82px;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 14px;
            padding: calc(20px + env(safe-area-inset-top, 0px)) 28px 16px;
            border-radius: 0 0 28px 28px;
            background: linear-gradient(160deg, #0c2a40 0%, #081a2b 55%, #0b1428 100%);
            box-shadow:
              inset 0 -1px 0 rgba(85, 217, 255, 0.28),
              0 10px 30px rgba(0, 0, 0, 0.35);
          }

          /* cahaya aurora yang bergerak pelan */
          .hd-glow {
            position: absolute;
            top: -110px;
            left: -40px;
            width: 320px;
            height: 220px;
            border-radius: 50%;
            background: radial-gradient(circle, rgba(0, 194, 255, 0.28), transparent 68%);
            animation: hdAurora 9s ease-in-out infinite alternate;
            pointer-events: none;
          }

          @keyframes hdAurora {
            from { transform: translateX(0) scale(1); }
            to { transform: translateX(160px) scale(1.2); }
          }

          .hd-line {
            position: absolute;
            left: 28px;
            right: 28px;
            bottom: 0;
            height: 2px;
            overflow: hidden;
            pointer-events: none;
          }

          .hd-line::after {
            content: "";
            position: absolute;
            top: 0;
            left: 0;
            width: 22%;
            height: 100%;
            border-radius: 2px;
            background: linear-gradient(90deg, transparent, #8ee8ff, transparent);
            animation: hdLineSweep 4.2s cubic-bezier(0.45, 0, 0.25, 1) 0.6s infinite;
          }

          /* ---------- KIRI: tombol menu + judul ---------- */
          .hd-left {
            position: relative;
            z-index: 2;
            flex: 1 1 auto;
            min-width: 0;
            display: flex;
            align-items: center;
            gap: 18px;
            animation: hdIn 0.4s cubic-bezier(0.22, 1, 0.36, 1) both;
          }

          .hd-brand {
            min-width: 0;
            flex: 1 1 auto;
            display: flex;
            flex-direction: column;
            align-items: flex-start;
          }

          .hd-menu {
            position: relative;
            flex: 0 0 auto;
            box-sizing: border-box;
            width: 44px;
            height: 44px;
            margin: 0;
            padding: 0;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border: none;
            border-radius: 50%;
            cursor: pointer;
            color: #e4f8ff;
            background: radial-gradient(circle at 30% 25%, rgba(122, 230, 255, 0.28), rgba(0, 194, 255, 0.07) 70%);
            box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.16);
            -webkit-tap-highlight-color: transparent;
            transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.2s ease;
          }

          .hd-menu:hover { background: rgba(0, 194, 255, 0.2); }

          .hd-menu:active { transform: scale(0.86); }

          .hd-menu:focus-visible {
            outline: 2px solid #55d9ff;
            outline-offset: 2px;
          }

          /* ikon 3 garis membulat -> X saat terbuka */
          .hd-menu-icon {
            position: relative;
            display: block;
            width: 20px;
            height: 15px;
          }

          .hd-menu-icon i {
            position: absolute;
            left: 0;
            height: 2.5px;
            border-radius: 3px;
            background: currentColor;
            transition: all 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
          }

          .hd-menu-icon i:nth-child(1) { top: 0; width: 13px; }
          .hd-menu-icon i:nth-child(2) { top: 6px; width: 20px; }
          .hd-menu-icon i:nth-child(3) { top: 12px; left: 7px; width: 13px; background: #38d2ff; }

          .hd-menu.is-open .hd-menu-icon i:nth-child(1) { top: 6px; width: 20px; transform: rotate(45deg); }
          .hd-menu.is-open .hd-menu-icon i:nth-child(2) { width: 0; opacity: 0; }
          .hd-menu.is-open .hd-menu-icon i:nth-child(3) { top: 6px; left: 0; width: 20px; transform: rotate(-45deg); }

          /* ---------- MASKOT ---------- */
          .hd-logo { position: relative; margin-top: 30px; }

          .hd-bot {
            position: absolute;
            z-index: 3;
            top: -35px;
            width: 40px;
            height: 44px;
            margin-left: -20px;
            overflow: visible;
            pointer-events: none;
            transition: left 1.2s linear, top 1.2s ease;
          }

          .hd-bot-body { animation: hdBob 2.4s ease-in-out infinite; }
          .hd-bot-head { transform-origin: 20px 24px; animation: hdTilt 7s ease-in-out infinite; }
          .hd-bot-eyes { transform-origin: 20px 14px; animation: hdBlink 4s infinite; }
          .hd-bot-smile { opacity: 0; animation: hdGrin 6s step-end infinite; }
          .hd-bot-flat { animation: hdSmile 6s step-end infinite; }

          /* kaki & tangan saat jalan */
          .hd-bot-leg { transform-box: fill-box; transform-origin: 50% 0; }
          .hd-bot.is-walking .hd-bot-leg { animation: hdStep 0.4s ease-in-out infinite alternate; }
          .hd-bot.is-walking .hd-bot-leg.kanan { animation-delay: -0.4s; }
          .hd-bot.is-walking .hd-bot-body { animation: hdBob 0.4s ease-in-out infinite; }

          .hd-bot-hold, .hd-bot-free { transition: opacity 0.2s ease; }
          .hd-bot-free, .hd-bot.is-walking .hd-bot-hold { opacity: 0; }
          .hd-bot-hold, .hd-bot.is-walking .hd-bot-free { opacity: 1; }
          .hd-bot.is-walking .hd-bot-hold { opacity: 0; }

          @keyframes hdStep { from { transform: rotate(28deg); } to { transform: rotate(-28deg); } }

          @keyframes hdBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
          @keyframes hdTilt { 0%, 55%, 100% { transform: rotate(0); } 65%, 85% { transform: rotate(-9deg); } }
          @keyframes hdBlink { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(0.1); } }
          @keyframes hdSmile { 0% { opacity: 1; } 60% { opacity: 0; } 88% { opacity: 1; } }
          @keyframes hdGrin { 0% { opacity: 0; } 60% { opacity: 1; } 88% { opacity: 0; } }

          .hd-title {
            margin: 0;
            padding: 0;
            display: flex;
            align-items: flex-end;
            font-size: 28px;
            line-height: 1.1;
            letter-spacing: -1px;
            white-space: nowrap;
          }

          .hd-ai {
            font-weight: 800;
            color: #f1f7fb;
            text-shadow: 0 0 18px rgba(0, 194, 255, 0.22);
          }

          .hd-dot {
            width: 7px;
            height: 7px;
            margin: 0 3px 5px;
            border-radius: 50%;
            background: #00c2ff;
            box-shadow:
              0 0 9px rgba(0, 194, 255, 0.9),
              0 0 20px rgba(0, 194, 255, 0.4);
            flex-shrink: 0;
          }

          .hd-ind {
            font-weight: 300;
            color: #00c2ff;
            background: linear-gradient(90deg, #00c2ff, #55d9ff);
            -webkit-background-clip: text;
            background-clip: text;
            -webkit-text-fill-color: transparent;
          }

          .hd-sub {
            margin: 6px 0 0;
            font-size: 13.5px;
            font-weight: 400;
            line-height: 1.3;
            letter-spacing: 0.1px;
            color: #9fb4c4;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 100%;
          }

          /* ---------- KANAN: status + profil ---------- */
          .hd-right {
            position: relative;
            z-index: 2;
            flex-shrink: 0;
            min-width: 0;
            display: flex;
            align-items: center;
            gap: 10px;
            animation: hdInSide 0.4s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both;
          }

          .hd-donate {
            flex-shrink: 0;
            box-sizing: border-box;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 7px;
            height: 34px;
            padding: 0 14px;
            border-radius: 999px;
            font-size: 12.5px;
            font-weight: 600;
            text-decoration: none;
            color: #ffe2a8;
            background: rgba(255, 184, 64, 0.1);
            border: 1px solid rgba(255, 184, 64, 0.35);
            -webkit-tap-highlight-color: transparent;
            transition: transform 0.2s ease, background 0.2s ease;
          }

          .hd-donate:hover { background: rgba(255, 184, 64, 0.18); }

          .hd-donate:active { transform: scale(0.94); }

          .hd-donate:focus-visible {
            outline: 2px solid #ffc861;
            outline-offset: 2px;
          }

          .hd-donate svg { animation: hdBeat 3.2s ease-in-out infinite; }

          @keyframes hdBeat {
            0%, 70%, 100% { transform: scale(1); }
            76%, 88% { transform: scale(1.22); }
            82% { transform: scale(1); }
          }

          .hd-avatar::before {
            content: "";
            position: absolute;
            inset: -5px;
            border-radius: 50%;
            background: conic-gradient(#00c2ff, #8b7bff, rgba(0, 194, 255, 0.08), #00c2ff);
            -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px));
            mask: radial-gradient(farthest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px));
            animation: hdSpin 5s linear infinite;
            pointer-events: none;
          }

          @keyframes hdSpin { to { transform: rotate(360deg); } }

          .hd-status {
            flex-shrink: 0;
            display: inline-flex;
            align-items: center;
            gap: 8px;
            height: 34px;
            padding: 0 14px;
            border-radius: 999px;
            font-size: 12.5px;
            font-weight: 500;
            color: #cdeefb;
            background: linear-gradient(
              180deg,
              rgba(0, 194, 255, 0.13),
              rgba(0, 194, 255, 0.05)
            );
            border: 1px solid rgba(0, 194, 255, 0.28);
            box-shadow:
              inset 0 1px 0 rgba(255, 255, 255, 0.07),
              0 0 16px rgba(0, 194, 255, 0.1);
            -webkit-backdrop-filter: blur(8px);
            backdrop-filter: blur(8px);
            user-select: none;
          }

          .hd-status-dot {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: #2ee6ff;
            box-shadow: 0 0 8px rgba(46, 230, 255, 0.9);
            animation: hdStatusPulse 1.6s ease-out infinite;
          }

          .hd-profile {
            min-width: 0;
            max-width: 240px;
            height: 44px;
            padding: 4px 14px 4px 4px;
            display: inline-flex;
            align-items: center;
            gap: 10px;
            border-radius: 999px;
            cursor: pointer;
            font-family: inherit;
            text-align: left;
            color: #e6f3fa;
            background: rgba(255, 255, 255, 0.04);
            border: 1px solid rgba(0, 194, 255, 0.22);
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
            -webkit-backdrop-filter: blur(8px);
            backdrop-filter: blur(8px);
            -webkit-tap-highlight-color: transparent;
            transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease;
          }

          .hd-profile:hover {
            border-color: rgba(0, 194, 255, 0.5);
            background: rgba(0, 194, 255, 0.08);
          }

          .hd-profile:active { transform: scale(0.96); }

          .hd-profile:focus-visible {
            outline: 2px solid #55d9ff;
            outline-offset: 2px;
          }

          .hd-avatar {
            position: relative;
            flex-shrink: 0;
            width: 34px;
            height: 34px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            font-weight: 700;
            color: #04202e;
            background: linear-gradient(135deg, #00c2ff, #7ae6ff);
            box-shadow: 0 0 14px rgba(0, 194, 255, 0.35);
          }

          .hd-avatar-img {
            width: 100%;
            height: 100%;
            border-radius: 50%;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
          }

          .hd-avatar-img img {
            width: 100%;
            height: 100%;
            border-radius: 50%;
            object-fit: cover;
            display: block;
          }

          .hd-avatar-on {
            position: absolute;
            right: -1px;
            bottom: -1px;
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: #2ee6a0;
            border: 2px solid #0a1a28;
          }

          .hd-info {
            min-width: 0;
            display: flex;
            flex-direction: column;
            line-height: 1.2;
          }

          .hd-name {
            font-size: 13px;
            font-weight: 600;
            color: #f1f7fb;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .hd-email {
            font-size: 11.5px;
            font-weight: 400;
            color: #8fa7b8;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          /* ---------- HP ---------- */
          @media (max-width: 767px) {
            .hd-root {
              min-height: 78px;
              gap: 12px;
              padding: calc(18px + env(safe-area-inset-top, 0px)) 16px 12px;
            }

            .hd-left { gap: 14px; }

            .hd-menu {
              width: 42px;
              height: 42px;
            }

            .hd-title { font-size: 25px; }

            .hd-sub { font-size: 12px; margin-top: 4px; }

            .hd-status { display: none; }

            .hd-donate {
              width: 40px;
              height: 40px;
              padding: 0;
            }

            .hd-donate-text { display: none; }

            .hd-profile {
              max-width: none;
              height: auto;
              padding: 0;
              gap: 0;
              background: transparent;
              border: none;
              box-shadow: none;
              -webkit-backdrop-filter: none;
              backdrop-filter: none;
            }

            .hd-info { display: none; }

            .hd-avatar {
              width: 40px;
              height: 40px;
              box-sizing: border-box;
            }

            .hd-avatar-on {
              right: -3px;
              bottom: -3px;
            }
          }

          @media (max-width: 340px) {
            .hd-sub { display: none; }
          }

          @media (max-width: 1024px) and (min-width: 768px) {
            .hd-email { display: none; }
            .hd-profile { max-width: 160px; }
          }

          @media (prefers-reduced-motion: reduce) {
            .hd-left,
            .hd-right,
            .hd-status-dot { animation: none; }
            .hd-line::after { animation: none; opacity: 0; }
            .hd-menu-icon i { transition: none; }
            .hd-glow,
            .hd-bot *,
            .hd-donate svg,
            .hd-avatar::before { animation: none; }
          }
        `}
      </style>

      <header className="hd-root">
        <div className="hd-glow" />

        <div className="hd-left">
          <button
            type="button"
            className={`hd-menu${menuOpen ? " is-open" : ""}`}
            onClick={onMenuClick}
            aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
            aria-expanded={menuOpen}
          >
            <span className="hd-menu-icon" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </button>

          <div className="hd-brand">
            <div className="hd-logo">
              <h2 className="hd-title">
                <span className="hd-ai">AI</span>
                <span className="hd-dot" />
                <span className="hd-ind">Ind</span>
              </h2>

              <svg
                className={`hd-bot${botWalking ? " is-walking" : ""}`}
                style={{
                  left: `${BOT_STOPS[botStep].x}%`,
                  top: -35 + BOT_STOPS[botStep].y,
                }}
                viewBox="0 0 40 44"
                aria-hidden="true"
              >
                {/* kaki */}
                <path className="hd-bot-leg" d="M16 33v7h-3" fill="none" stroke="#38d2ff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                <path className="hd-bot-leg kanan" d="M24 33v7h3" fill="none" stroke="#38d2ff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                <g className="hd-bot-body">
                  {/* badan */}
                  <path d="M12 35q0-11 8-11t8 11z" fill="#14a6de" />
                  <path d="M16.5 30h7" stroke="#8ee8ff" strokeWidth="1.5" strokeLinecap="round" />
                  {/* kepala, sama seperti robot di halaman awal */}
                  <g className="hd-bot-head">
                    <path d="M20 5V2" stroke="#38d2ff" strokeWidth="1.8" />
                    <circle cx="20" cy="1.5" r="2" fill="#8ee8ff" />
                    <rect x="4" y="10" width="4" height="9" rx="2" fill="#19b6f0" />
                    <rect x="32" y="10" width="4" height="9" rx="2" fill="#19b6f0" />
                    <rect x="7" y="5" width="26" height="20" rx="8" fill="#22c1f5" />
                    <rect x="10" y="8" width="20" height="14" rx="5" fill="#63dcff" />
                    <g className="hd-bot-eyes">
                      <circle cx="15.3" cy="13.6" r="3" fill="#06223a" />
                      <circle cx="24.7" cy="13.6" r="3" fill="#06223a" />
                      <circle cx="16.3" cy="12.5" r="1.1" fill="#fff" />
                      <circle cx="25.7" cy="12.5" r="1.1" fill="#fff" />
                      <circle cx="14.5" cy="14.8" r="0.5" fill="#fff" />
                      <circle cx="23.9" cy="14.8" r="0.5" fill="#fff" />
                    </g>
                    {/* pipi merona */}
                    <ellipse cx="12.3" cy="18" rx="2" ry="1.2" fill="#ff7fae" opacity="0.85" />
                    <ellipse cx="27.7" cy="18" rx="2" ry="1.2" fill="#ff7fae" opacity="0.85" />
                    {/* mulut selalu senyum */}
                    <path className="hd-bot-flat" d="M17.3 17.8q2.7 3 5.4 0" fill="none" stroke="#06223a" strokeWidth="1.5" strokeLinecap="round" />
                    <path className="hd-bot-smile" d="M16.8 17.6h6.4q-.6 3.8-3.2 3.8t-3.2-3.8z" fill="#06223a" />
                  </g>
                  {/* tangan santai saat jalan */}
                  <g className="hd-bot-free" stroke="#8ee8ff" strokeWidth="3" strokeLinecap="round" fill="none">
                    <path d="M13 28q-6 1-7 7" />
                    <path d="M27 28q6 1 7 7" />
                  </g>
                  {/* tangan memegang huruf */}
                  <g className="hd-bot-hold">
                    <path d="M13 28Q4 32 11 42M27 28q9 4 2 14" fill="none" stroke="#8ee8ff" strokeWidth="3" strokeLinecap="round" />
                    <circle cx="11.5" cy="42.5" r="3" fill="#e9fbff" />
                    <circle cx="28.5" cy="42.5" r="3" fill="#e9fbff" />
                  </g>
                </g>
              </svg>
            </div>

            <p className="hd-sub">Asisten AI buatan Indonesia</p>
          </div>
        </div>

        <div className="hd-right">
          <div className="hd-status">
            <span className="hd-status-dot" />
            <span>Siap membantu</span>
          </div>

          <a
            className="hd-donate"
            href={SAWERIA_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Dukung Ai.Ind lewat Saweria"
            title="Dukung Ai.Ind"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 20s-7-4.4-9-9c-1.2-3 .8-6.5 4.2-6.5 2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.4 0 5.4 3.5 4.2 6.5-2 4.6-9 9-9 9z" />
            </svg>
            <span className="hd-donate-text">Dukung</span>
          </a>

          <button
            type="button"
            className="hd-profile"
            onClick={onProfileClick}
            aria-label={hasUser ? `Akun ${label}` : "Masuk"}
            title={hasUser ? label : "Masuk"}
          >
            <span className="hd-avatar">
              <span className="hd-avatar-img">
                {!hasUser ? (
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                ) : photo && !imgErr ? (
                  <img
                    src={photo}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setImgErr(true)}
                  />
                ) : (
                  initial
                )}
              </span>
              {hasUser && <span className="hd-avatar-on" />}
            </span>

            <span className="hd-info">
              <span className="hd-name">{hasUser ? name : "Belum masuk"}</span>
              {hasUser && email && <span className="hd-email">{email}</span>}
            </span>
          </button>
        </div>

        <div className="hd-line" />
      </header>
    </>
  );
}

export default Header;
