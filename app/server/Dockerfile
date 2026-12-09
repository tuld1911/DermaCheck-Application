# DermaCheck API + web trong một image. Build từ thư mục gốc capstone-1/:
#   docker compose build          (hoặc: docker build -f app/server/Dockerfile -t dermacheck-api .)
# Trọng số model KHÔNG nằm trong image: mount runs/ (chỉ đọc) — xem docker-compose.yml.

# ---------- 1. build bản web (React + Vite) ----------
FROM node:22.20.0-slim AS web
WORKDIR /web
COPY app/web/package.json app/web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app/web/ ./
RUN npm run build

# ---------- 2. server suy luận (FastAPI + PyTorch CPU) ----------
FROM python:3.13-slim AS api
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /srv/dermacheck

COPY app/server/requirements-docker.txt /tmp/requirements.txt
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch==2.13.0 torchvision==0.28.0 \
 && pip install -r /tmp/requirements.txt

# mã nguồn server + sổ đăng ký model + kết quả đánh giá (để mục "Về mô hình" hiển thị số liệu)
COPY app/__init__.py app/__init__.py
COPY app/server/*.py app/server/
COPY models/registry.json models/registry.json
COPY reports/results_fitz3/*.json reports/results_fitz3/
COPY --from=web /web/dist app/web/dist

RUN useradd --system --uid 10001 dermacheck && mkdir -p /data && chown dermacheck /data
USER dermacheck

ENV ACCOUNTS_DB=/data/dermacheck.db DEVICE=cpu
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4).status == 200 else 1)"
CMD ["uvicorn", "app.server.main:app", "--host", "0.0.0.0", "--port", "8000"]
