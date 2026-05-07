from pathlib import Path

VISION_ROOT = Path(__file__).resolve().parent
REPO_ROOT = VISION_ROOT.parent

DATASET_DIR = VISION_ROOT / "yolov8_dataset"
DATASET_YAML = DATASET_DIR / "data.yaml"

RUNS_DIR = VISION_ROOT / "runs" / "detect"
TRAIN_RUN_DIR = RUNS_DIR / "candlestick_model"
TRAINED_BEST_WEIGHTS = TRAIN_RUN_DIR / "weights" / "best.pt"
TRAINED_LAST_WEIGHTS = TRAIN_RUN_DIR / "weights" / "last.pt"

LEGACY_TRAINED_BEST_WEIGHTS = VISION_ROOT / "runs" / "detect" / "runs" / "detect" / "candlestick_model" / "weights" / "best.pt"
LEGACY_TRAINED_LAST_WEIGHTS = VISION_ROOT / "runs" / "detect" / "runs" / "detect" / "candlestick_model" / "weights" / "last.pt"

MODELS_DIR = VISION_ROOT / "models"
CANONICAL_BEST_WEIGHTS = MODELS_DIR / "candlestick_yolov8_best.pt"
CANONICAL_LAST_WEIGHTS = MODELS_DIR / "candlestick_yolov8_last.pt"
BASE_MODEL = VISION_ROOT / "yolov8n.pt"


def best_available_weights(require_custom=True):
    candidates = [
        CANONICAL_BEST_WEIGHTS,
        TRAINED_BEST_WEIGHTS,
        LEGACY_TRAINED_BEST_WEIGHTS,
        CANONICAL_LAST_WEIGHTS,
        TRAINED_LAST_WEIGHTS,
        LEGACY_TRAINED_LAST_WEIGHTS,
    ]
    if not require_custom:
        candidates.append(BASE_MODEL)

    for path in candidates:
        if path.exists() and path.stat().st_size > 0:
            return path
    return None
