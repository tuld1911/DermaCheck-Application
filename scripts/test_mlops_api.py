"""Kiểm thử lớp MLOps của DermaCheck: sổ đăng ký model, truy vết phiên bản, nhật ký dự đoán và phát hiện drift.

Phần A (offline, không cần server): logic PSI / drift trên dữ liệu giả lập.
Phần B (end-to-end qua HTTP): server phải chạy với ADMIN_USERS=<--admin> và một DB mới, ví dụ
    ACCOUNTS_DB=/tmp/t.db ADMIN_USERS=mlopsadmin uvicorn app.server.main:app --port 8010
    python scripts/test_mlops_api.py --base http://localhost:8010 --image demo_images/01_ac_tinh_u_hac_to.png --admin mlopsadmin
"""
from __future__ import annotations

import argparse
import json
import secrets
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

from app.server.monitoring import PredictionLog, psi  # noqa: E402
from test_accounts_api import call  # noqa: E402

results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, ok, detail))
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f"  — {detail}" if detail and not ok else ""))


def fake(label: str, conf: float, uncertain: bool = False) -> dict:
    return {"prediction": {"label": label, "confidence": conf}, "uncertain": uncertain,
            "risk": {"level": "high" if label == "malignant" else "low", "malignant_probability": 0.6},
            "inference_ms": 50.0}


def offline() -> None:
    reg = json.loads((ROOT / "models/registry.json").read_text())
    ref = next(m for m in reg["models"] if m["version"] == reg["production"])["reference"]
    check("A1 PSI = 0 khi phân phối trùng tham chiếu", abs(psi(ref["class_share"], ref["class_share"])) < 1e-9)
    with tempfile.TemporaryDirectory() as d:
        log = PredictionLog(Path(d) / "m.db")
        for i in range(10):
            log.log(fake("non-neoplastic", 0.9), "v-test", 0)
        s = log.summary("v-test", ref)
        check("A2 dưới 30 lượt → insufficient_data", s["drift"]["status"] == "insufficient_data", s["drift"]["status"])
        # 100 lượt theo đúng tỉ lệ tham chiếu → ổn định
        log2 = PredictionLog(Path(d) / "m2.db")
        for label, share in ref["class_share"].items():
            for _ in range(round(share * 100)):
                log2.log(fake(label, ref["mean_confidence"]), "v-ok", 0)
        s2 = log2.summary("v-ok", ref)
        check("A3 cùng phân phối tham chiếu → stable", s2["drift"]["status"] == "stable", json.dumps(s2["drift"]))
        # 60 lượt toàn "ác tính", độ tin cậy thấp → alert
        log3 = PredictionLog(Path(d) / "m3.db")
        for _ in range(60):
            log3.log(fake("malignant", 0.45, uncertain=True), "v-drift", 1)
        s3 = log3.summary("v-drift", ref)
        check("A4 phân phối lệch hẳn → alert", s3["drift"]["status"] == "alert", json.dumps(s3["drift"]))
        check("A5 nhật ký đếm cảnh báo chất lượng ảnh", s3["overall"]["quality_warning_rate"] == 1.0)
        check("A6 không có tham chiếu → no_reference", log3.summary("v-drift", None)["drift"]["status"] == "no_reference")


def online(base: str, image: Path, admin: str) -> None:
    reg = json.loads((ROOT / "models/registry.json").read_text())
    prod = next(m for m in reg["models"] if m["version"] == reg["production"])

    st, h = call(base, "GET", "/api/health")
    check("B1 /api/health báo phiên bản đang chạy", st == 200 and h.get("model_version") == prod["version"], str(h))
    st, m = call(base, "GET", "/api/model")
    v = (m or {}).get("version", {})
    check("B2 /api/model: đúng phiên bản + SHA-256 của sổ đăng ký",
          v.get("version") == prod["version"] and prod["sha256"].startswith(v.get("sha256", "x")), str(v))
    st, lst = call(base, "GET", "/api/models")
    check("B3 /api/models liệt kê sổ đăng ký, đánh dấu bản đang chạy",
          st == 200 and lst["serving"] == prod["version"] and len(lst["models"]) == len(reg["models"]))
    check("B4 /api/models không lộ đường dẫn trên máy chủ", "checkpoint" not in json.dumps(lst))

    st, p = call(base, "POST", "/api/predict?gradcam=false", file=image)
    check("B5 kết quả dự đoán mang model_version", st == 200 and p.get("model_version") == prod["version"], str(st))

    user = "u" + secrets.token_hex(4)
    st, r = call(base, "POST", "/api/auth/register", body={"username": user, "password": secrets.token_urlsafe(12)})
    token = r["token"]
    st, p = call(base, "POST", "/api/predict?gradcam=false", token=token, file=image)
    st, item = call(base, "GET", f"/api/history/{p['history']['id']}", token=token)
    check("B6 bản ghi lịch sử lưu model_version", st == 200 and item["result"].get("model_version") == prod["version"])

    st, _ = call(base, "GET", "/api/monitoring")
    check("B7 /api/monitoring không token → 401", st == 401, str(st))
    st, _ = call(base, "GET", "/api/monitoring", token=token)
    check("B8 /api/monitoring người dùng thường → 403", st == 403, str(st))

    st, r = call(base, "POST", "/api/auth/register", body={"username": admin, "password": secrets.token_urlsafe(12)})
    if st != 201:
        check("B9 tạo tài khoản quản trị (cần DB mới)", False, f"HTTP {st} — chạy server với DB mới")
        return
    admin_token = r["token"]
    st, mon = call(base, "GET", "/api/monitoring", token=admin_token)
    check("B9 quản trị viên xem được /api/monitoring", st == 200, str(st))
    check("B10 nhật ký đếm đủ 2 lượt dự đoán (ẩn danh + đăng nhập)", mon.get("n") == 2, str(mon.get("n")))
    check("B11 có phân phối tham chiếu và trạng thái drift", mon.get("reference") is not None
          and mon["drift"]["status"] == "insufficient_data", json.dumps(mon.get("drift")))
    check("B12 thống kê theo ngày", len(mon.get("daily", [])) >= 1 and mon["daily"][0]["n"] == 2)
    st, other = call(base, "GET", "/api/monitoring?version=khong-ton-tai", token=admin_token)
    check("B13 phiên bản chưa từng chạy → no_data", st == 200 and other["drift"]["status"] == "no_data")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base")
    ap.add_argument("--image", type=Path)
    ap.add_argument("--admin", default="mlopsadmin")
    a = ap.parse_args()
    offline()
    if a.base:
        online(a.base.rstrip("/"), a.image, a.admin)
    n_ok = sum(ok for _, ok, _ in results)
    print(f"\n{n_ok}/{len(results)} đạt")
    sys.exit(0 if n_ok == len(results) else 1)


if __name__ == "__main__":
    main()
