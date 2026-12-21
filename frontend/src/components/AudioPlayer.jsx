import { useEffect, useRef, useState } from "react";

const fmt = (s) => {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const d = Math.floor(s % 60);
  return `${m}:${d.toString().padStart(2, "0")}`;
};

export default function AudioPlayer({ src, autoPlay = true, onClose }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seeking, setSeeking] = useState(false);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;

    const onMeta = () => {
      if (isFinite(a.duration)) {
        setDuration(a.duration);
      } else {
        // mp3 stream kadang durasinya Infinity, paksa hitung
        a.currentTime = 1e101;
        const fix = () => {
          a.removeEventListener("timeupdate", fix);
          a.currentTime = 0;
          setDuration(a.duration);
        };
        a.addEventListener("timeupdate", fix);
      }
    };
    const onTime = () => !seeking && setCurrent(a.currentTime);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnd = () => {
      setPlaying(false);
      setCurrent(0);
    };

    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("durationchange", () => isFinite(a.duration) && setDuration(a.duration));
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("play", onPlay);
    a.addEventListener("pause", onPause);
    a.addEventListener("ended", onEnd);
    return () => {
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("play", onPlay);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("ended", onEnd);
    };
  }, [seeking]);

  useEffect(() => {
    const a = audioRef.current;
    if (a && autoPlay) a.play().catch(() => {});
  }, [src, autoPlay]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    a.paused ? a.play() : a.pause();
  };

  const onSeek = (e) => setCurrent(Number(e.target.value));
  const commitSeek = (e) => {
    const a = audioRef.current;
    if (a) a.currentTime = Number(e.target.value);
    setSeeking(false);
  };

  const pct = duration ? (current / duration) * 100 : 0;

  return (
    <div className="aip">
      <audio ref={audioRef} src={src} preload="auto" />
      <button className="aip-btn" onClick={toggle} aria-label={playing ? "Jeda" : "Putar"}>
        {playing ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
        )}
      </button>

      <div className="aip-mid">
        <input
          type="range"
          className="aip-range"
          min={0}
          max={duration || 0}
          step="0.01"
          value={current}
          onMouseDown={() => setSeeking(true)}
          onTouchStart={() => setSeeking(true)}
          onChange={onSeek}
          onMouseUp={commitSeek}
          onTouchEnd={commitSeek}
          onKeyUp={commitSeek}
          style={{ "--p": `${pct}%` }}
          aria-label="Posisi audio"
        />
        <div className="aip-time">
          <span>{fmt(current)}</span>
          <span>{fmt(duration)}</span>
        </div>
      </div>

      {onClose && (
        <button className="aip-x" onClick={onClose} aria-label="Tutup">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
      )}

      <style>{`
        .aip{display:flex;align-items:center;gap:12px;padding:10px 12px;margin:0 0 10px;
          background:linear-gradient(135deg,rgba(14,165,233,.14),rgba(15,23,42,.7));
          border:1px solid rgba(56,189,248,.28);border-radius:16px;
          backdrop-filter:blur(8px);box-shadow:0 6px 20px rgba(0,0,0,.28);
          animation:aipIn .22s ease-out}
        @keyframes aipIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
        .aip-btn{flex:none;width:38px;height:38px;border-radius:50%;border:0;cursor:pointer;
          display:grid;place-items:center;color:#04121f;
          background:linear-gradient(135deg,#38bdf8,#22d3ee);
          box-shadow:0 0 14px rgba(56,189,248,.45);transition:transform .12s}
        .aip-btn:active{transform:scale(.92)}
        .aip-mid{flex:1;min-width:0}
        .aip-range{-webkit-appearance:none;appearance:none;width:100%;height:18px;background:transparent;margin:0;cursor:pointer;touch-action:none}
        .aip-range::-webkit-slider-runnable-track{height:5px;border-radius:99px;
          background:linear-gradient(to right,#38bdf8 var(--p),rgba(148,163,184,.25) var(--p))}
        .aip-range::-moz-range-track{height:5px;border-radius:99px;background:rgba(148,163,184,.25)}
        .aip-range::-moz-range-progress{height:5px;border-radius:99px;background:#38bdf8}
        .aip-range::-webkit-slider-thumb{-webkit-appearance:none;width:15px;height:15px;border-radius:50%;
          background:#fff;margin-top:-5px;box-shadow:0 0 0 4px rgba(56,189,248,.3)}
        .aip-range::-moz-range-thumb{width:15px;height:15px;border:0;border-radius:50%;background:#fff;box-shadow:0 0 0 4px rgba(56,189,248,.3)}
        .aip-time{display:flex;justify-content:space-between;font-size:11px;color:#94a3b8;
          font-variant-numeric:tabular-nums;margin-top:1px}
        .aip-x{flex:none;width:28px;height:28px;border-radius:50%;border:0;cursor:pointer;
          display:grid;place-items:center;color:#94a3b8;background:rgba(148,163,184,.12)}
      `}</style>
    </div>
  );
}