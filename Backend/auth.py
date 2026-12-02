import os
import random
import secrets
import smtplib
import ssl
from datetime import datetime, timedelta
from email.mime.text import MIMEText

import requests
from flask import Blueprint, request, jsonify
from werkzeug.security import generate_password_hash, check_password_hash

from database import get_connection

auth = Blueprint("auth", __name__)


# ==================================================
# KONFIGURASI EMAIL (untuk fitur lupa password)
# Isi EMAIL_ADDRESS & EMAIL_APP_PASSWORD di Environment
# Variables hosting atau file .env. EMAIL_APP_PASSWORD
# BUKAN password Gmail biasa, tapi App Password 16 digit
# (perlu aktifkan 2-Step Verification dulu di akun Gmail,
# lalu buat App Password di myaccount.google.com/apppasswords).
# ==================================================

EMAIL_ADDRESS = os.getenv("EMAIL_ADDRESS", "")
EMAIL_APP_PASSWORD = os.getenv("EMAIL_APP_PASSWORD", "")

KODE_RESET_MENIT_BERLAKU = 10

# Client ID Google (nilainya sama dengan VITE_GOOGLE_CLIENT_ID di frontend)
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")


# ==================================================
# REGISTER
# ==================================================

@auth.route("/register", methods=["POST"])
def register():

    data = request.get_json() or {}

    nama = data.get("nama", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not nama or not email or not password:
        return jsonify({
            "success": False,
            "message": "Semua field wajib diisi."
        }), 400

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        "SELECT id FROM users WHERE email=?",
        (email,)
    )

    if cursor.fetchone():
        conn.close()

        return jsonify({
            "success": False,
            "message": "Email sudah digunakan."
        }), 400

    password_hash = generate_password_hash(password)

    cursor.execute(
        """
        INSERT INTO users(nama, email, password, foto)
        VALUES(?,?,?,?)
        """,
        (nama, email, password_hash, "")
    )

    conn.commit()

    user_id = cursor.lastrowid

    conn.close()

    return jsonify({
        "success": True,
        "message": "Register berhasil.",
        "user": {
            "id": user_id,
            "nama": nama,
            "email": email,
            "foto": ""
        }
    }), 201


# ==================================================
# LOGIN
# ==================================================

@auth.route("/login", methods=["POST"])
def login():

    data = request.get_json() or {}

    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not email or not password:
        return jsonify({
            "success": False,
            "message": "Email dan password wajib diisi."
        }), 400

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        "SELECT * FROM users WHERE email=?",
        (email,)
    )

    user = cursor.fetchone()

    conn.close()

    if not user:
        return jsonify({
            "success": False,
            "message": "Email tidak ditemukan."
        }), 404

    if not check_password_hash(user["password"], password):
        return jsonify({
            "success": False,
            "message": "Password salah."
        }), 401

    return jsonify({
        "success": True,
        "message": "Login berhasil.",
        "user": {
            "id": user["id"],
            "nama": user["nama"],
            "email": user["email"],
            "foto": user["foto"] or ""
        }
    })


# ==================================================
# GOOGLE LOGIN
# Menerima access_token dari frontend, lalu diverifikasi
# langsung ke Google supaya email dijamin asli.
# ==================================================

