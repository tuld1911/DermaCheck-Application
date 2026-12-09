"""Suy luận: nạp model từ best.pt, tiền xử lý như lúc đánh giá, dự đoán (TTA), Grad-CAM, cảnh báo.

Model-agnostic: tên kiến trúc, danh sách lớp, kích thước ảnh đều đọc từ checkpoint
(do scripts/train.py lưu) → đổi model chỉ cần đổi đường dẫn best.pt.
"""
from __future__ import annotations

import base64
import io
import json
import math
import time
from pathlib import Path

import numpy as np
import timm
import torch
import torch.nn.functional as F
from PIL import Image, ImageOps
from torchvision import transforms

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)

# Tên hiển thị + giải thích cho người dùng (bài toán 3 lớp Fitzpatrick17k).
CLASS_INFO = {
    "malignant": ("Ác tính", "Tổn thương có đặc điểm giống ung thư da (vd: ung thư biểu mô, u hắc tố)."),
    "benign": ("Lành tính", "Khối u lành tính (vd: nốt ruồi, u mạch, dày sừng tiết bã)."),
    "non-neoplastic": ("Không phải khối u", "Bệnh da không phải khối u (vd: viêm da, nhiễm trùng, vảy nến)."),
}

RISK_ADVICE = {
    "high": "Nguy cơ ác tính CAO — nên đi khám bác sĩ da liễu sớm để được sinh thiết/chẩn đoán.",
    "medium": "Có khả năng ác tính — nên đặt lịch khám bác sĩ da liễu để kiểm tra.",
    "low": "Nguy cơ ác tính thấp — theo dõi; đi khám nếu tổn thương thay đổi, chảy máu hoặc lan rộng.",
}

DISCLAIMER = ("Kết quả chỉ mang tính tham khảo, KHÔNG thay thế chẩn đoán của bác sĩ. "
              "Hệ thống là nguyên mẫu nghiên cứu, chưa được kiểm định lâm sàng.")


def pick_device(pref: str = "auto") -> torch.device:
    if pref != "auto":
        return torch.device(pref)
    if torch.cuda.is_available():
        return torch.device("cuda")
    if torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


def _jet(v: np.ndarray) -> np.ndarray:
    """Bảng màu 'jet' (xanh → đỏ) cho heatmap, không cần matplotlib."""
    r = np.clip(1.5 - np.abs(4 * v - 3), 0, 1)
    g = np.clip(1.5 - np.abs(4 * v - 2), 0, 1)
    b = np.clip(1.5 - np.abs(4 * v - 1), 0, 1)
    return (np.stack([r, g, b], -1) * 255).astype(np.uint8)


def _to_data_url(arr: np.ndarray, quality: int = 88) -> str:
    buf = io.BytesIO()
    Image.fromarray(arr).save(buf, format="JPEG", quality=quality)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


