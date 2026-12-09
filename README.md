# DermaCheck — 3. Application

Part 3 of 3 of the thesis *Building a Cross-Platform Application for Dermatological Disease Diagnosis
Using Machine Learning and Deep Learning on Images* (Lê Đình Tú, FPT University, 2026). It contains the
complete, ready-to-run system: an inference server, a web application and a mobile application, with the
production model: **1 Data** · **2 Model** · **3 Application** (this package).

Repositories: [DermaCheck-Data](https://github.com/tuld1911/DermaCheck-Data) · [DermaCheck-Model](https://github.com/tuld1911/DermaCheck-Model) · [DermaCheck-Application](https://github.com/tuld1911/DermaCheck-Application)

> Research prototype for decision support and education. It is **not** a medical device and does not give a
> diagnosis.

## Content

```
app/server/             FastAPI inference server: prediction + TTA, Grad-CAM, risk level, warnings, accounts and
                        per-user history (SQLite), model registry, drift monitoring
app/web/dist/           pre-built web application (served by the server at /); app/web/ = its source
app/mobile/             Expo / React Native mobile application (source); build/DermaCheck.ipa = iOS package
models/registry.json    model registry (production version + SHA-256)
runs/fitz3_convnext_tiny/best.pt   production model: ConvNeXt-Tiny, Fitzpatrick17k-C, accuracy 0.837, macro-F1 0.746
reports/results_fitz3/  evaluation results shown in the "About the model" page
demo_images/            7 test images for trying the application (see demo_images/README.md)
docker-compose.yml      container packaging (CPU)
scripts/                model_registry.py, monitor_report.py, API test suites
```

**Not in this repository** (GitHub limits files to 100 MB): the model weights
`runs/fitz3_convnext_tiny/best.pt` (111 MB) and the iOS package `app/mobile/build/DermaCheck.ipa` are
distributed with the application package on Google Drive. Put `best.pt` at that path before starting the
server; the server checks its SHA-256 against `models/registry.json`.

## Run the server and the web application

Python 3.11:

```bash
python -m venv .venv && source .venv/bin/activate
pip install torch torchvision                 # CPU, CUDA or Apple-silicon build
pip install -r app/server/requirements.txt
uvicorn app.server.main:app --host 0.0.0.0 --port 8000
```

Open `http://localhost:8000`, create an account and analyse an image from `demo_images/`. The server picks
the device automatically (CUDA, Apple MPS or CPU) and refuses to start if the checkpoint's SHA-256 does not
match the registry. On a Mac, `bash app/run_server_mac.sh` does the same and prints the address for phones.

With Docker (CPU only):

```bash
docker compose up -d --build                  # or: podman compose up -d --build → http://localhost:8000
```

Useful environment variables: `PORT`, `DEVICE` (auto / cuda / mps / cpu), `ACCOUNTS_DB` (SQLite file),
`ADMIN_USERS` (accounts allowed to read `/api/monitoring`).

## Mobile application

The phone must be on the same network as the server.

- **Expo Go (iOS / Android):** `cd app/mobile && npm install && npx expo start --lan`, then scan the QR code.
- **iPhone, native:** install `app/mobile/build/DermaCheck.ipa` with SideStore (signed with your own Apple ID).

Enter the server address (`http://<computer name or IP>:8000`) in the app's settings screen. Details are in
`app/README.md` (Vietnamese).

## Tools and tests

```bash
pip install pandas                            # needed by model_registry.py
python scripts/model_registry.py list         # registered versions; "verify" checks the SHA-256
python scripts/monitor_report.py              # drift report from the prediction log
python scripts/test_accounts_api.py --base http://localhost:8000 --image demo_images/01_ac_tinh_u_hac_to.png
```

`scripts/test_mlops_api.py` needs a server started with a fresh `ACCOUNTS_DB` and `ADMIN_USERS`; see its
docstring. Only the production checkpoint is included, so the archived versions listed in the registry
cannot be served from this package.
