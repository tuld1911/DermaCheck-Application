"""Tài khoản đơn giản + lịch sử phân tích theo người dùng (SQLite, chỉ thư viện chuẩn).

- Mật khẩu: PBKDF2-HMAC-SHA256 (200 000 vòng) + salt ngẫu nhiên; không lưu mật khẩu gốc.
- Phiên đăng nhập: token ngẫu nhiên 256-bit gửi cho app; DB chỉ lưu SHA-256 của token. Hết hạn sau 30 ngày.
- Lịch sử: mỗi lần /api/predict có token hợp lệ → lưu nguyên kết quả (gồm ảnh đã cắt + Grad-CAM dạng JPEG base64).

Nguyên mẫu nghiên cứu: chạy trong mạng nội bộ qua HTTP → mật khẩu đi dạng rõ trên mạng. Triển khai thật cần HTTPS.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import threading
import time
from pathlib import Path

PBKDF2_ROUNDS = 200_000
SESSION_DAYS = 30
MAX_HISTORY = 200  # mỗi người dùng; bản ghi cũ nhất bị xoá khi vượt
USERNAME_RE = re.compile(r"^[a-z0-9._]{3,32}$")
MIN_PASSWORD = 6

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  pw_salt BLOB NOT NULL,
  pw_hash BLOB NOT NULL,
  created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS analyses (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at REAL NOT NULL,
  result_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS analyses_user_time ON analyses(user_id, created_at DESC);
"""


