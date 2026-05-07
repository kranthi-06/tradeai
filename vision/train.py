import argparse
import shutil

from paths import (
    BASE_MODEL,
    CANONICAL_BEST_WEIGHTS,
    CANONICAL_LAST_WEIGHTS,
    DATASET_YAML,
    MODELS_DIR,
    RUNS_DIR,
    TRAINED_BEST_WEIGHTS,
    TRAINED_LAST_WEIGHTS,
)


def parse_args():
    parser = argparse.ArgumentParser(description="Train NeuroTrade candlestick YOLOv8 detector")
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--device", default="cpu", help="cpu, 0, 0,1, etc.")
    parser.add_argument("--workers", type=int, default=0, help="Use 0 on Windows for fewer dataloader issues.")
    parser.add_argument("--base-model", default=str(BASE_MODEL), help="Base YOLO model path.")
    return parser.parse_args()


def main():
    args = parse_args()

    if not DATASET_YAML.exists():
        raise FileNotFoundError(f"Dataset config not found: {DATASET_YAML}")
    if not BASE_MODEL.exists() and args.base_model == str(BASE_MODEL):
        raise FileNotFoundError(f"Base model not found: {BASE_MODEL}")

    from ultralytics import YOLO

    print("Starting NeuroTrade AI candlestick detector training")
    print(f"Dataset: {DATASET_YAML}")
    print(f"Base model: {args.base_model}")
    print(f"Output run: {RUNS_DIR / 'candlestick_model'}")

    model = YOLO(args.base_model)
    results = model.train(
        data=str(DATASET_YAML),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        name="candlestick_model",
        project=str(RUNS_DIR),
        exist_ok=True,
        device=args.device,
        workers=args.workers,
    )

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    if TRAINED_BEST_WEIGHTS.exists():
        shutil.copy2(TRAINED_BEST_WEIGHTS, CANONICAL_BEST_WEIGHTS)
        print(f"Placed best weights: {CANONICAL_BEST_WEIGHTS}")
    if TRAINED_LAST_WEIGHTS.exists():
        shutil.copy2(TRAINED_LAST_WEIGHTS, CANONICAL_LAST_WEIGHTS)
        print(f"Placed last weights: {CANONICAL_LAST_WEIGHTS}")

    print("Training complete")
    print(f"Ultralytics run dir: {results.save_dir}")


if __name__ == "__main__":
    main()
