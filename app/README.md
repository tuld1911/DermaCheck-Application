# DermaCheck — ứng dụng sàng lọc tổn thương da (web + mobile + API)

Nguyên mẫu nghiên cứu của luận văn. **Không phải thiết bị y tế**, không dùng để tự chẩn đoán.

```
app/
├── server/   FastAPI — suy luận, Grad-CAM, cảnh báo, tài khoản/lịch sử, sổ đăng ký model, theo dõi drift
├── web/      React + TypeScript + Vite
└── mobile/   Expo SDK 57 / React Native + TypeScript
models/registry.json   sổ đăng ký model (phiên bản, SHA-256, chỉ số, model nào đang chạy)
docker-compose.yml     đóng gói server + web (+ MLflow) — mục 5
```

Kiến trúc 8 lớp (data · model · explainability · MLOps · serving · persistence · presentation · packaging):
`reports/thesis/figures/fig_architecture.png`.

## 0. Chạy tất cả trên Mac (không cần PC)

Mac Apple Silicon chạy model bằng MPS (~0,1–0,2 s / ảnh, kèm Grad-CAM). Hai tab Terminal:

```bash
bash app/run_server_mac.sh
```

Script chạy API + model + tài khoản/lịch sử + bản web trên cổng 8000 (tự build `app/web/dist` nếu chưa có), dùng `caffeinate` để Mac không ngủ khi server còn chạy, và in ra địa chỉ cho điện thoại.

```bash
cd app/mobile && npx expo start --lan
```

- **Web:** `http://localhost:8000` (máy khác trong mạng: `http://Tus-MacBook-Air.local:8000`).
- **iPhone (Expo Go):** quét QR của Metro. Địa chỉ server mặc định của app là `http://Tus-MacBook-Air.local:8000` (`extra.apiUrl` trong `app.json`); nếu trước đó đã lưu địa chỉ khác (vd PC) thì đổi trong **Cài đặt**. Lần đầu macOS có thể hỏi cho phép Python/Node nhận kết nối mạng → **Cho phép**.
- **Tài khoản** nằm trong `app/server/data/dermacheck.db` của máy đang chạy server — tài khoản tạo trên PC không có trên Mac (chép file này từ PC nếu cần giữ).
- Gập máy thì Mac vẫn ngủ và server ngừng; đổi Wi-Fi thì IP đổi nhưng tên `.local` giữ nguyên.

## 1. Server suy luận (FastAPI)

Cần Python ≥ 3.10 với `torch`, `timm` (xem `server/requirements.txt`). Chạy từ thư mục `capstone-1/`:

```bash
pip install -r app/server/requirements.txt
```

```bash
uvicorn app.server.main:app --host 0.0.0.0 --port 8000      # nạp bản "production" trong models/registry.json
```

| Biến môi trường | Mặc định | Ý nghĩa |
|---|---|---|
| `MODEL_VERSION` | bản `production` trong sổ | Chạy một phiên bản khác trong `models/registry.json` (mục 4) |
| `MODEL_CKPT` | — | Bỏ qua sổ đăng ký, nạp thẳng một `best.pt` để thử (phiên bản ghi là `custom:<run>`) |
| `VERIFY_CHECKSUM` | `1` | So SHA-256 của checkpoint với sổ; lệch → không khởi động |
| `ADMIN_USERS` | (trống) | Tên đăng nhập được xem `/api/monitoring`, cách nhau dấu phẩy |
| `MODEL_EVAL` | `reports/results_fitz3/<run>.json` | Kết quả đánh giá (độ chính xác theo tông da, DDI/PAD) hiển thị trong app |
| `DEVICE` | `auto` | `cuda` / `mps` / `cpu` |
| `CONF_THRESHOLD` | `0.6` | Dưới ngưỡng này → cảnh báo "không chắc chắn" |
| `MAX_UPLOAD_MB` | `10` | Giới hạn dung lượng ảnh |
| `ACCOUNTS_DB` | `app/server/data/dermacheck.db` | SQLite chứa tài khoản + lịch sử (thư mục `data/` không commit) |

API: `GET /api/health`, `GET /api/model`, `GET /api/models` (sổ đăng ký), `POST /api/predict` (multipart `file`, query `gradcam`, `tta`; kết quả có `model_version`), `GET /api/monitoring` (chỉ `ADMIN_USERS`). Tài liệu tương tác: `http://localhost:8000/docs`.

**Tài khoản và lịch sử theo người dùng** (`server/accounts.py`, SQLite + thư viện chuẩn):

