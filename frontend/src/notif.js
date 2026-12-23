import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { App } from "@capacitor/app";

let aktif = true;

const gaya = {
  channelId: "aiind",
  smallIcon: "ic_stat_aiind",
  iconColor: "#6366F1", // ganti sesuai warna utama AI.Ind
};

const bersihkan = (teks) =>
  teks
    .replace(/```[\s\S]*?```/g, " [kode] ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_#`>~|]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();

export async function initNotif() {
  if (!Capacitor.isNativePlatform()) return;

  App.addListener("appStateChange", ({ isActive }) => {
    aktif = isActive;
  });

  const izin = await LocalNotifications.requestPermissions();
  if (izin.display !== "granted") return;

  await LocalNotifications.createChannel({
    id: "aiind",
    name: "AI.Ind",
    importance: 4,
  });

  await LocalNotifications.schedule({
    notifications: [
      {
        ...gaya,
        id: 1,
        title: "Selamat pagi",
        body: "Mau mulai dari mana hari ini?",
        schedule: { on: { hour: 7, minute: 0 }, allowWhileIdle: true },
      },
    ],
  });
}

export async function notifBalasan(teks) {
  if (!Capacitor.isNativePlatform() || aktif) return;

  const isi = bersihkan(teks);

  await LocalNotifications.schedule({
    notifications: [
      {
        ...gaya,
        id: 2,
        title: "Balasan sudah siap",
        body: isi.slice(0, 100),
        largeBody: isi.slice(0, 300),
      },
    ],
  });
}