class AuthError(Exception):
    """Lỗi có thông báo hiển thị được cho người dùng (kèm mã HTTP)."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def _hash_password(password: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ROUNDS)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def _summary(result: dict) -> dict:
    """Phần nhỏ của kết quả cho danh sách lịch sử (không kèm ảnh Grad-CAM)."""
    risk = result.get("risk") or {}
    return {
        "label": result["prediction"]["label"],
        "display": result["prediction"]["display"],
        "confidence": result["prediction"]["confidence"],
        "risk_level": risk.get("level"),
        "malignant_probability": risk.get("malignant_probability"),
        "uncertain": bool(result.get("uncertain")),
        "thumbnail": (result.get("images") or {}).get("input"),
    }


class AccountStore:
    def __init__(self, db_path: Path):
        db_path.parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(db_path, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        self._db.execute("PRAGMA foreign_keys = ON")
        self._db.executescript(SCHEMA)
        self._migrate()
        self._lock = threading.Lock()  # FastAPI chạy endpoint đồng bộ trên nhiều thread

    def _migrate(self) -> None:
        """Số trang cố định cho mỗi lần kiểm tra (như trang sổ): xoá một mục không làm đổi số các mục khác.
        users.pages_used = bộ đếm đã cấp; analyses.page = số trang của mục. DB cũ được đánh số theo thời gian."""
        ucols = {r[1] for r in self._db.execute("PRAGMA table_info(users)")}
        acols = {r[1] for r in self._db.execute("PRAGMA table_info(analyses)")}
        if "page" not in acols:
            self._db.execute("ALTER TABLE analyses ADD COLUMN page INTEGER")
            self._db.execute(
                "UPDATE analyses SET page = (SELECT n FROM (SELECT id, ROW_NUMBER() OVER "
                "(PARTITION BY user_id ORDER BY created_at) AS n FROM analyses) t WHERE t.id = analyses.id)")
        if "pages_used" not in ucols:
            self._db.execute("ALTER TABLE users ADD COLUMN pages_used INTEGER NOT NULL DEFAULT 0")
            self._db.execute(
                "UPDATE users SET pages_used = (SELECT COALESCE(MAX(page), 0) FROM analyses WHERE user_id = users.id)")
        self._db.commit()

    # ------------------------------------------------------------------ tài khoản
    @staticmethod
    def _public(row: sqlite3.Row) -> dict:
        return {"username": row["username"], "display_name": row["display_name"], "created_at": row["created_at"]}

    def register(self, username: str, password: str, display_name: str | None) -> tuple[str, dict]:
        username = username.strip().lower()
        if not USERNAME_RE.match(username):
            raise AuthError(422, "Tên đăng nhập gồm 3–32 ký tự: chữ thường không dấu, số, dấu chấm hoặc gạch dưới.")
        if len(password) < MIN_PASSWORD:
            raise AuthError(422, f"Mật khẩu cần ít nhất {MIN_PASSWORD} ký tự.")
        name = (display_name or "").strip()[:60] or username
        salt = secrets.token_bytes(16)
        with self._lock:
            try:
                cur = self._db.execute(
                    "INSERT INTO users (username, display_name, pw_salt, pw_hash, created_at) VALUES (?, ?, ?, ?, ?)",
                    (username, name, salt, _hash_password(password, salt), time.time()))
                self._db.commit()
            except sqlite3.IntegrityError:
                raise AuthError(409, "Tên đăng nhập này đã có người dùng. Hãy chọn tên khác.") from None
            user_id = cur.lastrowid
        return self._new_session(user_id), self._user(user_id)

    def login(self, username: str, password: str) -> tuple[str, dict]:
        with self._lock:
            row = self._db.execute("SELECT * FROM users WHERE username = ?", (username.strip().lower(),)).fetchone()
        # cùng một thông báo cho sai tên và sai mật khẩu → không lộ tên đăng nhập nào tồn tại
        if row is None or not hmac.compare_digest(_hash_password(password, row["pw_salt"]), row["pw_hash"]):
            raise AuthError(401, "Sai tên đăng nhập hoặc mật khẩu.")
        return self._new_session(row["id"]), self._public(row)

    def _user(self, user_id: int) -> dict:
        with self._lock:
            row = self._db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return self._public(row)

    def _new_session(self, user_id: int) -> str:
        token = secrets.token_urlsafe(32)
        with self._lock:
            now = time.time()
            self._db.execute("DELETE FROM sessions WHERE expires_at < ?", (now,))
            self._db.execute("INSERT INTO sessions VALUES (?, ?, ?)",
                             (_token_hash(token), user_id, now + SESSION_DAYS * 86400))
            self._db.commit()
        return token

    def user_for_token(self, token: str) -> tuple[int, dict] | None:
        with self._lock:
            row = self._db.execute(
                "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
                (_token_hash(token), time.time())).fetchone()
        return (row["id"], self._public(row)) if row else None

    def logout(self, token: str) -> None:
        with self._lock:
            self._db.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))
            self._db.commit()

    # ------------------------------------------------------------------ lịch sử
    def add_analysis(self, user_id: int, result: dict) -> dict:
        item_id = secrets.token_hex(8)
        created = time.time()
        with self._lock:
            self._db.execute("UPDATE users SET pages_used = pages_used + 1 WHERE id = ?", (user_id,))
            page = self._db.execute("SELECT pages_used FROM users WHERE id = ?", (user_id,)).fetchone()[0]
            self._db.execute("INSERT INTO analyses (id, user_id, created_at, result_json, page) VALUES (?, ?, ?, ?, ?)",
                             (item_id, user_id, created, json.dumps(result, ensure_ascii=False), page))
            self._db.execute(
                "DELETE FROM analyses WHERE user_id = ? AND id NOT IN "
                "(SELECT id FROM analyses WHERE user_id = ? ORDER BY created_at DESC LIMIT ?)",
                (user_id, user_id, MAX_HISTORY))
            self._db.commit()
        return {"id": item_id, "created_at": created, "page": page}

    def list_analyses(self, user_id: int) -> list[dict]:
        with self._lock:
            rows = self._db.execute(
                "SELECT id, created_at, page, result_json FROM analyses WHERE user_id = ? ORDER BY created_at DESC",
                (user_id,)).fetchall()
        return [{"id": r["id"], "created_at": r["created_at"], "page": r["page"], **_summary(json.loads(r["result_json"]))} for r in rows]

    def get_analysis(self, user_id: int, item_id: str) -> dict | None:
        with self._lock:
            r = self._db.execute("SELECT id, created_at, page, result_json FROM analyses WHERE user_id = ? AND id = ?",
                                 (user_id, item_id)).fetchone()
        return {"id": r["id"], "created_at": r["created_at"], "page": r["page"], "result": json.loads(r["result_json"])} if r else None

    def delete_analysis(self, user_id: int, item_id: str) -> bool:
        with self._lock:
            cur = self._db.execute("DELETE FROM analyses WHERE user_id = ? AND id = ?", (user_id, item_id))
            self._db.commit()
        return cur.rowcount > 0

    def clear_analyses(self, user_id: int) -> int:
        with self._lock:
            cur = self._db.execute("DELETE FROM analyses WHERE user_id = ?", (user_id,))
            self._db.commit()
        return cur.rowcount