| Method | Endpoint | Ghi chú |
|---|---|---|
| POST | `/api/auth/register` | `{username, password, display_name?}` → `{token, user}`. Tên 3–32 ký tự `[a-z0-9._]`, mật khẩu ≥ 6 |
| POST | `/api/auth/login` | `{username, password}` → `{token, user}` |
| POST | `/api/auth/logout` | huỷ token |
| GET | `/api/auth/me` | người dùng hiện tại |
| GET / DELETE | `/api/history` | danh sách (tóm tắt + ảnh thu nhỏ) / xoá hết |
| GET / DELETE | `/api/history/{id}` | kết quả đầy đủ (kèm Grad-CAM) / xoá một mục |

Gửi token bằng header `Authorization: Bearer <token>`. `/api/predict` vẫn dùng được khi chưa đăng nhập (bản web); có token thì kết quả được lưu vào lịch sử người đó và trả kèm `history.id`. Mật khẩu băm PBKDF2-SHA256 (200 000 vòng, salt riêng); DB chỉ lưu SHA-256 của token; phiên hết hạn sau 30 ngày; tối đa 200 kết quả / người. **Chạy qua HTTP trong mạng nội bộ nên mật khẩu đi dạng rõ — triển khai thật phải dùng HTTPS.**

Kiểm thử end-to-end (tự tạo 2 người dùng ngẫu nhiên): `python scripts/test_accounts_api.py --base http://localhost:8000 --image <ảnh.jpg>`.

## 2. Web

```bash
npm --prefix app/web install
```

```bash
npm --prefix app/web run dev
```

Mở `http://localhost:5173` (dev proxy `/api` → `localhost:8000`; đổi bằng `API_TARGET`). Web có cùng chức năng và thiết kế với mobile: đăng nhập, màn chính Lịch sử, kiểm tra ảnh (lưu vào lịch sử), xem lại / xoá kết quả, Về mô hình, Tài khoản, Hướng dẫn chụp ảnh — điều hướng bằng `#/`, `#/check`, `#/result/<id>`, `#/about`, `#/account`, `#/guide`. Dùng chung tài khoản và lịch sử với app mobile. Bản build (`npm --prefix app/web run build`) được server phục vụ luôn tại `http://<server>:8000/`.

## 3. Mobile (Expo)

Màn **Đăng nhập** tối giản (logo + ô nhập; liên kết nhỏ để tạo tài khoản; token lưu trong Keychain/Keystore qua `expo-secure-store`). Sau khi đăng nhập, **màn chính là Lịch sử** (lưu **trên máy chủ theo tài khoản**, nhóm theo ngày, kéo để tải lại) với nút nổi **Kiểm tra vùng da** → bảng chọn *Chụp ảnh* / *Chọn từ thư viện* → màn **Phân tích ảnh** tự gửi ảnh và hiện phiếu kết quả (đã lưu vào lịch sử). Tab thứ hai: **Về mô hình**. **Hướng dẫn chụp ảnh** tự mở lần đầu; **Cài đặt** (ảnh đại diện góc phải) có tài khoản, đăng xuất, địa chỉ server — mở được cả khi chưa đăng nhập.

Thiết kế (luận văn §3.6): mô phỏng *sổ khám bệnh* — bìa xanh, trang xanh xám, chữ xanh than; mỗi lần kiểm tra là một trang có số; kết quả là một phiếu với các dòng trường in sẵn và con dấu mức nguy cơ. Token ở `src/theme.ts`, các thành phần sổ (dòng trường, con dấu, khung ảnh, logo) ở `src/components/booklet.tsx`.

```
mobile/src/
├── app/                 # route (Expo Router)
│   ├── _layout.tsx      # Stack.Protected: đã đăng nhập → (tabs), result, guide; chưa → login; settings luôn mở được
│   ├── login.tsx
│   ├── (tabs)/          # index (Lịch sử — màn chính) · about
│   ├── analyze.tsx      # phân tích ảnh vừa chụp/chọn
│   ├── result/[id].tsx  # xem lại một kết quả đã lưu
│   ├── guide.tsx
│   └── settings.tsx
├── components/          # Screen (khung màn hình, Section, Button, Field, Notice), booklet (FieldRow, Stamp, PhotoPlate, BrandMark), CaptureSheet, ResultCard
├── capture.ts           # lấy ảnh camera/thư viện, cắt vuông, thu nhỏ ≤ 1280 px
├── store.tsx            # địa chỉ server, kết nối, phiên đăng nhập, lịch sử (từ server)
├── api.ts               # gọi /api/model, /api/predict, /api/auth/*, /api/history
└── theme.ts
```

```bash
cd app/mobile && npm install
```

### 3a. Chạy nhanh trên điện thoại thật bằng Expo Go

