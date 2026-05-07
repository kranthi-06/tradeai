import argparse

import cv2
from ultralytics import YOLO

from paths import best_available_weights


def detect_image(image_path, model_path=None, output_path="output.jpg", show=False):
    weights = model_path or best_available_weights(require_custom=True)
    if weights is None:
        raise FileNotFoundError("No trained candlestick weights found. Run vision/train.py first.")

    print(f"Loading model from {weights}...")
    model = YOLO(str(weights))

    print(f"Running inference on {image_path}...")
    results = model(image_path)
    annotated_frame = results[0].plot()

    cv2.imwrite(output_path, annotated_frame)
    print(f"Saved annotated image to {output_path}")

    if show:
        cv2.imshow("YOLOv8 Candlestick Detection", annotated_frame)
        cv2.waitKey(0)
        cv2.destroyAllWindows()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run YOLOv8 inference on a single chart image")
    parser.add_argument("--source", required=True, help="Path to input image")
    parser.add_argument("--weights", help="Optional path to model weights")
    parser.add_argument("--output", default="output.jpg", help="Path to save output image")
    parser.add_argument("--show", action="store_true", help="Open an OpenCV preview window after saving.")
    args = parser.parse_args()
    detect_image(args.source, args.weights, args.output, args.show)
