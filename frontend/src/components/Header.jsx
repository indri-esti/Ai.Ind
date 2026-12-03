import { useState, useEffect } from "react";

function pickPhoto(u) {
  if (!u) return "";
  const meta = u.user_metadata || u.userMetadata || {};
  const raw =
    u.photo ||
    u.photoURL ||
    u.photoUrl ||
    u.picture ||
    u.avatar ||
    u.avatar_url ||
    u.avatarUrl ||
    u.image ||
    u.imageUrl ||
    meta.avatar_url ||
    meta.picture ||
    (u.providerData && u.providerData[0] && u.providerData[0].photoURL) ||
    "";
  if (!raw || typeof raw !== "string") return "";
  // foto Google: minta ukuran lebih tajam
  if (raw.includes("googleusercontent.com")) {
    if (/=s\d+(-c)?$/.test(raw)) return raw.replace(/=s\d+(-c)?$/, "=s128-c");
    if (!raw.includes("=")) return raw + "=s128-c";
  }
  return raw;
}

function Header({
  user = null,
  menuOpen = false,
  onMenuClick = () => {},
  onProfileClick = () => {},
}) {
  const meta = (user && (user.user_metadata || user.userMetadata)) || {};
  const email = (user && user.email) || "user@email.com";
  const name =
    (user && (user.displayName || user.full_name || user.name)) ||
    meta.full_name ||
    meta.name ||
    email.split("@")[0];
  const initial = (name || email).trim().charAt(0).toUpperCase() || "U";
  const photo = pickPhoto(user);
  const [imgErr, setImgErr] = useState(false);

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
            min-height: 78px;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 14px;
            padding: calc(18px + env(safe-area-inset-top, 0px)) 28px 18px;
            border-bottom: 1px solid rgba(0, 194, 255, 0.18);
            background:
              radial-gradient(
                ellipse 55% 160% at 0% 0%,
                rgba(0, 194, 255, 0.11),
                transparent 70%
              ),
              linear-gradient(
                180deg,
                rgba(9, 24, 38, 0.99),
                rgba(7, 19, 31, 0.96)
              );
            -webkit-backdrop-filter: blur(18px) saturate(140%);
            backdrop-filter: blur(18px) saturate(140%);
            box-shadow: 0 8px 26px rgba(0, 0, 0, 0.28);
          }

          .hd-glow {
            position: absolute;
            top: -90px;
            left: 6%;
            width: 340px;
            height: 160px;
            background: rgba(0, 194, 255, 0.14);
            filter: blur(60px);
            pointer-events: none;
          }

          .hd-line {
            position: absolute;
            left: 0;
            bottom: 0;
            width: 100%;
            height: 1px;
            overflow: hidden;
            background: linear-gradient(
              90deg,
              rgba(0, 194, 255, 0.7),
              rgba(0, 194, 255, 0.18) 45%,
              transparent 85%
            );
            pointer-events: none;
          }

          .hd-line::after {
            content: "";
            position: absolute;
            top: 0;
            left: 0;
            width: 20%;
            height: 100%;
            background: linear-gradient(
              90deg,
              transparent,
              rgba(150, 230, 255, 0.95),
              transparent
            );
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
            border-radius: 14px;
            cursor: pointer;
            color: #cdeefb;
            background: linear-gradient(
              180deg,
              rgba(0, 194, 255, 0.16),
              rgba(0, 194, 255, 0.05)
            );
            border: 1px solid rgba(0, 194, 255, 0.3);
            box-shadow:
              inset 0 1px 0 rgba(255, 255, 255, 0.08),
              0 0 16px rgba(0, 194, 255, 0.12);
            -webkit-tap-highlight-color: transparent;
            transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
          }

          .hd-menu:hover {
            border-color: rgba(0, 194, 255, 0.55);
            box-shadow:
              inset 0 1px 0 rgba(255, 255, 255, 0.1),
              0 0 22px rgba(0, 194, 255, 0.25);
          }

          .hd-menu:active { transform: scale(0.92); }

          .hd-menu:focus-visible {
            outline: 2px solid #55d9ff;
            outline-offset: 2px;
          }

          /* ikon 2 garis (panjang + pendek) -> X saat terbuka */
          .hd-menu-icon {
            position: relative;
            display: block;
            width: 20px;
            height: 12px;
          }

          .hd-menu-icon i {
            position: absolute;
            right: 0;
            height: 2px;
            border-radius: 2px;
            background: currentColor;
            transition:
              transform 0.3s cubic-bezier(0.22, 1, 0.36, 1),
              width 0.3s cubic-bezier(0.22, 1, 0.36, 1),
              top 0.3s cubic-bezier(0.22, 1, 0.36, 1);
          }

          .hd-menu-icon i:nth-child(1) { top: 0; width: 20px; }
          .hd-menu-icon i:nth-child(2) { top: 10px; width: 12px; }

          .hd-menu:hover .hd-menu-icon i:nth-child(2) { width: 20px; }

          .hd-menu.is-open .hd-menu-icon i:nth-child(1) {
            top: 5px;
            width: 20px;
            transform: rotate(45deg);
          }
          .hd-menu.is-open .hd-menu-icon i:nth-child(2) {
            top: 5px;
            width: 20px;
            transform: rotate(-45deg);
          }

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

          .hd-avatar img {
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
              min-height: 70px;
              gap: 12px;
              padding: calc(14px + env(safe-area-inset-top, 0px)) 16px 14px 16px;
            }

            .hd-left { gap: 14px; }

            .hd-menu {
              width: 42px;
              height: 42px;
              border-radius: 13px;
            }

            .hd-title { font-size: 25px; }

            .hd-sub { font-size: 12px; margin-top: 4px; }

            .hd-status { display: none; }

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
              border: 2px solid rgba(0, 194, 255, 0.35);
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
            </span>
          </button>

          <div className="hd-brand">
            <h2 className="hd-title">
              <span className="hd-ai">AI</span>
              <span className="hd-dot" />
              <span className="hd-ind">Ind</span>
            </h2>

            <p className="hd-sub">Asisten AI buatan Indonesia</p>
          </div>
        </div>

        <div className="hd-right">
          <div className="hd-status">
            <span className="hd-status-dot" />
            <span>Siap membantu</span>
          </div>

          <button
            type="button"
            className="hd-profile"
            onClick={onProfileClick}
            aria-label={`Akun ${email}`}
            title={email}
          >
            <span className="hd-avatar">
              {photo && !imgErr ? (
                <img
                  src={photo}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setImgErr(true)}
                />
              ) : (
                initial
              )}
              <span className="hd-avatar-on" />
            </span>

            <span className="hd-info">
              <span className="hd-name">{name}</span>
              <span className="hd-email">{email}</span>
            </span>
          </button>
        </div>

        <div className="hd-line" />
      </header>
    </>
  );
}

export default Header;