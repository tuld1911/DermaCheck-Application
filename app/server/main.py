"""DermaCheck API — server suy luận cho web + mobile.

Chạy:
  uvicorn app.server.main:app --host 0.0.0.0 --port 8000      # nạp model "production" trong models/registry.json

Biến môi trường:
  MODEL_VERSION   phiên bản trong models/registry.json (mặc định: bản đang ở stage production)
  MODEL_CKPT      bỏ qua sổ đăng ký, nạp thẳng một best.pt (thử nghiệm; phiên bản ghi là "custom:<run>")
  VERIFY_CHECKSUM 0 = không kiểm tra SHA-256 của checkpoint (mặc định 1)
  ADMIN_USERS     tên đăng nhập được xem /api/monitoring, cách nhau dấu phẩy (mặc định: không ai)
  DEVICE          auto | cuda | mps | cpu
  CONF_THRESHOLD  ngưỡng độ tin cậy dưới đó coi là "không chắc chắn" (mặc định 0.6)
  MAX_UPLOAD_MB   giới hạn dung lượng ảnh (mặc định 10)
  CORS_ORIGINS    danh sách origin cách nhau dấu phẩy (mặc định *)
  ACCOUNTS_DB     file SQLite chứa tài khoản + lịch sử (mặc định app/server/data/dermacheck.db)

Tài khoản (xem accounts.py): POST /api/auth/register | login | logout, GET /api/auth/me.
Lịch sử theo người dùng (cần header Authorization: Bearer <token>): GET/DELETE /api/history, GET/DELETE /api/history/{id}.
/api/predict không bắt buộc đăng nhập; nếu có token hợp lệ thì kết quả được lưu vào lịch sử của người đó.
MLOps: mọi kết quả mang `model_version`; GET /api/models liệt kê sổ đăng ký; mỗi lần dự đoán được ghi vào
nhật ký (không lưu ảnh/người dùng) → GET /api/monitoring so với phân phối tham chiếu để phát hiện drift.
"""
from __future__ import annotations

import os
import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import UnidentifiedImageError
from pydantic import BaseModel, Field

from . import registry
from .accounts import AccountStore, AuthError
from .inference import SkinClassifier
from .monitoring import PredictionLog

ROOT = Path(__file__).resolve().parents[2]  # capstone-1/
MAX_BYTES = int(float(os.getenv("MAX_UPLOAD_MB", "10")) * 1024 * 1024)
ACCOUNTS_DB = Path(os.getenv("ACCOUNTS_DB", ROOT / "app/server/data/dermacheck.db"))
ADMIN_USERS = {u.strip().lower() for u in os.getenv("ADMIN_USERS", "").split(",") if u.strip()}

state: dict = {}
_lock = threading.Lock()  # Grad-CAM cần backward → không cho chạy song song trên cùng model


@asynccontextmanager
async def lifespan(_: FastAPI):
    spec = registry.resolve(ROOT)  # chọn model theo sổ đăng ký + kiểm tra SHA-256
    ckpt = spec.checkpoint
    eval_json = Path(os.getenv("MODEL_EVAL", ROOT / "reports/results_fitz3" / f"{ckpt.parent.name}.json"))
    state["spec"] = spec
    state["clf"] = SkinClassifier(
        ckpt,
        device=os.getenv("DEVICE", "auto"),
        conf_threshold=float(os.getenv("CONF_THRESHOLD", "0.6")),
        eval_json=eval_json,
    )
    state["accounts"] = AccountStore(ACCOUNTS_DB)
    state["monitor"] = PredictionLog(ACCOUNTS_DB)
    print(f"[DermaCheck] model {spec.version} ({spec.stage}, sha256 {spec.sha256[:12]}) = {state['clf'].model_name} "
          f"on {state['clf'].device} · db={ACCOUNTS_DB}")
    yield
    state.clear()


app = FastAPI(
    title="DermaCheck API",
    version="1.1.0",
    description="API suy luận phân loại tổn thương da từ ảnh lâm sàng (nguyên mẫu nghiên cứu).",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",")],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)


@app.exception_handler(AuthError)
def _auth_error(_, exc: AuthError) -> JSONResponse:
    return JSONResponse(status_code=exc.status, content={"detail": str(exc)})


# ---------------------------------------------------------------- tài khoản
class Credentials(BaseModel):
    username: str = Field(..., max_length=64)
    password: str = Field(..., max_length=256)
    display_name: str | None = Field(None, max_length=120)