1. Cài **Expo Go** (App Store / Google Play). Điện thoại, máy Mac và server phải **cùng một mạng Wi-Fi/LAN**.
2. Trên Mac:

   ```bash
   cd app/mobile && npx expo start
   ```

   Quét QR (iPhone: bằng app Camera; Android: trong Expo Go).
3. Trong app mở **Cài đặt** → nhập địa chỉ server → **Lưu và kiểm tra kết nối** → chấm xanh "Đã kết nối · convnext_tiny · cuda".
   - Server trên PC (GPU): `http://<IP của PC>:8000` — xem IP bằng `hostname -I` trên PC. Android thường **không** phân giải được tên `.local`, nên dùng IP.
   - Server trên Mac: `http://<IP của Mac>:8000` — xem bằng `ipconfig getifaddr en0`.
   - Máy ảo Android: `http://10.0.2.2:8000`; iOS Simulator: `http://localhost:8000`.

Nếu QR không kết nối được (mạng chặn thiết bị nói chuyện với nhau, Wi-Fi khách…), dùng `npx expo start --tunnel`. Lưu ý tunnel chỉ chuyển tiếp Metro; điện thoại vẫn phải tới được **server suy luận** qua mạng nội bộ.

Thử trên trình duyệt: `npx expo start --web` (mặc định gọi `http://localhost:8000`).

**iPhone:** lần đầu mở, Expo Go hỏi quyền *Mạng cục bộ* → chọn **Cho phép** (từ chối thì không tới được Metro lẫn server; bật lại ở Cài đặt › Quyền riêng tư › Mạng cục bộ). iPhone phân giải được `.local`, nên dùng `http://Tus-MacBook-Air.local:8000` (server trên Mac) hoặc `http://tuld.local:8000` (server trên PC).

### 3a'. iOS Simulator trên macOS

Cần **Xcode đầy đủ** (Command Line Tools không có Simulator). Cài Xcode từ App Store (~15 GB sau khi cài, cộng ~8 GB runtime iOS), rồi:

```bash
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
```

```bash
sudo xcodebuild -license accept && xcodebuild -runFirstLaunch
```

```bash
xcodebuild -downloadPlatform iOS
```

Sau đó `cd app/mobile && npx expo start` rồi bấm **`i`**: Expo CLI tự mở Simulator, tự cài Expo Go vào đó và nạp app (không cần CocoaPods hay build native). Simulator dùng chung mạng với Mac: server trên Mac → `http://localhost:8000`; server trên PC → `http://tuld.local:8000`.

- Simulator **không có camera** → dùng "Chọn từ thư viện". Thêm ảnh vào Photos của Simulator bằng cách kéo-thả file ảnh vào cửa sổ Simulator, hoặc `xcrun simctl addmedia booted <ảnh.jpg>`.
- Build native thật (không qua Expo Go): `npx expo run:ios` (cần thêm CocoaPods: `brew install cocoapods`).

### 3b. File APK cài trực tiếp (Android, EAS Build)

`eas.json` có sẵn profile `preview` → xuất **APK** (cài trực tiếp, không qua Play Store). Build chạy trên máy chủ của Expo, cần tài khoản Expo miễn phí — **tự đăng nhập**, không ghi mật khẩu/token vào repo.

```bash
cd app/mobile && npx eas-cli login
```

```bash
cd app/mobile && npx eas-cli init
```

```bash
cd app/mobile && npx eas-cli build -p android --profile preview
```

`eas init` ghi `extra.eas.projectId` vào `app.json` (commit lại). Khi build xong (~10–20 phút), EAS in đường link + QR để tải APK; mở trên điện thoại Android → cho phép "Cài ứng dụng không rõ nguồn gốc" → cài. Địa chỉ server mặc định của bản build lấy từ `extra.apiUrl` trong `app.json`; đổi trong **Cài đặt** nếu cần.

- App gọi server bằng `http://` (không TLS) trong mạng nội bộ: `expo-build-properties` bật `usesCleartextTraffic` cho Android, `NSAllowsLocalNetworking` cho iOS. Triển khai thật phải dùng HTTPS.
- iOS (iPhone thật, không cần tài khoản trả phí): cài Xcode, rồi `bash app/mobile/build_ipa.sh` → `app/mobile/build/DermaCheck.ipa` (bản Release chưa ký, nhúng sẵn JS — không cần Metro). Chép file sang iPhone (AirDrop → Files) và cài bằng **SideStore** (My Apps → +); SideStore ký bằng Apple ID miễn phí, hết hạn sau 7 ngày → bật VPN của SideStore rồi **Refresh All**. iPhone cần bật Developer Mode, và khi mở app lần đầu chọn **Allow** cho quyền Local Network.

