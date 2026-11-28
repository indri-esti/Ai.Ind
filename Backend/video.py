import math
import os
import shutil
import subprocess
import tempfile
import wave
from array import array
from io import BytesIO

from dotenv import load_dotenv
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

# Pastikan Backend/.env selalu terbaca di file ini, tanpa bergantung
# pada urutan import file lain.
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

router = APIRouter(tags=["AI Video"])
MAX_IMAGE_BYTES = 8 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}

# Jalur gratis: memanggil Hugging Face Space (ZeroGPU) lewat gradio_client.
# Space bisa diganti lewat Environment Variable HF_VIDEO_SPACE bila perlu.
# Space ini punya endpoint /generate_video untuk text-to-video dan image-to-video.
DEFAULT_VIDEO_SPACE = "Upsampler/wan-2-2-5b-video"
VIDEO_API_NAME = "/generate_video"
SEGMENT_SECONDS = 3.0          # durasi tiap klip dari Space
VIDEO_STEPS = 6                # lebih banyak step = gerakan lebih halus
VIDEO_BASE_AREA = 512 * 512
VIDEO_TIMEOUT_SECONDS = 600    # timeout per klip
MIN_TOTAL_SECONDS = 3
MAX_TOTAL_SECONDS = 30
DEFAULT_TOTAL_SECONDS = 10
OUTPUT_FPS = 30

# Penambah prompt supaya gerakan mengalir, tidak kaku.
MOTION_SUFFIX = (
    ", smooth natural fluid motion, lifelike movement, soft cinematic camera, "
    "continuous motion, high quality"
)
NEGATIVE_PROMPT = (
    "static, still image, frozen, stiff, rigid, robotic, jerky, stuttering, "
    "choppy, flickering, blurry, distorted, deformed, low quality, watermark, text"
)