@auth.route("/google-login", methods=["POST"])
def google_login():

    data = request.get_json() or {}
    token = data.get("access_token", "")

    if not token:
        return jsonify({
            "success": False,
            "message": "Token Google tidak ditemukan."
        }), 400

    if not GOOGLE_CLIENT_ID:
        return jsonify({
            "success": False,
            "message": "GOOGLE_CLIENT_ID belum diatur di server."
        }), 500

    # Pastikan token memang dibuat untuk app ini
    try:
        cek = requests.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"access_token": token},
            timeout=10
        )

        if cek.status_code != 200:
            raise ValueError("token ditolak")

        info = cek.json()

        if GOOGLE_CLIENT_ID not in (
            info.get("aud"), info.get("azp")
        ):
            raise ValueError("client id tidak cocok")

        # Ambil data profil langsung dari Google
        prof = requests.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {token}"},
            timeout=10
        )

        if prof.status_code != 200:
            raise ValueError("gagal ambil profil")

        g = prof.json()

    except Exception as e:
        print("[AI.Ind] Verifikasi Google gagal:", repr(e))

        return jsonify({
            "success": False,
            "message": "Token Google tidak valid."
        }), 401

    email = (g.get("email") or "").strip().lower()

    if not email or not g.get("email_verified"):
        return jsonify({
            "success": False,
            "message": "Email Google tidak terverifikasi."
        }), 401

    nama = (g.get("name") or email.split("@")[0]).strip()
    foto = g.get("picture", "")

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        "SELECT * FROM users WHERE email=?",
        (email,)
    )

    user = cursor.fetchone()

    if not user:

        # Password acak, tidak bisa dipakai login biasa
        password_hash = generate_password_hash(
            secrets.token_urlsafe(32)
        )

        cursor.execute(
            """
            INSERT INTO users
            (nama,email,password,foto)
            VALUES(?,?,?,?)
            """,
            (
                nama,
                email,
                password_hash,
                foto
            )
        )

        conn.commit()

    else:
        # Akun Google lama yang masih memakai password
        # "google_login" diganti dengan password acak
        if check_password_hash(user["password"], "google_login"):
            cursor.execute(
                "UPDATE users SET password=? WHERE id=?",
                (
                    generate_password_hash(
                        secrets.token_urlsafe(32)
                    ),
                    user["id"]
                )
            )

        # Update nama/foto jika berubah di Google
        cursor.execute(
            """
            UPDATE users
            SET nama=?, foto=?
            WHERE id=?
            """,
            (
                nama,
                foto,
                user["id"]
            )
        )

        conn.commit()

    cursor.execute(
        "SELECT * FROM users WHERE email=?",
        (email,)
    )

    user = cursor.fetchone()

    conn.close()

    return jsonify({
        "success": True,
        "message": "Google login berhasil.",
        "user": {
            "id": user["id"],
            "nama": user["nama"],
            "email": user["email"],
            "foto": user["foto"] or ""
        }
    })


# ==================================================
# LOGOUT
# ==================================================

@auth.route("/logout", methods=["POST"])
def logout():

    return jsonify({
        "success": True,
        "message": "Logout berhasil."
    })


# ==================================================
# UBAH PASSWORD
# ==================================================

@auth.route("/change-password", methods=["POST"])
def change_password():

    data = request.get_json() or {}

    user_id = data.get("user_id")
    old_password = data.get("old_password", "")
    new_password = data.get("new_password", "")

    if not user_id or not old_password or not new_password:
        return jsonify({
            "success": False,
            "message": "Semua field wajib diisi."
        }), 400

    if len(new_password) < 6:
        return jsonify({
            "success": False,
            "message": "Password baru minimal 6 karakter."
        }), 400

    if old_password == new_password:
        return jsonify({
            "success": False,
            "message": "Password baru harus berbeda dari password lama."
        }), 400

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        "SELECT id, password FROM users WHERE id=?",
        (user_id,)
    )

    user = cursor.fetchone()

    if not user:
        conn.close()

        return jsonify({
            "success": False,
            "message": "Akun tidak ditemukan."
        }), 404

    # Password lama wajib benar, supaya tidak ada orang lain
    # yang bisa mengganti password hanya dengan menebak user_id.
    if not check_password_hash(user["password"], old_password):
        conn.close()

        return jsonify({
            "success": False,
            "message": "Password lama salah."
        }), 401

    cursor.execute(
        "UPDATE users SET password=? WHERE id=?",
        (
            generate_password_hash(new_password),
            user_id
        )
    )

    conn.commit()

    conn.close()

    return jsonify({
        "success": True,
        "message": "Password berhasil diubah."
    })


# ==================================================
# LUPA PASSWORD (reset tanpa perlu password lama)
# ==================================================

