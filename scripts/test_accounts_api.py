"""Kiểm thử end-to-end API tài khoản + lịch sử theo người dùng của DermaCheck.

Mỗi lần chạy tạo 2 người dùng ngẫu nhiên (không cần mật khẩu cố định), kiểm tra:
đăng ký / đăng nhập / sai mật khẩu / trùng tên, predict có token → lưu lịch sử, predict không token → không lưu,
người dùng B không đọc/xoá được lịch sử của A, xoá một mục, xoá hết, đăng xuất làm token hết hiệu lực.

    python scripts/test_accounts_api.py --base http://localhost:8000 --image path/to/lesion.jpg
"""
from __future__ import annotations

import argparse
import json
import secrets
import sys
import urllib.error
import urllib.request
from pathlib import Path


def call(base: str, method: str, path: str, token: str | None = None, body: dict | None = None,
         file: Path | None = None) -> tuple[int, object]:
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    elif file is not None:
        boundary = secrets.token_hex(12)
        data = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{file.name}\"\r\n"
                f"Content-Type: image/jpeg\r\n\r\n").encode() + file.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
        headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
    req = urllib.request.Request(base + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        return e.code, (json.loads(raw) if raw else None)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:8000")
    ap.add_argument("--image", type=Path, required=True)
    a = ap.parse_args()
    fails = 0

    def check(name: str, ok: bool, extra: object = "") -> None:
        nonlocal fails
        fails += not ok
        print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f"  → {extra}" if not ok else ""))

    ua, ub = f"test_{secrets.token_hex(4)}", f"test_{secrets.token_hex(4)}"
    pa, pb = secrets.token_urlsafe(12), secrets.token_urlsafe(12)

    st, r = call(a.base, "POST", "/api/auth/register", body={"username": ua, "password": pa, "display_name": "Người dùng A"})
    check("đăng ký A → 201 + token", st == 201 and isinstance(r, dict) and "token" in r, (st, r))
    ta = r["token"] if st == 201 else None
    st, r = call(a.base, "POST", "/api/auth/register", body={"username": ua, "password": pa})
    check("đăng ký trùng tên → 409", st == 409, (st, r))
    st, r = call(a.base, "POST", "/api/auth/register", body={"username": "Ab", "password": pa})
    check("tên không hợp lệ → 422", st == 422, (st, r))
    st, r = call(a.base, "POST", "/api/auth/register", body={"username": f"x{ua}", "password": "123"})
    check("mật khẩu quá ngắn → 422", st == 422, (st, r))
    st, r = call(a.base, "POST", "/api/auth/login", body={"username": ua, "password": pa + "x"})
    check("sai mật khẩu → 401", st == 401, (st, r))
    st, r = call(a.base, "POST", "/api/auth/login", body={"username": ua.upper(), "password": pa})
    check("đăng nhập (không phân biệt hoa thường) → 200", st == 200 and r["user"]["username"] == ua, (st, r))
    st, r = call(a.base, "GET", "/api/auth/me", token=ta)
    check("me → tên hiển thị", st == 200 and r["display_name"] == "Người dùng A", (st, r))

    st, r = call(a.base, "POST", "/api/predict", token=ta, file=a.image)
    check("predict có token → kèm history.id", st == 200 and "history" in r, (st, list(r) if isinstance(r, dict) else r))
    item = r["history"]["id"] if st == 200 and "history" in r else ""
    st, r = call(a.base, "POST", "/api/predict", file=a.image)
    check("predict không token → không lưu", st == 200 and "history" not in r, (st, list(r) if isinstance(r, dict) else r))

    st, r = call(a.base, "GET", "/api/history", token=ta)
    check("lịch sử A có đúng 1 mục, có ảnh thu nhỏ", st == 200 and len(r) == 1 and r[0]["id"] == item
          and str(r[0]["thumbnail"]).startswith("data:image"), (st, r))
    st, r = call(a.base, "GET", f"/api/history/{item}", token=ta)
    check("chi tiết có Grad-CAM, không có heatmap", st == 200 and "gradcam" in r["result"]["images"]
          and "heatmap" not in r["result"]["images"], (st, r))

    st, r = call(a.base, "POST", "/api/auth/register", body={"username": ub, "password": pb})
    tb = r["token"] if st == 201 else None
    st, r = call(a.base, "GET", "/api/history", token=tb)
    check("B không thấy lịch sử của A", st == 200 and r == [], (st, r))
    st, r = call(a.base, "GET", f"/api/history/{item}", token=tb)
    check("B đọc mục của A → 404", st == 404, (st, r))
    st, r = call(a.base, "DELETE", f"/api/history/{item}", token=tb)
    check("B xoá mục của A → 404", st == 404, (st, r))
    st, r = call(a.base, "GET", "/api/history")
    check("lịch sử không token → 401", st == 401, (st, r))

    call(a.base, "POST", "/api/predict", token=ta, file=a.image)
    st, r = call(a.base, "DELETE", f"/api/history/{item}", token=ta)
    check("A xoá một mục → 204", st == 204, (st, r))
    st, r = call(a.base, "DELETE", "/api/history", token=ta)
    check("A xoá hết → deleted=1", st == 200 and r == {"deleted": 1}, (st, r))

    st, _ = call(a.base, "POST", "/api/auth/logout", token=ta)
    st2, r = call(a.base, "GET", "/api/auth/me", token=ta)
    check("đăng xuất → token hết hiệu lực", st == 204 and st2 == 401, (st, st2, r))
    call(a.base, "POST", "/api/auth/logout", token=tb)

    print(f"\n{'OK' if not fails else f'{fails} FAIL'} — người dùng thử: {ua}, {ub}")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
