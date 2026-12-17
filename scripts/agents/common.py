"""Shared helpers for training Poosha's expert agents (docs/agent-experts-plan.md).

Datasets and weights live outside git in ~/PooshaModels. Each trained agent is written to ~/PooshaModels/agents/<id>/ with:
  model.pt (or adapter), labels.json, card.json (version, data, licence class, test results, size, measured speed).
Cards marked licence "research" were trained on research-only data: prototypes, never shipped in a release build.
"""
import json, os, time
from pathlib import Path

ROOT = Path(os.environ.get("POOSHA_MODELS", Path.home() / "PooshaModels"))
DATA = ROOT / "datasets"
WEIGHTS = ROOT / "weights"
AGENTS = ROOT / "agents"

# Poosha's own vocabularies (packages/core/src/index.ts). Agents answer in these keys, never free text.
CATEGORIES = ["top", "bottom", "dress", "layer", "shoes", "bag", "accessory", "jewelry", "not_clothing"]
COLORS = ["black", "white", "cream", "beige", "grey", "navy", "brown", "denim", "olive", "burgundy", "red", "pink",
          "green", "blue", "yellow", "orange", "purple"]
SEASONS = ["spring", "summer", "autumn", "winter"]
STYLES = ["casual", "sport", "formal", "ethnic"]


def device():
    import torch
    return "mps" if torch.backends.mps.is_available() else "cpu"


def write_card(agent_id: str, **card):
    out = AGENTS / agent_id
    out.mkdir(parents=True, exist_ok=True)
    card = {"id": agent_id, "trained": time.strftime("%Y-%m-%d %H:%M"), **card}
    (out / "card.json").write_text(json.dumps(card, ensure_ascii=False, indent=2))
    return out


def log(msg: str):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def thumb(im):
    """A3's input: pad to 3:4 on white and shrink to 60x80, the size of the Fashion Product Images thumbnails it first
    learned from. Training, the laptop service and the phone all use this, so a sharp phone photo looks like training."""
    from PIL import Image
    w, h = im.size
    W, H = (w, round(w * 4 / 3)) if h < w * 4 / 3 else (round(h * 3 / 4), h)
    pad = Image.new("RGB", (W, H), (255, 255, 255)); pad.paste(im, ((W - w) // 2, (H - h) // 2))
    return pad.resize((60, 80), Image.BICUBIC)
