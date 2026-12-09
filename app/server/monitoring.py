"""Theo dõi model khi vận hành: ghi nhật ký mỗi lần dự đoán và so với phân phối tham chiếu (phát hiện drift).

Nhật ký chỉ lưu số liệu tổng hợp của từng lần dự đoán — **không lưu ảnh, không lưu người dùng** — gồm
phiên bản model, nhóm dự đoán, độ tin cậy, xác suất ác tính, cờ "không chắc chắn", số cảnh báo chất lượng ảnh, độ trễ.

Drift được đo bằng PSI (Population Stability Index) giữa tỉ lệ các nhóm được dự đoán trong cửa sổ theo dõi và
tỉ lệ trên tập test Fitzpatrick17k-C (lưu trong sổ đăng ký): PSI < 0,1 ổn định · 0,1–0,25 cần xem · > 0,25 lệch rõ.
Kèm hai tín hiệu phụ: tỉ lệ "không chắc chắn" và độ tin cậy trung bình so với tham chiếu.
Vì không có nhãn thật khi vận hành, đây là drift của **đầu vào / đầu ra**, không đo được accuracy thực tế.
"""
from __future__ import annotations

import math
import sqlite3
import threading
import time
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS predictions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at REAL NOT NULL,
  model_version TEXT NOT NULL,
  label TEXT NOT NULL,
  confidence REAL NOT NULL,
  malignant_probability REAL,
  risk_level TEXT,
  uncertain INTEGER NOT NULL,
  quality_warnings INTEGER NOT NULL,
  inference_ms REAL
);
CREATE INDEX IF NOT EXISTS predictions_time ON predictions(created_at);
"""

MIN_N = 30          # dưới số này thì chưa kết luận drift
PSI_WATCH, PSI_ALERT = 0.10, 0.25


def psi(actual: dict[str, float], expected: dict[str, float]) -> float:
    eps = 1e-4
    total = 0.0
    for k, e in expected.items():
        a = max(actual.get(k, 0.0), eps)
        e = max(e, eps)
        total += (a - e) * math.log(a / e)
    return total


class PredictionLog:
    def __init__(self, db_path: Path):
        db_path.parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(db_path, check_same_thread=False)
        self._db.row_factory = sqlite3.Row
        self._db.executescript(SCHEMA)
        self._lock = threading.Lock()

    def log(self, result: dict, model_version: str, n_quality_warnings: int) -> None:
        risk = result.get("risk") or {}
        with self._lock:
            self._db.execute(
                "INSERT INTO predictions (created_at, model_version, label, confidence, malignant_probability,"
                " risk_level, uncertain, quality_warnings, inference_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (time.time(), model_version, result["prediction"]["label"], result["prediction"]["confidence"],
                 risk.get("malignant_probability"), risk.get("level"), int(bool(result.get("uncertain"))),
                 n_quality_warnings, result.get("inference_ms")))
            self._db.commit()

    def summary(self, model_version: str, reference: dict | None, days: int = 30) -> dict:
        since = time.time() - days * 86400
        with self._lock:
            rows = self._db.execute(
                "SELECT label, confidence, uncertain, quality_warnings, inference_ms, risk_level,"
                " date(created_at, 'unixepoch', 'localtime') AS day FROM predictions"
                " WHERE model_version = ? AND created_at >= ? ORDER BY created_at",
                (model_version, since)).fetchall()
            versions = [dict(r) for r in self._db.execute(
                "SELECT model_version, COUNT(*) AS n, MIN(created_at) AS first, MAX(created_at) AS last"
                " FROM predictions GROUP BY model_version ORDER BY last DESC").fetchall()]
        n = len(rows)
        out: dict = {"model_version": model_version, "window_days": days, "n": n, "versions_seen": versions,
                     "reference": reference}
        if n == 0:
            out["drift"] = {"status": "no_data", "message": "Chưa có lượt dự đoán nào trong cửa sổ theo dõi."}
            out["daily"] = []
            return out

        def agg(rs: list[sqlite3.Row]) -> dict:
            m = len(rs)
            labels = [r["label"] for r in rs]
            return {
                "n": m,
                "class_share": {c: round(labels.count(c) / m, 4) for c in sorted(set(labels))},
                "mean_confidence": round(sum(r["confidence"] for r in rs) / m, 4),
                "uncertain_rate": round(sum(r["uncertain"] for r in rs) / m, 4),
                "quality_warning_rate": round(sum(1 for r in rs if r["quality_warnings"]) / m, 4),
                "high_risk_rate": round(sum(1 for r in rs if r["risk_level"] == "high") / m, 4),
                "mean_inference_ms": round(sum(r["inference_ms"] or 0 for r in rs) / m, 1),
            }

        out["overall"] = agg(rows)
        days_map: dict[str, list] = {}
        for r in rows:
            days_map.setdefault(r["day"], []).append(r)
        out["daily"] = [{"day": d, **agg(rs)} for d, rs in days_map.items()]
        out["drift"] = self._drift(out["overall"], reference)
        return out

    @staticmethod
    def _drift(cur: dict, ref: dict | None) -> dict:
        if not ref:
            return {"status": "no_reference", "message": "Phiên bản này không có phân phối tham chiếu trong sổ đăng ký."}
        value = psi(cur["class_share"], ref["class_share"])
        signals = []
        if cur["uncertain_rate"] > 2 * ref["uncertain_rate"]:
            signals.append(f"Tỉ lệ 'không chắc chắn' {cur['uncertain_rate']:.0%} — gấp hơn 2 lần tham chiếu "
                           f"({ref['uncertain_rate']:.0%}).")
        if cur["mean_confidence"] < ref["mean_confidence"] - 0.10:
            signals.append(f"Độ tin cậy trung bình {cur['mean_confidence']:.2f} thấp hơn tham chiếu "
                           f"({ref['mean_confidence']:.2f}) hơn 0,10.")
        if cur["n"] < MIN_N:
            status, msg = "insufficient_data", f"Mới có {cur['n']} lượt (< {MIN_N}) — chưa đủ để kết luận."
        elif value > PSI_ALERT or len(signals) == 2:
            status, msg = "alert", "Phân phối dự đoán lệch rõ so với lúc đánh giá — cần xem lại dữ liệu đầu vào / model."
        elif value > PSI_WATCH or signals:
            status, msg = "watch", "Có dấu hiệu lệch — tiếp tục theo dõi."
        else:
            status, msg = "stable", "Phân phối dự đoán gần với lúc đánh giá."
        return {"status": status, "psi": round(value, 4), "thresholds": {"watch": PSI_WATCH, "alert": PSI_ALERT},
                "signals": signals, "message": msg}
