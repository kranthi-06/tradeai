import argparse
import shutil
from pathlib import Path

from paths import CANONICAL_BEST_WEIGHTS, CANONICAL_LAST_WEIGHTS, MODELS_DIR, best_available_weights


def parse_args():
    parser = argparse.ArgumentParser(description="Place a trained NeuroTrade YOLO .pt file in the canonical model path")
    parser.add_argument("--source", help="Explicit .pt file to place as the canonical best model.")
    parser.add_argument("--last", action="store_true", help="Place the file as canonical last weights instead of best weights.")
    return parser.parse_args()


def main():
    args = parse_args()
    source = Path(args.source).resolve() if args.source else best_available_weights(require_custom=True)
    target = CANONICAL_LAST_WEIGHTS if args.last else CANONICAL_BEST_WEIGHTS

    if source is None or not source.exists():
        raise FileNotFoundError(
            "No trained candlestick .pt file found. Train first with: "
            "python vision/train.py --epochs 30 --device cpu"
        )

    if source.name == "yolov8n.pt":
        raise ValueError("Refusing to place the base COCO yolov8n.pt as a candlestick detector.")

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)
    print(f"Placed model: {source} -> {target}")


if __name__ == "__main__":
    main()
