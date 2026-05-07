import argparse
import time

import cv2
import mss
import numpy as np
from ultralytics import YOLO

from paths import best_available_weights


def live_detect(model_path=None, monitor_index=1, conf=0.25):
    weights = model_path or best_available_weights(require_custom=True)
    if weights is None:
        raise FileNotFoundError("No trained candlestick weights found. Run vision/train.py first.")

    print(f"Loading YOLOv8 model from {weights}...")
    model = YOLO(str(weights))
    print("Starting live NeuroTrade candlestick detection. Press q to quit.")

    sct = mss.mss()
    monitor_index = min(monitor_index, len(sct.monitors) - 1)
    monitor = sct.monitors[monitor_index]
    last_time = time.time()

    try:
        while True:
            sct_img = sct.grab(monitor)
            frame = np.array(sct_img)
            frame = cv2.cvtColor(frame, cv2.COLOR_BGRA2BGR)

            current_time = time.time()
            fps = 1 / max(current_time - last_time, 0.001)
            last_time = current_time

            results = model.predict(source=frame, save=False, imgsz=640, conf=conf, verbose=False)
            annotated_frame = results[0].plot()
            cv2.putText(
                annotated_frame,
                f"FPS: {fps:.1f}",
                (10, 30),
                cv2.FONT_HERSHEY_SIMPLEX,
                1,
                (0, 255, 0),
                2,
                cv2.LINE_AA,
            )

            cv2.imshow("Live NeuroTrade AI - Candlestick Detection", annotated_frame)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break
    finally:
        cv2.destroyAllWindows()
        print("Live detection stopped.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Live NeuroTrade candlestick screen detector")
    parser.add_argument("--weights", help="Optional path to trained .pt weights")
    parser.add_argument("--monitor", type=int, default=1)
    parser.add_argument("--conf", type=float, default=0.25)
    args = parser.parse_args()
    live_detect(args.weights, args.monitor, args.conf)
