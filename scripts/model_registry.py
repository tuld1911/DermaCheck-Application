"""Sổ đăng ký model (model registry) của DermaCheck — `models/registry.json`.

Server đọc sổ này để biết phải nạp model nào (bản ở stage "production", hoặc biến môi trường MODEL_VERSION),
kiểm tra mã SHA-256 của checkpoint trước khi nạp, và gắn `model_version` vào mọi kết quả dự đoán.

Mỗi phiên bản ghi lại: run gốc, đường dẫn + SHA-256 checkpoint, kiến trúc, cách lấy mẫu, chỉ số test nội miền và
kiểm tra ngoài, cùng **phân phối tham chiếu** (dự đoán của model trên tập test Fitzpatrick17k-C) để theo dõi drift.

    python scripts/model_registry.py list
    python scripts/model_registry.py register fitz3_convnext_tiny --version convnext-tiny-b-v1 --notes "..."
    python scripts/model_registry.py promote convnext-tiny-b-v1      # → production; bản production cũ → archived
    python scripts/model_registry.py verify                           # so SHA-256 với file trên đĩa

Đổi model đang chạy = promote + khởi động lại server. Không cần sửa code.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "models/registry.json"
STAGES = ("production", "staging", "archived")
# phải khớp ngưỡng "không chắc chắn" của server (app/server/inference.py)
CONF_THRESHOLD, ENTROPY_THRESHOLD = 0.6, 0.85


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load() -> dict:
    if REGISTRY.exists():
        return json.loads(REGISTRY.read_text())
    return {"schema": 1, "production": None, "models": []}


def save(reg: dict) -> None:
    REGISTRY.parent.mkdir(parents=True, exist_ok=True)
    REGISTRY.write_text(json.dumps(reg, indent=2, ensure_ascii=False) + "\n")


def reference_distribution(run: str) -> dict | None:
    """Phân phối dự đoán của model trên tập test nội miền — mốc so sánh khi theo dõi drift."""
    p = ROOT / f"reports/results_fitz3/preds/{run}__indomain.csv"
    if not p.exists():
        return None
    df = pd.read_csv(p)
    pcols = [c for c in df.columns if c.startswith("p_")]
    probs = df[pcols].to_numpy(dtype=np.float64)
    conf = probs.max(1)
    ent = -(probs * np.log(probs + 1e-12)).sum(1) / np.log(probs.shape[1])
    share = df["pred"].value_counts(normalize=True)
    return {
        "source": f"Fitzpatrick17k-C test ({len(df)} ảnh)",
        "n": int(len(df)),
        "class_share": {c[2:]: round(float(share.get(c[2:], 0.0)), 4) for c in pcols},
        "mean_confidence": round(float(conf.mean()), 4),
        "uncertain_rate": round(float(((conf < CONF_THRESHOLD) | (ent > ENTROPY_THRESHOLD)).mean()), 4),
    }


def metrics(run: str) -> dict:
    out: dict = {}
    rep = ROOT / f"runs/{run}/test_report.json"
    if rep.exists():
        r = json.loads(rep.read_text())
        out.update({k: round(r[k], 4) for k in ("accuracy", "macro_f1") if k in r})
    ev = ROOT / f"reports/results_fitz3/{run}.json"
    if ev.exists():
        e = json.loads(ev.read_text())
        out["malignant_auroc"] = round(e["indomain"]["malignant_auroc"], 4)
        for k, v in e.get("external", {}).items():
            out[f"{k}_auroc"] = round(v["overall"]["auroc"], 4)
            out[f"{k}_sensitivity"] = round(v["overall"]["sensitivity"], 4)
    return out


def cmd_register(a) -> None:
    reg = load()
    if any(m["version"] == a.version for m in reg["models"]):
        sys.exit(f"Phiên bản {a.version} đã có trong sổ.")
    ckpt = ROOT / f"runs/{a.run}/best.pt"
    if not ckpt.exists():
        sys.exit(f"Không thấy {ckpt.relative_to(ROOT)} (trọng số không nằm trong git — chép từ PC trước).")
    cfg = json.loads((ROOT / f"runs/{a.run}/config_snapshot.json").read_text())
    entry = {
        "version": a.version,
        "stage": a.stage,
        "run": a.run,
        "checkpoint": str(ckpt.relative_to(ROOT)),
        "sha256": sha256(ckpt),
        "size_mb": round(ckpt.stat().st_size / 1e6, 1),
        "architecture": cfg["model"]["name"],
        "img_size": cfg["data"]["img_size"],
        "sampling": cfg["data"].get("sampler", "balanced"),
        "selected_by": cfg["train"].get("select_metric", "macro_f1"),
        "trained_on": "Fitzpatrick17k-C (train 7 975 / val 1 139)",
        "metrics": metrics(a.run),
        "reference": reference_distribution(a.run),
        "registered_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "notes": a.notes or "",
    }
    reg["models"].append(entry)
    save(reg)
    print(f"Đã đăng ký {a.version} ({a.run}, sha256 {entry['sha256'][:12]}…) ở stage {a.stage}.")


def cmd_promote(a) -> None:
    reg = load()
    target = next((m for m in reg["models"] if m["version"] == a.version), None)
    if target is None:
        sys.exit(f"Không có phiên bản {a.version}.")
    for m in reg["models"]:
        if m["stage"] == "production" and m is not target:
            m["stage"] = "archived"
    target["stage"] = "production"
    target["promoted_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    reg["production"] = a.version
    save(reg)
    print(f"{a.version} → production. Khởi động lại server để áp dụng.")


def cmd_list(_) -> None:
    reg = load()
    for m in reg["models"]:
        mark = "★" if m["version"] == reg.get("production") else " "
        k = m["metrics"]
        print(f"{mark} {m['version']:<24} {m['stage']:<10} {m['run']:<22} acc {k.get('accuracy', '-')}"
              f"  mF1 {k.get('macro_f1', '-')}  DDI AUROC {k.get('ddi_auroc', '-')}  sha {m['sha256'][:12]}")


def cmd_verify(_) -> None:
    bad = 0
    for m in load()["models"]:
        p = ROOT / m["checkpoint"]
        status = "thiếu file" if not p.exists() else ("khớp" if sha256(p) == m["sha256"] else "KHÔNG KHỚP")
        bad += status != "khớp"
        print(f"{m['version']:<24} {status}")
    sys.exit(1 if bad else 0)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("register")
    r.add_argument("run")
    r.add_argument("--version", required=True)
    r.add_argument("--notes")
    r.add_argument("--stage", choices=("staging", "archived"), default="staging",
                   help="staging = ứng viên; archived = đã đánh giá, không triển khai")
    r.set_defaults(fn=cmd_register)
    p = sub.add_parser("promote")
    p.add_argument("version")
    p.set_defaults(fn=cmd_promote)
    sub.add_parser("list").set_defaults(fn=cmd_list)
    sub.add_parser("verify").set_defaults(fn=cmd_verify)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