def _siapkan_tabel_reset(cursor):
    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS reset_codes (
            email TEXT PRIMARY KEY,
            code TEXT NOT NULL,
            expires_at TEXT NOT NULL
        )
        """
    )


def _kirim_kode_email(email, kode):
    """Return True kalau terkirim, False kalau gagal (lihat log server)."""

    if not EMAIL_ADDRESS or not EMAIL_APP_PASSWORD:
        print(
            "[AI.Ind] EMAIL_ADDRESS/EMAIL_APP_PASSWORD belum diisi "
            "di Environment Variables."
        )
        return False

    pesan = MIMEText(
        f"Kode reset password AI.Ind kamu: {kode}\n\n"
        f"Kode ini berlaku {KODE_RESET_MENIT_BERLAKU} menit. "
        "Jangan bagikan kode ini ke siapa pun.\n\n"
        "Kalau kamu tidak merasa meminta reset password, abaikan email ini."
    )

    pesan["Subject"] = "Kode Reset Password - AI.Ind"
    pesan["From"] = EMAIL_ADDRESS
    pesan["To"] = email

    try:
        konteks = ssl.create_default_context()

        with smtplib.SMTP_SSL(
            "smtp.gmail.com", 465, context=konteks
        ) as server:
            server.login(EMAIL_ADDRESS, EMAIL_APP_PASSWORD)
            server.sendmail(EMAIL_ADDRESS, email, pesan.as_string())

        return True

    except Exception as e:
        print("[AI.Ind] Gagal kirim email reset:", repr(e))
        return False


@auth.route("/forgot-password", methods=["POST"])
def forgot_password():

    data = request.get_json() or {}
    email = data.get("email", "").strip().lower()

    if not email:
        return jsonify({
            "success": False,
            "message": "Email wajib diisi."
        }), 400

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        "SELECT id FROM users WHERE email=?",
        (email,)
    )

    user = cursor.fetchone()

    # Pesan dibuat sama baik email terdaftar atau tidak, supaya orang
    # lain tidak bisa memakai form ini untuk menebak-nebak email mana
    # yang punya akun di sistem ini.
    pesan_umum = (
        "Kalau email ini terdaftar, kode reset sudah dikirim. "
        "Cek inbox atau folder spam."
    )

    if not user:
        conn.close()
        return jsonify({"success": True, "message": pesan_umum})

    kode = str(random.randint(0, 999999)).zfill(6)
    kedaluwarsa = (
        datetime.now() + timedelta(minutes=KODE_RESET_MENIT_BERLAKU)
    ).isoformat()

    _siapkan_tabel_reset(cursor)

    cursor.execute(
        """
        INSERT INTO reset_codes(email, code, expires_at)
        VALUES(?,?,?)
        ON CONFLICT(email) DO UPDATE SET
            code=excluded.code,
            expires_at=excluded.expires_at
        """,
        (email, kode, kedaluwarsa)
    )

    conn.commit()
    conn.close()

    terkirim = _kirim_kode_email(email, kode)

    if not terkirim:
        return jsonify({
            "success": False,
            "message": (
                "Gagal mengirim email kode. Coba lagi beberapa saat lagi."
            )
        }), 500

    return jsonify({"success": True, "message": pesan_umum})


@auth.route("/reset-password", methods=["POST"])
def reset_password():

    data = request.get_json() or {}

    email = data.get("email", "").strip().lower()
    code = str(data.get("code", "")).strip()
    new_password = data.get("new_password", "")

    if not email or not code or not new_password:
        return jsonify({
            "success": False,
            "message": "Semua field wajib diisi."
        }), 400

    if len(new_password) < 6:
        return jsonify({
            "success": False,
            "message": "Password baru minimal 6 karakter."
        }), 400

    conn = get_connection()
    cursor = conn.cursor()

    _siapkan_tabel_reset(cursor)

    cursor.execute(
        "SELECT code, expires_at FROM reset_codes WHERE email=?",
        (email,)
    )

    simpanan = cursor.fetchone()

    if not simpanan:
        conn.close()
        return jsonify({
            "success": False,
            "message": "Kode tidak ditemukan. Minta kode baru."
        }), 400

    kedaluwarsa = datetime.fromisoformat(simpanan["expires_at"])

    if datetime.now() > kedaluwarsa:
        cursor.execute(
            "DELETE FROM reset_codes WHERE email=?", (email,)
        )
        conn.commit()
        conn.close()

        return jsonify({
            "success": False,
            "message": "Kode sudah kedaluwarsa. Minta kode baru."
        }), 400

    if simpanan["code"] != code:
        conn.close()
        return jsonify({
            "success": False,
            "message": "Kode salah."
        }), 400

    cursor.execute(
        "UPDATE users SET password=? WHERE email=?",
        (generate_password_hash(new_password), email)
    )

    cursor.execute(
        "DELETE FROM reset_codes WHERE email=?", (email,)
    )

    conn.commit()
    conn.close()

    return jsonify({
        "success": True,
        "message": "Password berhasil direset. Silakan login dengan password baru."
    })


# ==================================================
# GET SEMUA CHAT USER
# ==================================================

@auth.route("/chats", methods=["GET"])
def get_chats():

    user_id = request.args.get("user_id")

    if not user_id:
        return jsonify({
            "success": False,
            "message": "user_id diperlukan."
        }), 400

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        """
        SELECT id, title, created_at
        FROM chats
        WHERE user_id=?
        ORDER BY id DESC
        """,
        (user_id,)
    )

    chats = cursor.fetchall()

    result = []

    for chat in chats:

        cursor.execute(
            """
            SELECT id, role, content, created_at
            FROM messages
            WHERE chat_id=?
            ORDER BY id ASC
            """,
            (chat["id"],)
        )

        messages = cursor.fetchall()

        result.append({
            "id": chat["id"],
            "title": chat["title"],
            "created_at": chat["created_at"],
            "messages": [
                {
                    "id": msg["id"],
                    "role": msg["role"],
                    "content": msg["content"]
                }
                for msg in messages
            ]
        })

    conn.close()

    return jsonify({
        "success": True,
        "chats": result
    })


# ==================================================
# BUAT CHAT BARU
# ==================================================

@auth.route("/chats", methods=["POST"])
def create_chat():

    data = request.get_json() or {}

    user_id = data.get("user_id")
    title = data.get("title", "Percakapan Baru").strip()

    if not user_id:
        return jsonify({
            "success": False,
            "message": "user_id diperlukan."
        }), 400

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        """
        INSERT INTO chats(user_id, title)
        VALUES(?,?)
        """,
        (
            user_id,
            title or "Percakapan Baru"
        )
    )

    conn.commit()

    chat_id = cursor.lastrowid

    conn.close()

    return jsonify({
        "success": True,
        "chat": {
            "id": chat_id,
            "title": title or "Percakapan Baru",
            "messages": []
        }
    }), 201


# ==================================================
# TAMBAH MESSAGE
# ==================================================

@auth.route("/chats/<int:chat_id>/messages", methods=["POST"])
def add_chat_message(chat_id):

    data = request.get_json() or {}

    user_id = data.get("user_id")
    role = data.get("role")
    content = data.get("content", "").strip()

    if not user_id or role not in ["user", "assistant"] or not content:
        return jsonify({
            "success": False,
            "message": "Data message tidak lengkap."
        }), 400

    conn = get_connection()
    cursor = conn.cursor()

    # Pastikan chat memang milik user
    cursor.execute(
        """
        SELECT id
        FROM chats
        WHERE id=? AND user_id=?
        """,
        (
            chat_id,
            user_id
        )
    )

    chat = cursor.fetchone()

    if not chat:
        conn.close()

        return jsonify({
            "success": False,
            "message": "Chat tidak ditemukan."
        }), 404

    cursor.execute(
        """
        INSERT INTO messages(chat_id, role, content)
        VALUES(?,?,?)
        """,
        (
            chat_id,
            role,
            content
        )
    )

    conn.commit()

    message_id = cursor.lastrowid

    conn.close()

    return jsonify({
        "success": True,
        "message": {
            "id": message_id,
            "role": role,
            "content": content
        }
    })


# ==================================================
# HAPUS CHAT
# ==================================================

@auth.route("/chats/<int:chat_id>", methods=["DELETE"])
def delete_chat(chat_id):

    user_id = request.args.get("user_id")

    if not user_id:
        return jsonify({
            "success": False,
            "message": "user_id diperlukan."
        }), 400

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        """
        DELETE FROM chats
        WHERE id=? AND user_id=?
        """,
        (
            chat_id,
            user_id
        )
    )

    conn.commit()

    deleted = cursor.rowcount

    conn.close()

    if deleted == 0:
        return jsonify({
            "success": False,
            "message": "Chat tidak ditemukan."
        }), 404

    return jsonify({
        "success": True,
        "message": "Chat berhasil dihapus."
    })