class VideoUnavailable(Exception):
    """Error yang pesannya aman ditampilkan langsung ke pengguna."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _target_size(image_bytes: bytes | None) -> tuple[int, int]:
    """Kembalikan (tinggi, lebar) kelipatan 32, sesuai rasio gambar bila ada."""
    default = (512, 512)
    if not image_bytes:
        return default
    try:
        from PIL import Image

        with Image.open(BytesIO(image_bytes)) as im:
            w, h = im.size
    except Exception:
        return default
    if w <= 0 or h <= 0:
        return default

    ratio = h / w
    th = round(math.sqrt(VIDEO_BASE_AREA * ratio))
    tw = round(math.sqrt(VIDEO_BASE_AREA / ratio))
    th = min(1024, max(256, (th // 32) * 32))
    tw = min(1024, max(256, (tw // 32) * 32))
    return th, tw


def _image_suffix(image_bytes: bytes) -> str:
    if image_bytes.startswith(b"\x89PNG"):
        return ".png"
    if image_bytes[:4] == b"RIFF" and image_bytes[8:12] == b"WEBP":
        return ".webp"
    return ".jpg"


def _ffmpeg_path() -> str:
    path = shutil.which("ffmpeg")
    if path:
        return path
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception as exc:
        raise RuntimeError(
            "ffmpeg belum terpasang di server. Pasang ffmpeg atau tambahkan "
            "imageio-ffmpeg ke requirements.txt lalu deploy ulang."
        ) from exc


def _run_ffmpeg(args: list[str], timeout: int = 600) -> None:
    proc = subprocess.run(
        [_ffmpeg_path(), "-y", "-loglevel", "error", *args],
        capture_output=True,
        timeout=timeout,
    )
    if proc.returncode != 0:
        raise RuntimeError(
            "ffmpeg gagal: " + proc.stderr.decode("utf-8", "ignore")[-300:]
        )


def _last_frame(video_path: str, out_path: str) -> bool:
    """Ambil frame terakhir sebuah video untuk jadi gambar awal klip berikutnya."""
    try:
        _run_ffmpeg(
            ["-sseof", "-0.15", "-i", video_path, "-frames:v", "1", "-q:v", "2", out_path],
            timeout=120,
        )
        return os.path.isfile(out_path) and os.path.getsize(out_path) > 0
    except Exception:
        return False


def _make_ambient_audio(path: str, seconds: float, rate: int = 22050) -> None:
    """Buat musik ambient lembut (pad akor) sebagai file WAV, tanpa library tambahan."""
    # Progresi Am - F - C - G, tiap akor 4 detik.
    chords = [
        (220.00, 261.63, 329.63),
        (174.61, 220.00, 261.63),
        (261.63, 329.63, 392.00),
        (196.00, 246.94, 293.66),
    ]
    chord_len = 4.0
    total = int(seconds * rate)
    fade = int(1.5 * rate)
    samples = array("h")
    two_pi = 2 * math.pi
    for i in range(total):
        t = i / rate
        freqs = chords[int(t // chord_len) % len(chords)]
        pos = (t % chord_len) / chord_len
        # Envelope halus per akor agar perpindahan tidak "klik".
        env = math.sin(math.pi * pos) ** 0.5
        vib = 1 + 0.004 * math.sin(two_pi * 0.25 * t)
        v = 0.0
        for f in freqs:
            v += math.sin(two_pi * f * vib * t) + 0.3 * math.sin(two_pi * f * 2 * t)
        v *= env * 0.07
        if i < fade:
            v *= i / fade
        elif i > total - fade:
            v *= max(0.0, (total - i) / fade)
        samples.append(int(max(-1.0, min(1.0, v)) * 32767))

    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(rate)
        wf.writeframes(samples.tobytes())


def _combine_segments(segments: list[str], workdir: str) -> bytes:
    """Gabung klip, haluskan gerakan ke 30 fps, dan tambahkan audio."""
    list_path = os.path.join(workdir, "list.txt")
    with open(list_path, "w", encoding="utf-8") as f:
        for seg in segments:
            f.write("file '" + seg.replace("'", "'\\''") + "'\n")

    # Hitung durasi video sebenarnya lewat hasil gabungan sementara.
    joined = os.path.join(workdir, "joined.mp4")
    _run_ffmpeg(
        ["-f", "concat", "-safe", "0", "-i", list_path,
         "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", joined]
    )

    probe = subprocess.run(
        [_ffmpeg_path(), "-i", joined], capture_output=True, timeout=60
    )
    duration = len(segments) * SEGMENT_SECONDS
    text = probe.stderr.decode("utf-8", "ignore")
    marker = "Duration: "
    if marker in text:
        try:
            hh, mm, ss = text.split(marker, 1)[1].split(",", 1)[0].strip().split(":")
            duration = int(hh) * 3600 + int(mm) * 60 + float(ss)
        except Exception:
            pass
    duration = min(float(MAX_TOTAL_SECONDS), max(1.0, duration))

    audio_path = os.path.join(workdir, "audio.wav")
    _make_ambient_audio(audio_path, duration)

    final_path = os.path.join(workdir, "final.mp4")
    common_out = [
        "-map", "0:v", "-map", "1:a",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast",
        "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart",
        final_path,
    ]

    smooth = os.getenv("VIDEO_INTERPOLATE", "1").strip() != "0"
    done = False
    if smooth:
        try:
            _run_ffmpeg(
                ["-i", joined, "-i", audio_path,
                 "-vf", f"minterpolate=fps={OUTPUT_FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1",
                 *common_out],
                timeout=900,
            )
            done = True
        except Exception:
            done = False
    if not done:
        _run_ffmpeg(["-i", joined, "-i", audio_path, *common_out], timeout=600)

    with open(final_path, "rb") as f:
        return f.read()


def _classify_error(exc: Exception) -> Exception:
    text = str(exc)
    low = text.lower()
    if "quota" in low or "zerogpu" in low or "exceeded" in low:
        return VideoUnavailable(
            429,
            "Kuota GPU gratis hari ini habis. Coba lagi besok (reset tiap 24 jam).",
        )
    if (
        "could not get" in low
        or "runtime" in low
        or "sleeping" in low
        or "paused" in low
        or "not found" in low
        or "connection" in low
    ):
        return VideoUnavailable(
            503,
            "Space pembuat video sedang mati atau tidak ditemukan. "
            "Ganti Space lewat HF_VIDEO_SPACE di Environment Variable hosting.",
        )
    return exc


def _generate_video(
    mode: str,
    prompt: str,
    image_bytes: bytes | None = None,
    total_seconds: int = DEFAULT_TOTAL_SECONDS,
) -> bytes:
    token = os.getenv("HF_TOKEN", "").strip()
    if not token:
        raise RuntimeError(
            "Backend belum dikonfigurasi. Tambahkan HF_TOKEN sebagai Environment Variable di hosting backend."
        )

    try:
        from gradio_client import Client, handle_file
    except ImportError as exc:
        raise RuntimeError(
            "Library gradio_client belum terpasang. Tambahkan gradio_client ke requirements.txt lalu deploy ulang."
        ) from exc

    total_seconds = max(MIN_TOTAL_SECONDS, min(MAX_TOTAL_SECONDS, int(total_seconds)))
    n_segments = max(1, math.ceil(total_seconds / SEGMENT_SECONDS))

    space = os.getenv("HF_VIDEO_SPACE", DEFAULT_VIDEO_SPACE).strip() or DEFAULT_VIDEO_SPACE
    height, width = _target_size(image_bytes if mode == "image" else None)
    full_prompt = prompt.rstrip(" .,") + MOTION_SUFFIX

    with tempfile.TemporaryDirectory() as workdir:
        first_image_path = None
        if mode == "image" and image_bytes:
            first_image_path = os.path.join(workdir, "start" + _image_suffix(image_bytes))
            with open(first_image_path, "wb") as f:
                f.write(image_bytes)

        try:
            try:
                client = Client(space, token=token)
            except TypeError:
                # gradio_client versi lama memakai nama parameter hf_token.
                client = Client(space, hf_token=token)
        except Exception as exc:
            err = _classify_error(exc)
            raise err from exc

        segments: list[str] = []
        current_image = first_image_path

        for idx in range(n_segments):
            try:
                job = client.submit(
                    input_image=handle_file(current_image) if current_image else None,
                    prompt=full_prompt,
                    height=height,
                    width=width,
                    negative_prompt=NEGATIVE_PROMPT,
                    duration_seconds=SEGMENT_SECONDS,
                    guidance_scale=0.0,
                    steps=VIDEO_STEPS,
                    seed=42,
                    randomize_seed=True,
                    api_name=VIDEO_API_NAME,
                )
                result = job.result(timeout=VIDEO_TIMEOUT_SECONDS)

                video = result[0] if isinstance(result, (list, tuple)) and result else result
                if isinstance(video, dict):
                    video = video.get("video") or video.get("path")
                if not isinstance(video, str) or not os.path.isfile(video):
                    raise RuntimeError("Layanan AI tidak mengembalikan file video.")

                seg_path = os.path.join(workdir, f"seg_{idx:02d}.mp4")
                shutil.copyfile(video, seg_path)
                try:
                    os.remove(video)
                except OSError:
                    pass
                segments.append(seg_path)

                # Frame terakhir jadi gambar awal klip berikutnya agar mengalir.
                if idx < n_segments - 1:
                    frame_path = os.path.join(workdir, f"frame_{idx:02d}.png")
                    if _last_frame(seg_path, frame_path):
                        current_image = frame_path
                    else:
                        break
            except Exception as exc:
                err = _classify_error(exc)
                # Kalau sudah ada klip yang jadi, pakai itu daripada gagal total.
                if segments:
                    break
                if err is exc:
                    raise
                raise err from exc

        if not segments:
            raise RuntimeError("Layanan AI tidak mengembalikan file video.")

        data = _combine_segments(segments, workdir)

    if not data:
        raise RuntimeError("Layanan AI tidak mengembalikan file video.")
    return data


@router.post("/video/generate")
async def generate_video(
    mode: str = Form(...),
    prompt: str = Form(...),
    duration: int = Form(default=DEFAULT_TOTAL_SECONDS),
    image: UploadFile | None = File(default=None),
):
    mode = (mode or "").strip().lower()
    prompt = (prompt or "").strip()

    if mode not in {"text", "image"}:
        raise HTTPException(status_code=400, detail="Mode video tidak valid.")
    if not prompt:
        raise HTTPException(status_code=400, detail="Deskripsi video wajib diisi.")
    if len(prompt) > 1200:
        raise HTTPException(status_code=400, detail="Deskripsi maksimal 1.200 karakter.")
    duration = max(MIN_TOTAL_SECONDS, min(MAX_TOTAL_SECONDS, duration))

    image_bytes = None
    if mode == "image":
        if image is None:
            raise HTTPException(status_code=400, detail="Gambar awal wajib diunggah.")
        if image.content_type not in ALLOWED_IMAGE_TYPES:
            raise HTTPException(status_code=415, detail="Format gambar harus JPG, PNG, atau WebP.")
        image_bytes = await image.read(MAX_IMAGE_BYTES + 1)
        if len(image_bytes) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="Ukuran gambar maksimal 8 MB.")

    try:
        video_bytes = await run_in_threadpool(
            _generate_video, mode, prompt, image_bytes, duration
        )
    except VideoUnavailable as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    except Exception as exc:
        # Hindari mengirim detail konfigurasi internal atau token ke pengguna.
        message = str(exc)
        if "not configured" in message.lower() or "HF_TOKEN" in message:
            raise HTTPException(status_code=503, detail=message) from exc
        if "library gradio_client" in message.lower() or "ffmpeg belum" in message.lower():
            raise HTTPException(status_code=503, detail=message) from exc
        raise HTTPException(
            status_code=502,
            detail=(
                "Layanan pembuat video sedang tidak tersedia. "
                "Coba lagi nanti. Detail: " + message[:350]
            ),
        ) from exc

    return StreamingResponse(
        BytesIO(video_bytes),
        media_type="video/mp4",
        headers={"Content-Disposition": 'attachment; filename="aiind-video.mp4"'},
    )