def _bearer(authorization: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip() or None
    return None


def optional_user(authorization: str | None = Header(None)) -> tuple[int, dict] | None:
    token = _bearer(authorization)
    return state["accounts"].user_for_token(token) if token else None


def current_user(user: tuple[int, dict] | None = Depends(optional_user)) -> tuple[int, dict]:
    if user is None:
        raise HTTPException(401, "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.")
    return user


@app.post("/api/auth/register", status_code=201)
def register(body: Credentials) -> dict:
    token, user = state["accounts"].register(body.username, body.password, body.display_name)
    return {"token": token, "user": user}


@app.post("/api/auth/login")
def login(body: Credentials) -> dict:
    token, user = state["accounts"].login(body.username, body.password)
    return {"token": token, "user": user}


@app.post("/api/auth/logout", status_code=204)
def logout(authorization: str | None = Header(None)) -> None:
    token = _bearer(authorization)
    if token:
        state["accounts"].logout(token)


@app.get("/api/auth/me")
def me(user: tuple[int, dict] = Depends(current_user)) -> dict:
    return user[1]


# ---------------------------------------------------------------- lịch sử theo người dùng
@app.get("/api/history")
def history_list(user: tuple[int, dict] = Depends(current_user)) -> list[dict]:
    return state["accounts"].list_analyses(user[0])


@app.get("/api/history/{item_id}")
def history_get(item_id: str, user: tuple[int, dict] = Depends(current_user)) -> dict:
    item = state["accounts"].get_analysis(user[0], item_id)
    if item is None:
        raise HTTPException(404, "Không tìm thấy kết quả này — có thể đã bị xoá.")
    return item


@app.delete("/api/history/{item_id}", status_code=204)
def history_delete(item_id: str, user: tuple[int, dict] = Depends(current_user)) -> None:
    if not state["accounts"].delete_analysis(user[0], item_id):
        raise HTTPException(404, "Không tìm thấy kết quả này — có thể đã bị xoá.")


@app.delete("/api/history")
def history_clear(user: tuple[int, dict] = Depends(current_user)) -> dict:
    return {"deleted": state["accounts"].clear_analyses(user[0])}


@app.get("/api/health")
def health() -> dict:
    clf = state.get("clf")
    spec = state.get("spec")
    return {"status": "ok" if clf else "loading", "device": str(clf.device) if clf else None,
            "model_version": spec.version if spec else None}


@app.get("/api/model")
def model_info() -> dict:
    return {**state["clf"].info(), "version": state["spec"].public()}


@app.get("/api/models")
def models_list() -> dict:
    """Sổ đăng ký model: mọi phiên bản đã đánh giá, phiên bản nào đang chạy."""
    return {"serving": state["spec"].version, "models": registry.list_public(ROOT)}


@app.get("/api/monitoring")
def monitoring(days: int = Query(30, ge=1, le=365), version: str | None = Query(None),
               user: tuple[int, dict] = Depends(current_user)) -> dict:
    """Thống kê dự đoán theo ngày + đánh giá drift so với tập test (chỉ ADMIN_USERS)."""
    if user[1]["username"] not in ADMIN_USERS:
        raise HTTPException(403, "Chỉ quản trị viên mới xem được trang theo dõi model.")
    spec = state["spec"]
    version = version or spec.version
    entry = next((m for m in registry.load_registry(ROOT)["models"] if m["version"] == version), {})
    return state["monitor"].summary(version, entry.get("reference"), days)


@app.post("/api/predict")
def predict(
    file: UploadFile = File(..., description="Ảnh tổn thương da (JPEG/PNG)"),
    gradcam: bool = Query(True, description="Trả kèm bản đồ Grad-CAM"),
    tta: bool = Query(True, description="Test-time augmentation (gốc + lật ngang + lật dọc)"),
    user: tuple[int, dict] | None = Depends(optional_user),
) -> dict:
    if file.content_type and not file.content_type.startswith("image/"):
        raise HTTPException(415, "Chỉ nhận file ảnh (JPEG/PNG).")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"Ảnh vượt quá {MAX_BYTES // (1024 * 1024)} MB.")
    if not data:
        raise HTTPException(400, "File rỗng.")
    try:
        with _lock:
            result = state["clf"].predict(data, with_gradcam=gradcam, tta=tta)
    except UnidentifiedImageError:
        raise HTTPException(400, "Không đọc được ảnh — file hỏng hoặc định dạng không hỗ trợ.")
    result["model_version"] = state["spec"].version  # truy vết: kết quả nào do model nào tạo ra
    n_quality = len(result["warnings"]) - (1 if result["uncertain"] else 0)
    state["monitor"].log(result, state["spec"].version, n_quality)
    if user is not None:
        # lưu ảnh đã cắt + Grad-CAM; bỏ heatmap thuần (app không hiển thị) cho nhẹ DB
        saved = {**result, "images": {k: v for k, v in (result.get("images") or {}).items() if k != "heatmap"}}
        result["history"] = state["accounts"].add_analysis(user[0], saved)
    return result


# Production: phục vụ bản build của web (app/web/dist) ở "/" → web + API chung một origin.
WEB_DIST = ROOT / "app/web/dist"
if WEB_DIST.is_dir():
    app.mount("/", StaticFiles(directory=WEB_DIST, html=True), name="web")