class SkinClassifier:
    def __init__(self, ckpt_path: str | Path, device: str = "auto",
                 conf_threshold: float = 0.6, entropy_threshold: float = 0.85,
                 eval_json: str | Path | None = None):
        ckpt_path = Path(ckpt_path)
        ckpt = torch.load(ckpt_path, map_location="cpu", weights_only=False)
        self.classes: list[str] = list(ckpt["classes"])
        self.model_name: str = ckpt["model_name"]
        self.img_size: int = int(ckpt["img_size"])
        self.ckpt_meta = {"epoch": ckpt.get("epoch"), "val_macro_f1": ckpt.get("val_macro_f1")}
        self.device = pick_device(device)
        self.conf_threshold = conf_threshold
        self.entropy_threshold = entropy_threshold

        self.model = timm.create_model(self.model_name, pretrained=False, num_classes=len(self.classes))
        self.model.load_state_dict(ckpt["model"])
        self.model.to(self.device).eval()
        self.n_params = sum(p.numel() for p in self.model.parameters())

        resize = int(round(self.img_size / 0.9))  # giống build_transforms(train=False)
        self.geom = transforms.Compose([transforms.Resize(resize), transforms.CenterCrop(self.img_size)])
        self.norm = transforms.Compose([transforms.ToTensor(),
                                        transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD)])

        # Số liệu đánh giá (nếu có) để hiển thị trong app
        self.eval_metrics = {}
        rep = ckpt_path.parent / "test_report.json"
        if rep.exists():
            r = json.loads(rep.read_text())
            self.eval_metrics = {k: r.get(k) for k in ("accuracy", "macro_f1", "weighted_f1")}

        # Kết quả đánh giá công bằng/kiểm tra ngoài (do scripts/evaluate_external.py sinh ra)
        self.evaluation = None
        if eval_json and Path(eval_json).exists():
            ev = json.loads(Path(eval_json).read_text())
            fair = ev["indomain"]["fairness"]
            self.evaluation = {
                "accuracy_by_tone": [{"tone": str(t), "accuracy": a, "n": fair["n_by_fst"][t]}
                                     for t, a in fair["acc_by_fst"].items()],
                "pqd": fair.get("PQD"), "eom": fair.get("EOM"),
                "external": [{"name": k, "auroc": v["overall"]["auroc"],
                              "sensitivity": v["overall"]["sensitivity"], "n": v["overall"]["n"],
                              # theo nhóm tông da — chỉ nhóm đủ lớn (≥ 30 ảnh) mới có ý nghĩa
                              "by_tone": [{"group": g, "auroc": t["auroc"], "sensitivity": t["sensitivity"], "n": t["n"]}
                                          for g, t in v.get("by_tone", {}).items() if t["n"] >= 30]}
                             for k, v in ev.get("external", {}).items()],
            }

    # ------------------------------------------------------------------ info
    def info(self) -> dict:
        return {
            "architecture": self.model_name,
            "parameters_m": round(self.n_params / 1e6, 1),
            "input_size": self.img_size,
            "classes": [{"label": c, "display": CLASS_INFO.get(c, (c, ""))[0],
                         "description": CLASS_INFO.get(c, ("", ""))[1]} for c in self.classes],
            "task": "malignant-benign-nonneoplastic" if "malignant" in self.classes else "multiclass",
            "device": str(self.device),
            "test_metrics": self.eval_metrics,
            "evaluation": self.evaluation,
            "checkpoint": self.ckpt_meta,
        }

    # ------------------------------------------------------------------ core
    @staticmethod
    def load_image(data: bytes) -> Image.Image:
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img)  # ảnh điện thoại thường lưu hướng xoay trong EXIF
        return img.convert("RGB")

    @torch.no_grad()
    def _probs(self, x: torch.Tensor, tta: bool) -> np.ndarray:
        views = [x, torch.flip(x, dims=[3]), torch.flip(x, dims=[2])] if tta else [x]
        p = sum(F.softmax(self.model(v).float(), dim=1) for v in views) / len(views)
        return p[0].cpu().numpy()

    def _gradcam(self, x: torch.Tensor, target: int) -> np.ndarray | None:
        """Grad-CAM trên bản đồ đặc trưng cuối (forward_features) — chạy được với mọi CNN timm."""
        self.model.zero_grad(set_to_none=True)
        with torch.enable_grad():
            feat = self.model.forward_features(x)
            if feat.dim() != 4:  # backbone dạng token (ViT) — không hỗ trợ ở đây
                return None
            feat.retain_grad()
            logits = self.model.forward_head(feat)
            logits[0, target].backward()
        w = feat.grad[0].mean(dim=(1, 2), keepdim=True)
        cam = F.relu((w * feat[0].detach()).sum(0))
        cam = cam - cam.min()
        cam = cam / (cam.max() + 1e-8)
        cam = F.interpolate(cam[None, None], size=(self.img_size, self.img_size),
                            mode="bilinear", align_corners=False)[0, 0]
        self.model.zero_grad(set_to_none=True)
        return cam.float().cpu().numpy()

    @staticmethod
    def _quality_warnings(img: Image.Image) -> list[str]:
        warns = []
        if min(img.size) < 96:
            warns.append("Ảnh có độ phân giải quá thấp — nên chụp gần và rõ nét hơn.")
        gray = np.asarray(img.convert("L"), dtype=np.float32)
        if gray.std() < 10:
            warns.append("Ảnh gần như đồng màu, không thấy rõ tổn thương.")
        if gray.mean() < 30:
            warns.append("Ảnh quá tối — nên chụp ở nơi đủ sáng.")
        elif gray.mean() > 235:
            warns.append("Ảnh quá sáng/chói — tránh đèn flash chiếu thẳng.")
        return warns

    def predict(self, data: bytes, with_gradcam: bool = True, tta: bool = True) -> dict:
        t0 = time.perf_counter()
        img = self.load_image(data)
        crop = self.geom(img)
        x = self.norm(crop).unsqueeze(0).to(self.device)

        probs = self._probs(x, tta)
        order = np.argsort(-probs)
        top = int(order[0])
        conf = float(probs[top])
        entropy = float(-(probs * np.log(probs + 1e-12)).sum() / math.log(len(probs)))

        warnings = self._quality_warnings(img)
        uncertain = conf < self.conf_threshold or entropy > self.entropy_threshold
        if uncertain:
            warnings.append("Mô hình KHÔNG chắc chắn với ảnh này (độ tin cậy thấp). "
                            "Ảnh có thể không phải tổn thương da hoặc không rõ — hãy chụp lại hoặc hỏi bác sĩ.")

        risk = None
        p_mal = None
        if "malignant" in self.classes:
            p_mal = float(probs[self.classes.index("malignant")])
            level = "high" if p_mal >= 0.5 else ("medium" if p_mal >= 0.2 else "low")
            risk = {"level": level, "malignant_probability": p_mal, "advice": RISK_ADVICE[level]}

        infer_ms = (time.perf_counter() - t0) * 1000

        result = {
            "prediction": {
                "label": self.classes[top],
                "display": CLASS_INFO.get(self.classes[top], (self.classes[top], ""))[0],
                "description": CLASS_INFO.get(self.classes[top], ("", ""))[1],
                "confidence": conf,
            },
            "probabilities": [
                {"label": self.classes[i],
                 "display": CLASS_INFO.get(self.classes[i], (self.classes[i], ""))[0],
                 "probability": float(probs[i])} for i in order
            ],
            "risk": risk,
            "uncertain": uncertain,
            "entropy": entropy,
            "warnings": warnings,
            "disclaimer": DISCLAIMER,
            "inference_ms": round(infer_ms, 1),
            "image_size": list(img.size),
        }

        if with_gradcam:
            cam = self._gradcam(x, top)
            crop_arr = np.asarray(crop, dtype=np.uint8)
            result["images"] = {"input": _to_data_url(crop_arr)}
            if cam is not None:
                heat = _jet(cam)
                overlay = (0.55 * crop_arr + 0.45 * heat).clip(0, 255).astype(np.uint8)
                result["images"]["gradcam"] = _to_data_url(overlay)
                result["images"]["heatmap"] = _to_data_url(heat)
            result["total_ms"] = round((time.perf_counter() - t0) * 1000, 1)
        return result
