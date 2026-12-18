"""Export phone agents to ExecuTorch (.pte, XNNPACK CPU backend), which react-native-executorch loads in a development build.

  a3-attributes → a3.pte   input float [1,3,224,224] in [-1,1]   outputs 5 logit tensors (category, colour, season, style, type)
  b3-compat     → b3.pte   inputs feat [1,8,1280], has [1,8], cat [1,8] int64, col [1,8] int64, mask [1,8] bool → logit
  b9-moderation → b9.pte   inputs ids [1,96] int64, mask [1,96] int64 → 2 logits (vocabulary = labels.json "keep")
  b1-router     → b1.pte   inputs ids [1,40] int64, mask [1,40] int64 → intent logits, tag logits
  a1-detector   → a1.pte   input float [1,3,320,320] (letterbox on white, ImageNet mean/std) → peaks [1,7,40,40],
                           box size in input pixels [1,2,40,40], centre offset [1,2,40,40]

Each file lands next to its model as phone.pte, and its size goes into card.json. Fixed shapes: pad on the phone.
Run:  ~/PooshaModels/agents-venv/bin/python -I scripts/agents/export_phone.py [a3 b3 b9 b1 a1]
"""
import json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import torch

from common import AGENTS, log


def lower(model, example, out: Path, int8=False):
    """int8: dynamic 8-bit weights for the linear layers (XNNPACK), about 4x smaller; check the answers after."""
    from executorch.backends.xnnpack.partition.xnnpack_partitioner import XnnpackPartitioner
    from executorch.exir import to_edge_transform_and_lower
    model = model.eval()
    if int8:
        from executorch.backends.xnnpack.quantizer.xnnpack_quantizer import XNNPACKQuantizer, get_symmetric_quantization_config
        from torchao.quantization.pt2e.quantize_pt2e import convert_pt2e, prepare_pt2e
        q = XNNPACKQuantizer().set_global(get_symmetric_quantization_config(is_per_channel=True, is_dynamic=True))
        m = prepare_pt2e(torch.export.export(model, example).module(), q)
        m(*example)
        model = convert_pt2e(m)
    ep = torch.export.export(model, example)
    pte = to_edge_transform_and_lower(ep, partitioner=[XnnpackPartitioner()]).to_executorch()
    out.write_bytes(pte.buffer)
    card = out.parent / "card.json"
    c = json.loads(card.read_text())
    c["phone_pte_mb"] = round(out.stat().st_size / 1e6, 1)
    c["phone_int8"] = int8
    card.write_text(json.dumps(c, ensure_ascii=False, indent=1))
    log(f"{out} {c['phone_pte_mb']} MB")


def a3():
    from train_a3_attributes import Net
    labels = json.loads((AGENTS / "a3-attributes/labels.json").read_text())
    net = Net(len(labels["type"])); net.load_state_dict(torch.load(AGENTS / "a3-attributes/model.pt", map_location="cpu"))
    lower(net, (torch.zeros(1, 3, 224, 224),), AGENTS / "a3-attributes/phone.pte")


def b3():
    from train_b3_compat import Compat
    net = Compat(); net.load_state_dict(torch.load(AGENTS / "b3-compat/model.pt", map_location="cpu"))
    lower(net, (torch.zeros(1, 8, 1280), torch.ones(1, 8), torch.zeros(1, 8, dtype=torch.long), torch.zeros(1, 8, dtype=torch.long),
                torch.ones(1, 8, dtype=torch.bool)), AGENTS / "b3-compat/phone.pte")


def _text(agent, build, n):
    from transformers import AutoModel
    from common import WEIGHTS
    labels = json.loads((AGENTS / f"{agent}/labels.json").read_text())
    enc = AutoModel.from_pretrained(WEIGHTS / "multilingual-e5-small", attn_implementation="eager")
    enc.embeddings.word_embeddings = torch.nn.Embedding(len(labels["keep"]), enc.config.hidden_size)
    net = build(enc, labels); net.load_state_dict(torch.load(AGENTS / f"{agent}/model.pt", map_location="cpu"))
    lower(net, (torch.ones(1, n, dtype=torch.long), torch.ones(1, n, dtype=torch.long)), AGENTS / f"{agent}/phone.pte", int8=True)


def b9():
    from train_b9_moderation import Mod
    _text("b9-moderation", lambda enc, l: Mod(enc), 96)


def b1():
    from train_b1_router import Router
    _text("b1-router", lambda enc, l: Router(enc, len(l["intents"]), len(l["tags"])), 40)


def a1():
    from train_a1_detector import Detector, PhoneDetector, S
    m = Detector(pretrained=False); m.load_state_dict(torch.load(AGENTS / "a1-detector/model.pt", map_location="cpu"))
    lower(PhoneDetector(m.eval()), (torch.zeros(1, 3, S, S),), AGENTS / "a1-detector/phone.pte")


def a4():
    from train_a4_embedder import Student, S
    m = Student(pretrained=False); m.load_state_dict(torch.load(AGENTS / "a4-embedder/model.pt", map_location="cpu"))
    lower(m.eval(), (torch.zeros(1, 3, S, S),), AGENTS / "a4-embedder/phone.pte")


def a2():
    from train_a2_cutout import Cutter, PhoneCutter, S
    m = Cutter(pretrained=False); m.load_state_dict(torch.load(AGENTS / "a2-cutout/model.pt", map_location="cpu"))
    lower(PhoneCutter(m.eval()), (torch.zeros(1, 3, S, S),), AGENTS / "a2-cutout/phone.pte")


if __name__ == "__main__":
    for name in sys.argv[1:] or ["a3", "b3", "b9", "b1"]:
        try:
            globals()[name]()
        except Exception as e:  # keep exporting the others; the agent then stays laptop-only
            log(f"{name} export failed: {type(e).__name__}: {e}")
