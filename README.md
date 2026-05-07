# NeuroTrade AI

Real-time AI trading vision assistant with a React market dashboard, Vercel-ready web deployment, Electron floating overlay, and FastAPI chart-vision backend.

## What Is Implemented

- React institutional trading dashboard with signal, technical, sentiment, opportunity, risk, alerts, backtesting, and chart-vision workspaces.
- Electron transparent always-on-top floating overlay at `/?overlay=1`.
- FastAPI backend with REST and WebSocket signal streaming.
- Universal chart vision service for screen/screenshot analysis with OpenCV/YOLOv8-ready hooks and deterministic fallback telemetry.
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
- Install command: `npm install`

Optional Vercel environment variables:

```text
VITE_API_URL=https://your-fastapi-backend.example.com
VITE_WS_URL=wss://your-fastapi-backend.example.com
VITE_ENABLE_DEMO_FALLBACK=true
```

If `VITE_API_URL` and `VITE_WS_URL` are not configured, the hosted website still
runs with browser demo telemetry. Real desktop screen reading, YOLO inference,
screenshot upload analysis, and the always-on-top floating overlay require the
FastAPI backend plus Electron desktop bridge to run outside Vercel.

## Desktop Overlay

Start Vite first, then launch Electron. The desktop bridge opens the main
dashboard; clicking **START LIVE AI SCREEN READER** opens the draggable
always-on-top overlay and starts the FastAPI vision reader.

```powershell
& 'C:\Program Files\nodejs\npm.cmd' run desktop:dev
```

For a built renderer:

```powershell
& 'C:\Program Files\nodejs\npm.cmd' run desktop:prod
```

## Key Backend Endpoints

- `GET /api/v1/status`
- `POST /api/v1/vision/start`
- `POST /api/v1/vision/stop`
- `GET /api/v1/vision/snapshot`
- `POST /api/v1/vision/analyze-upload`
- `GET /api/v1/market/opportunities`
- `GET /api/v1/signals/generate/{symbol}`
- `WS /ws/signals`
- `WS /ws/vision`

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

The backend runs without trained weights by using heuristic/simulated telemetry, then automatically uses YOLO detections once the canonical model exists.
