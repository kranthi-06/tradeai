# NeuroTrade AI

Real-time AI trading vision assistant with a React market dashboard, Vercel-ready web deployment, Tauri native floating overlay, and FastAPI chart-vision backend.

## Final Product Direction

NeuroTrade AI is now treated as a completed institutional-grade autonomous cognitive trading intelligence platform. Future development should refine the system into a stable, low-latency, production-ready AI trading assistant rather than adding more speculative intelligence layers.

Primary priorities:

- System stability and long-session reliability.
- Low CPU, RAM, GPU, and startup overhead.
- Accurate active-window chart detection and screen reading.
- Reliable OpenCV, YOLO, OCR, and frame-pipeline behavior.
- Smooth realtime WebSocket synchronization.
- Lightweight, always-on-top native overlay performance.
- Conservative AI signal quality with fewer false positives.
- Clear BUY/SELL/HOLD reasoning that avoids signal spam.
- Clean modular architecture with production-safe governance.
- Testing, packaging, deployment readiness, and UX polish.

Future work should focus on refinement, optimization, reliability, validation, and real-world usability. The goal is for the launched app to feel like a professional institutional trading co-pilot: fast, stable, intelligent, trustworthy, and premium.

## What Is Implemented

- React institutional trading dashboard with signal, technical, sentiment, opportunity, risk, alerts, backtesting, and chart-vision workspaces.
- Tauri transparent always-on-top floating overlay at `/?overlay=1`.
- FastAPI backend with REST and WebSocket signal streaming.
- Universal chart vision service for screen/screenshot analysis with OpenCV/YOLOv8 hooks.
- Weighted signal engine using RSI, MACD, candle pattern, volume, trend direction, and sentiment adjustment.
- AI opportunity scanner endpoint shaped for free data sources.

## Run Locally

Use the real Node install on this machine if PATH resolves to the zero-byte stubs in `C:\Windows\system32`.

```powershell
& 'C:\Program Files\nodejs\npm.cmd' install
& 'C:\Program Files\nodejs\npm.cmd' run dev
```

```powershell
cd backend
.\venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

Open:

- Web dashboard: `http://127.0.0.1:3000`
- Overlay renderer: `http://127.0.0.1:3000/?overlay=1`
- Backend docs: `http://127.0.0.1:8000/api/docs`

## Deploy Website To Vercel

This repository is configured for Vercel as a Vite static web app.

```powershell
& 'C:\Program Files\nodejs\npm.cmd' run build
```

Vercel settings:

- Framework: `Vite`
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm ci`

The Vercel deployment is web-only: it builds the React/Vite dashboard and the
lightweight serverless API in `api/index.py`. Native Tauri desktop files are
excluded from the Vercel upload by `.vercelignore` and are built separately with
the desktop commands below.

Optional Vercel environment variables:

```text
VITE_API_URL=https://your-fastapi-backend.example.com
VITE_WS_URL=wss://your-fastapi-backend.example.com
```

If `VITE_API_URL` and `VITE_WS_URL` are not configured, run the backend locally
or through Docker to provide live APIs and real-time WebSockets.

## Desktop Overlay Launcher

The website includes a **Launch AI Overlay** button. After the Windows app is
installed, that button opens `neurotrade://overlay`, focuses the existing HUD if
the app is already running, and starts the local FastAPI + YOLO/OpenCV vision
runtime from the Tauri Rust bridge.

Desktop prerequisites:

- Node.js and npm.
- Rust toolchain with Cargo.
- Tauri system dependencies for the target OS.

Build the installer:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' run package:win
```

Install the generated setup file from `src-tauri/target/release/bundle/`. After
that, users launch the native always-on-top transparent HUD directly from the
website button. No terminal, `npm run`, or extra browser tab is part of the user
flow.

For development only:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' run desktop:dev
```

Desktop environment check:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' run desktop:info
```

Production desktop build:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' run desktop:prod
```

Debug desktop bundle:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' run desktop:debug
```

Native runtime polish:

- Dragging enters a temporary low-cost mode that disables expensive effects and throttles live UI updates while OS-native window movement is active.
- Startup is staged through shell, overlay, backend, vision, and ready phases so the UI can paint before heavy AI work starts.
- The runtime watchdog degrades visual and streaming cost if FPS, memory, websocket, or signal health collapses, then restores after the session stabilizes.

## Key Backend Endpoints

- `GET /api/v1/status`
- `POST /api/v1/vision/start`
- `POST /api/v1/vision/stop`
- `GET /api/v1/vision/snapshot`
- `POST /api/v1/vision/analyze-upload`
- `GET /api/v1/market/opportunities`
- `GET /api/v1/signals/generate/{symbol}`
- `POST /api/v1/backtest/run`
- `GET /api/v1/backtest/history`
- `GET /metrics`
- `WS /ws/signals`
- `WS /ws/vision`

## Production Stack (Docker + Observability)

Create `backend/.env` from `backend/.env.example`, fill all required keys, then:

```powershell
docker compose up --build
```

Development profile (verbose logs):

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

Production-like profile (JSON logs + prod flags):

```powershell
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build
```

Enable observability stack (Prometheus + Grafana):

```powershell
docker compose --profile obs up --build
```

Enable GPU metrics (requires NVIDIA GPU + drivers + Docker GPU support):

```powershell
docker compose --profile obs --profile gpu up --build
```

Services:

- Frontend (Nginx): `http://localhost:3000`
- Backend (FastAPI): `http://localhost:8000`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3001`

Grafana default login:

- Username: `admin`
- Password: `admin`

## Vision Training

The repo includes YOLO-format candlestick data under `vision/yolov8_dataset`.

```powershell
cd vision
python train.py
```

Expected trained weights path:

```text
vision/models/candlestick_yolov8_best.pt
```

If a trained `best.pt` is downloaded into the repo root, place or copy it to
the canonical path above so both the backend and standalone vision scripts load
the same detector.

The trainer also leaves the native Ultralytics artifact at:

```text
vision/runs/detect/candlestick_model/weights/best.pt
```

Vision inference requires OpenCV + YOLOv8 weights. The system does not emit synthetic telemetry.