### 3c. Chạy server trên PC (GPU) cho điện thoại gọi tới

```bash
ssh tuld@tuld.local 'cd ~/skin-pt && MODEL_CKPT=runs/fitz3_convnext_tiny/best.pt nohup setsid ~/capstone/.venv/bin/uvicorn app.server.main:app --host 0.0.0.0 --port 8000 </dev/null >logs/server.log 2>&1 &'
```

Kiểm tra: `curl http://<IP của PC>:8000/api/health` → `{"status":"ok","device":"cuda"}`. Dừng server (dấu `[u]` để `pkill` không tự khớp chính lệnh ssh):

```bash
ssh tuld@tuld.local 'pkill -f "[u]vicorn app.server.main"'
```

## 4. Quản lý phiên bản model (MLOps)

Sổ đăng ký `models/registry.json` (có trong git) ghi mỗi phiên bản: run gốc, đường dẫn + **SHA-256** checkpoint, kiến trúc, chỉ số test và DDI/PAD, **phân phối tham chiếu** (dự đoán trên tập test — mốc để đo drift). Server nạp bản `production`, kiểm tra SHA-256, gắn `model_version` vào mọi kết quả (lưu cả trong lịch sử, hiện trên phiếu kết quả và mục "Về mô hình").

```bash
python scripts/model_registry.py list
```

```bash
python scripts/model_registry.py register <run> --version <tên> --notes "..."   # thêm phiên bản (stage staging)
python scripts/model_registry.py promote <tên>                                  # → production, rồi khởi động lại server
python scripts/model_registry.py verify                                         # so SHA-256 với file trên đĩa
```

**Theo dõi model khi vận hành:** mỗi lần dự đoán ghi một dòng vào bảng `predictions` (không lưu ảnh, không lưu người dùng). Drift = PSI giữa tỉ lệ các nhóm được dự đoán và tỉ lệ trên tập test (< 0,1 ổn định · 0,1–0,25 theo dõi · > 0,25 cảnh báo), kèm tỉ lệ "không chắc chắn" và độ tin cậy trung bình; cần ≥ 30 lượt mới kết luận. Không có nhãn thật khi vận hành → chỉ đo được drift đầu ra, không đo được accuracy.

```bash
python scripts/monitor_report.py --days 30
```

hoặc `GET /api/monitoring` với tài khoản trong `ADMIN_USERS`. Kiểm thử: `python scripts/test_mlops_api.py --base http://localhost:8000 --image <ảnh> --admin <tên>` (19 ca; cần server chạy với DB mới và `ADMIN_USERS=<tên>`).

## 5. Docker Compose (đóng gói)

```bash
docker compose up -d --build
```

(hoặc `podman compose up -d --build` — đã kiểm thử với Podman 5.8: `podman machine start` trước). Web + API ở `http://localhost:8000`.

- Image `dermacheck-api` (≈ 1,1 GB): bước 1 build web bằng Node 22, bước 2 Python 3.13 + PyTorch **CPU**; chạy bằng user thường, có health check.
- Trọng số **không** nằm trong image: `runs/` và `models/` được mount chỉ đọc → `promote` rồi `docker compose restart api`, không cần build lại. SQLite ở volume `dermacheck-data` (giữ qua khởi động lại).
- Docker trên Mac không dùng được GPU Apple → chậm hơn (~0,21 s / ảnh, ~0,62 s kèm Grad-CAM). Cần nhanh thì dùng `bash app/run_server_mac.sh` (MPS).
- Biến: `PORT`, `MODEL_VERSION`, `ADMIN_USERS`, `CORS_ORIGINS` (vd `ADMIN_USERS=tule docker compose up -d`).

## 6. MLflow (theo dõi các lần train)

Các run trong `runs/` được đưa vào MLflow (tham số, đường cong từng epoch, kết quả test + DDI/PAD + công bằng, file cấu hình/log) và sổ đăng ký được chép sang MLflow Model Registry (alias `production`). Dữ liệu MLflow ở `mlops/` (không commit — sinh lại được).

```bash
docker compose --profile mlops up -d mlflow
```

(hoặc không cần Docker: `bash scripts/mlflow_server.sh`, cài lần đầu `python -m venv .venv-mlflow && .venv-mlflow/bin/pip install mlflow==3.17.2 pandas`). Sau đó:

```bash
.venv-mlflow/bin/python scripts/log_runs_mlflow.py --tracking-uri http://localhost:5001
```

Mở `http://localhost:5001` → tab **Model training** → experiment `dermacheck-fitz17kc-3class`. Chạy lại an toàn (run đã có được bỏ qua).

