"""Chọn model để nạp từ sổ đăng ký `models/registry.json` (do scripts/model_registry.py quản lý).

Thứ tự ưu tiên:
  1. MODEL_CKPT  — đường dẫn checkpoint đặt tay (chế độ thử nghiệm, phiên bản ghi là "custom:<run>").
  2. MODEL_VERSION — một phiên bản cụ thể trong sổ.
  3. Phiên bản đang ở stage "production".

Trước khi nạp, SHA-256 của checkpoint được so với giá trị trong sổ; lệch thì từ chối khởi động
(tắt bằng VERIFY_CHECKSUM=0) → không thể chạy nhầm một file trọng số khác với file đã được đánh giá.
"""
from __future__ import annotations

import hashlib
import json
import os
from dataclasses import dataclass, field
from pathlib import Path


class RegistryError(RuntimeError):
    pass


@dataclass
class ModelSpec:
    version: str
    checkpoint: Path
    sha256: str
    stage: str
    entry: dict = field(default_factory=dict)  # bản ghi đầy đủ trong sổ (rỗng ở chế độ custom)

    def public(self) -> dict:
        e = self.entry
        return {
            "version": self.version,
            "stage": self.stage,
            "sha256": self.sha256[:12],
            "run": e.get("run", self.checkpoint.parent.name),
            "registered_at": e.get("registered_at"),
            "promoted_at": e.get("promoted_at"),
        }


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_registry(root: Path) -> dict:
    p = Path(os.getenv("MODEL_REGISTRY", root / "models/registry.json"))
    if not p.exists():
        return {"production": None, "models": []}
    return json.loads(p.read_text())


def resolve(root: Path) -> ModelSpec:
    custom = os.getenv("MODEL_CKPT")
    if custom:
        ckpt = Path(custom) if Path(custom).is_absolute() else root / custom
        if not ckpt.exists():
            raise RegistryError(f"Không thấy checkpoint {ckpt}")
        return ModelSpec(f"custom:{ckpt.parent.name}", ckpt, file_sha256(ckpt), "custom")

    reg = load_registry(root)
    version = os.getenv("MODEL_VERSION") or reg.get("production")
    if not version:
        raise RegistryError("Sổ đăng ký chưa có model production — chạy scripts/model_registry.py promote <version>.")
    entry = next((m for m in reg["models"] if m["version"] == version), None)
    if entry is None:
        raise RegistryError(f"Không có phiên bản {version} trong models/registry.json")
    ckpt = root / entry["checkpoint"]
    if not ckpt.exists():
        raise RegistryError(f"Thiếu file trọng số {entry['checkpoint']} của {version} "
                            "(trọng số không nằm trong git — chép từ PC: runs/<run>/best.pt).")
    digest = entry["sha256"]
    if os.getenv("VERIFY_CHECKSUM", "1") != "0":
        digest = file_sha256(ckpt)
        if digest != entry["sha256"]:
            raise RegistryError(f"SHA-256 của {entry['checkpoint']} không khớp sổ đăng ký ({version}) — "
                                "file trọng số đã bị thay. Đăng ký lại bằng scripts/model_registry.py.")
    return ModelSpec(version, ckpt, digest, entry["stage"], entry)


def list_public(root: Path) -> list[dict]:
    """Danh sách phiên bản cho API (không lộ đường dẫn trên máy chủ)."""
    reg = load_registry(root)
    keep = ("version", "stage", "run", "architecture", "img_size", "sampling", "metrics",
            "registered_at", "promoted_at", "notes")
    return [{**{k: m.get(k) for k in keep}, "sha256": m["sha256"][:12]} for m in reg["models"]]
