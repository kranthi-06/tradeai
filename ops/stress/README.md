# Runtime Stress Validation

These scripts validate stability, not model quality.

Run the desktop app/overlay first, then run stress from the repo root:

```powershell
backend\venv\Scripts\python.exe ops\stress\runtime_stress.py --scenario smoke --duration-min 1
backend\venv\Scripts\python.exe ops\stress\runtime_stress.py --scenario rapid-switch --duration-min 20 --ws-clients 4
backend\venv\Scripts\python.exe ops\stress\runtime_stress.py --scenario low-end --duration-min 30 --ws-clients 2
backend\venv\Scripts\python.exe ops\stress\runtime_stress.py --scenario volatility --duration-min 30 --ws-clients 8 --ws-ping-hz 5
backend\venv\Scripts\python.exe ops\stress\runtime_stress.py --scenario endurance --duration-min 120 --sample-sec 10
backend\venv\Scripts\python.exe ops\stress\runtime_stress.py --scenario endurance --duration-min 240 --sample-sec 10
backend\venv\Scripts\python.exe ops\stress\runtime_stress.py --scenario endurance --duration-min 360 --sample-sec 10
```

Each run writes JSONL samples and a Markdown summary in `ops/stress/runs`.
The summary includes capture FPS, processing/OCR/YOLO latency, WebSocket drops,
backend process memory, backend CPU time deltas, skipped/dropped frames, and
inference recovery timeouts.

Manual hardware matrix:

- Multi-monitor: move active chart across monitors 1, 2, 3 while `rapid-switch` runs.
- Integrated GPU: run `low-end` with Production Overlay enabled and verify stable input.
- Low memory: run browser, Electron, and backend together during a 2h endurance pass.
- Noisy session: switch symbols/tabs rapidly while `volatility` runs.
- Browser plus Electron: keep dashboard open in a browser and native overlay open together.

Fail the build candidate if any run shows sustained backend downtime, increasing WebSocket drops, runaway memory counters, FPS collapse, or processing p95 above the hardware target.
