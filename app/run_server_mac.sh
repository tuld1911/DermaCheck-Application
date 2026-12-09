#!/usr/bin/env bash
# Chạy toàn bộ phía server của DermaCheck trên Mac (Apple Silicon → MPS):
#   API FastAPI + model + tài khoản/lịch sử (SQLite) + bản web (app/web/dist) trên cùng cổng 8000.
# Mobile (Expo) gọi tới http://<tên-mac>.local:8000 — xem app/README.md mục "Chạy tất cả trên Mac".
#
#   bash app/run_server_mac.sh            # Ctrl+C để dừng
#   PORT=8001 bash app/run_server_mac.sh  # đổi cổng
#   Đổi model đang chạy: python scripts/model_registry.py promote <version> rồi chạy lại script này.
set -euo pipefail
cd "$(dirname "$0")/.."                   # → capstone-1/

UVICORN="${UVICORN:-../.venv/bin/uvicorn}" # venv của repo cha (torch, timm, fastapi)
[ -x "$UVICORN" ] || UVICORN="$(command -v uvicorn)"
# Model: mặc định nạp bản "production" trong models/registry.json (server tự kiểm tra SHA-256).
#   MODEL_VERSION=effnet-b0-b-v1 bash app/run_server_mac.sh      # chạy một phiên bản khác trong sổ
#   MODEL_CKPT=runs/<run>/best.pt bash app/run_server_mac.sh     # thử một checkpoint chưa đăng ký
#   ADMIN_USERS=<tên> bash app/run_server_mac.sh                 # cho phép tài khoản đó xem /api/monitoring
export DEVICE="${DEVICE:-auto}"
PORT="${PORT:-8000}"

# bản web được server phục vụ ở "/" → build nếu chưa có
if [ ! -f app/web/dist/index.html ]; then
  echo "[web] build app/web → app/web/dist"
  npm --prefix app/web run build
fi

HOST="$(scutil --get LocalHostName 2>/dev/null || hostname -s).local"
IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo '?')"
echo "[DermaCheck] web + API:  http://localhost:$PORT   ·   điện thoại: http://$HOST:$PORT  (hoặc http://$IP:$PORT)"

# caffeinate -i: Mac không ngủ khi server còn chạy (gập máy vẫn ngủ)
exec caffeinate -i "$UVICORN" app.server.main:app --host 0.0.0.0 --port "$PORT"
