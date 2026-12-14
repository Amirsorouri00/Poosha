#!/bin/sh
# Reproduces the local stylist fine-tune (M6) on an Apple-silicon Mac. Everything stays under $HOME/PooshaModels.
# Synthetic data only (scripts/stylist-data.mjs). Qwen 2.5 3B Instruct is under the Qwen RESEARCH licence:
# research or evaluation only; commercial use needs a licence from Alibaba Cloud (Qwen 2.5 7B is Apache-2.0).
set -e
M="$HOME/PooshaModels"; cd "$(dirname "$0")/.."
node scripts/stylist-data.mjs "$M/train2" 2000 100 60
cd "$M"
[ -d mlx-venv ] || { uv venv -p 3.11 mlx-venv; uv pip install -p mlx-venv/bin/python mlx-lm; }
[ -d weights/qwen2.5-3b ] || uvx --from "huggingface_hub[cli]" hf download Qwen/Qwen2.5-3B-Instruct --local-dir weights/qwen2.5-3b
[ -d weights/qwen2.5-3b-4bit ] || mlx-venv/bin/python -m mlx_lm convert --hf-path weights/qwen2.5-3b --mlx-path weights/qwen2.5-3b-4bit -q --q-bits 4
cat > lora2.yaml <<Y
model: weights/qwen2.5-3b-4bit
train: true
data: train2
fine_tune_type: lora
mask_prompt: true
batch_size: 1
iters: 2000
learning_rate: 1.0e-4
num_layers: 16
max_seq_length: 2048
grad_checkpoint: true
steps_per_report: 50
steps_per_eval: 500
val_batches: 25
save_every: 500
adapter_path: adapters/stylist-3b-v2
seed: 7
Y
mlx-venv/bin/python -m mlx_lm lora -c lora2.yaml
echo "Serve: mlx-venv/bin/python -m mlx_lm server --model weights/qwen2.5-3b-4bit --adapter-path adapters/stylist-3b-v2 --port 8090"
