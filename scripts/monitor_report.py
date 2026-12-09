"""Báo cáo theo dõi model (drift) từ nhật ký dự đoán của server — đọc thẳng file SQLite, không cần đăng nhập.

    python scripts/monitor_report.py                      # model production, 30 ngày gần nhất
    python scripts/monitor_report.py --days 7 --version convnext-tiny-b-v1 --out reports/monitoring.md
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.server.monitoring import PredictionLog  # noqa: E402

STATUS = {"stable": "ổn định", "watch": "cần theo dõi", "alert": "CẢNH BÁO", "insufficient_data": "chưa đủ dữ liệu",
          "no_data": "chưa có dữ liệu", "no_reference": "không có tham chiếu"}


def pct(x: float | None) -> str:
    return "—" if x is None else f"{x:.0%}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", type=Path, default=ROOT / "app/server/data/dermacheck.db")
    ap.add_argument("--version")
    ap.add_argument("--days", type=int, default=30)
    ap.add_argument("--out", type=Path)
    a = ap.parse_args()
    reg = json.loads((ROOT / "models/registry.json").read_text())
    version = a.version or reg["production"]
    entry = next((m for m in reg["models"] if m["version"] == version), {})
    s = PredictionLog(a.db).summary(version, entry.get("reference"), a.days)

    classes = list((entry.get("reference") or {}).get("class_share", {}).keys()) or ["benign", "malignant", "non-neoplastic"]
    L = [f"# Theo dõi model `{version}` — {a.days} ngày gần nhất", "",
         f"**Trạng thái drift: {STATUS.get(s['drift']['status'], s['drift']['status'])}** — {s['drift']['message']}"]
    if "psi" in s["drift"]:
        L.append(f"PSI (tỉ lệ nhóm dự đoán so với tập test) = **{s['drift']['psi']:.3f}** "
                 f"(ngưỡng theo dõi {s['drift']['thresholds']['watch']}, cảnh báo {s['drift']['thresholds']['alert']}).")
    for sig in s["drift"].get("signals", []):
        L.append(f"- {sig}")
    if s["n"]:
        ref, cur = s["reference"] or {}, s["overall"]
        L += ["", "| | " + " | ".join(classes) + " | Tin cậy TB | Không chắc chắn | Ảnh kém chất lượng | n |",
              "|---|" + "---|" * (len(classes) + 4)]
        if ref:
            L.append("| Tham chiếu (test) | " + " | ".join(pct(ref["class_share"].get(c)) for c in classes)
                     + f" | {ref['mean_confidence']:.2f} | {pct(ref['uncertain_rate'])} | — | {ref['n']} |")
        L.append(f"| Vận hành ({a.days} ngày) | " + " | ".join(pct(cur["class_share"].get(c, 0)) for c in classes)
                 + f" | {cur['mean_confidence']:.2f} | {pct(cur['uncertain_rate'])} | {pct(cur['quality_warning_rate'])} | {cur['n']} |")
        L += ["", "**Theo ngày**", "", "| Ngày | n | " + " | ".join(classes) + " | Không chắc chắn | Độ trễ TB (ms) |",
              "|---|---|" + "---|" * (len(classes) + 2)]
        for d in s["daily"]:
            L.append(f"| {d['day']} | {d['n']} | " + " | ".join(pct(d["class_share"].get(c, 0)) for c in classes)
                     + f" | {pct(d['uncertain_rate'])} | {d['mean_inference_ms']} |")
    L += ["", "Các phiên bản đã phục vụ: " + ", ".join(f"`{v['model_version']}` ({v['n']} lượt)" for v in s["versions_seen"])
          if s["versions_seen"] else "", "",
          "*Không có nhãn thật khi vận hành → đây là drift của đầu ra model, không phải accuracy thực tế.*"]
    text = "\n".join(L) + "\n"
    if a.out:
        a.out.write_text(text)
    print(text)


if __name__ == "__main__":
    main()
