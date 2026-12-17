# Poosha expert agents: research and plan

Written 2026-12-17. Companion to [ai-compute-and-agents.md](ai-compute-and-agents.md), which covers GPU sizing.

**The goal:** a set of narrow expert models. Each one takes a defined input and returns a defined output, nothing else. They run in this order of preference:
1. **Phone** for light jobs.
2. **The laptop** (Apple M5, 16 GB) for heavier jobs, reached over Wi-Fi by the agreement ("handshake") already in place.
3. **A rented GPU server** for jobs the laptop can't do; these wait until we have one.

**How the plan is built:**
- Every agent has a rules or laptop fallback, so a weak phone never blocks the user.
- Most "agents" here are **not** chat models. A classifier, detector or embedding model is faster, smaller and more reliable for a fixed input → output job than a generative LLM. An LLM is used only where the output really is free text or a choice that needs reasoning.

Status words used below: **verified** means I read the licence or spec in the source while researching; **reported** means it comes from a secondary source and must be checked before release.

---

## 1. Phones we must support

Share of web traffic in Iran, StatCounter mid-2026 (reported; the figures vary between pages): **Samsung ~46%, Xiaomi ~31%, Apple ~14%, Huawei ~3%.** Most users are on mid- and low-end Android.

| Tier | Typical phones | RAM | What runs well on it |
|---|---|---|---|
| **T1 low** | Galaxy A05/A15, Redmi 12/13C, Redmi Note 12/13 4G (Helio G85/G99, Snapdragon 680) | 3–4 GB | CPU-only models up to ~30 MB, int8, ~50–150 ms each. No on-device LLM. |
| **T2 mid** | Galaxy A35/A55, Redmi Note 13 Pro, iPhone 11–13 | 4–8 GB | Vision models up to ~100 MB with the GPU or Neural Engine. LLMs up to ~0.6B at 4-bit (~400 MB) only for short outputs. |
| **T3 high** | iPhone 14 Pro–17, Galaxy S23+, Xiaomi 13+ | 6–12 GB | 1–1.7B LLM at 4-bit (~1 GB). Larger segmentation models. |

**Rules:**
- Anything marked "phone" must work on **T1** or fall back to the laptop by itself.
- On-device LLMs are an **optional T3 bonus**, never the only path.

**Runtime for the Expo app:**
- **react-native-executorch** (Software Mansion) runs exported PyTorch models on device: LLMs (Llama 3.2 1B/3B, Qwen3, LFM2), classification, segmentation and instance segmentation. It needs **Expo SDK 55+ and a development build; Expo Go is not supported** (verified in its docs). Poosha is on Expo SDK 58, so it fits.
- iOS also has Apple's Vision subject lift (iOS 17+), which we already use for cut-outs. Android needs our own segmentation model.

> **Decision needed:** phone models require moving from **Expo Go to a Poosha development build** on your iPhone (built with Xcode on the laptop) and an APK on Android. The app keeps working in Expo Go, but without the on-device models: those calls fall back to the laptop.

---

## 2. The expert agents

**Columns:** *Where* is the first choice, then the fallback. *Base* is the model we start from; licences are noted because a product release needs commercially usable weights and data.

### A. Seeing clothes (vision, mostly on the phone)

| # | Agent | Input → output | Where | Base model | Training data |
|---|---|---|---|---|---|
| A1 | **Garment detector** (multi-garment photo, video closet scan, inspiration and runway looks) | photo → boxes + 13 categories | Phone T1+ → laptop | **D-FINE-N** (4M parameters) or YOLOX-Nano; both Apache-2.0 (reported). *Not* Ultralytics YOLO, which is AGPL. | **Fashionpedia** (48.8k images, masks + attributes, CC BY 4.0, reported); DeepFashion2 (491k images; licence unclear, likely research-only); ModaNet (CC BY-NC, research only) |
| A2 | **Garment cut-out** (background removal) | photo/crop → mask | iPhone: Apple lift. Android T1+: our model. Worn clothes: laptop SCHP (already built). | **BiRefNet-lite** (MIT, reported), distilled to a ~10 MB student for T1 | Fashionpedia masks; DeepFashion2 masks (prototype only); our own synthetic composites (garment cut-outs pasted on varied backgrounds) |
| A3 | **Attribute reader** ("matching labels": type, colour, pattern, sleeve, length, season, formality) | crop → labels with confidence | Phone T1+ → laptop Qwen2.5-VL | **EfficientNet-Lite0/MobileNetV4** (Apache) with multi-head output | **Fashion Product Images** (44k, with articleType, baseColour, season, usage; licence to check); Fashionpedia attributes (294 fine-grained); iMaterialist Fashion attributes; **user corrections from Poosha** (the redesign already learns category corrections) |
| A4 | **Fashion embedder** (same item, similar item, closet ↔ shop, inspiration → closet, duplicate finder) | crop → 256-d vector | Phone T2+ (T1 small version) → laptop | Teacher: **SigLIP2-B** (Apache-2.0). Student: MobileNetV4 trained on the laptop. MobileCLIP2 is fast but **research-licence only**. | DeepFashion2 consumer-to-shop pairs and DeepFashion In-shop (both research only); Fashion Product Images; Polyvore item images; Poosha shop catalogue (authorised feeds only) |
| A5 | **Video closet scan** | video → unique garments | Phone T2+ (A1 + tracker, keyframes) → laptop | A1 + ByteTrack (MIT) + A4 to drop duplicates | No new data; tuned on our own synthetic closet videos |
| A6 | **Body/pose and person parser** (for try-on and fill) | person photo → parts map | Laptop | SCHP (built; its licence must be checked for commercial use) or Sapiens-0.3B | LIP / ATR (research), CIHP |

### B. Words and decisions (small text models)

| # | Agent | Input → output | Where | Base model | Training data |
|---|---|---|---|---|---|
| B1 | **Intent router** (concierge: which agent handles a request) | Persian/English text → intent + slots (occasion, date, weather, budget, colour) | Phone T1+ (tiny classifier) → laptop LLM | **multilingual-e5-small** or ParsBERT-small classifier, ~30–120 MB int8 | **MASSIVE fa-IR** (Persian intents and slots, CC BY 4.0, reported) + **synthetic Poosha intents**, generated from templates and our rules and checked by hand |
| B2 | **Persian date and event reader** ("wedding Thursday", «سه‌شنبه بعد») | text → Jalali date + event type | Phone (rules + B1 slots) | Rules (`@poosha/core` already has the Persian calendar) + B1 | MASSIVE fa-IR date slots + synthetic |
| B3 | **Outfit compatibility scorer** (core of the stylist: which pieces go together) | set of item vectors + context (occasion, weather) → score | Phone T1+ (small transformer over A4 vectors, ~2–5 MB) → laptop | Train from scratch (an OutfitTransformer-style model) | **Polyvore Outfits** (21,889 outfits; licence unclear); **POG/iFashion** (1.01M outfits; licence unknown); **our 2,000 synthetic Persian closets** from `styleRules` |
| B4 | **Stylist writer** (picks looks and explains them in Persian, with lock, exclude and honest no-match) | closet IDs + request → look IDs + short reason | Laptop: **Qwen 2.5 3B + our LoRA (built)**. Phone T3: Qwen3-0.6B/1.7B LoRA. Server: 7–14B. | Qwen2.5-3B (Research licence, testing only) → **Qwen2.5-7B / Qwen3 (Apache-2.0)** for release | Our synthetic closets (built), plus B3-ranked pairs; the validator rejects invented IDs |
| B5 | **Shop product tagger** | Persian product title + image → category, colour, style tags | Laptop batch (nightly) | ParsBERT/e5 text head + A3 on the image | Modiseh's 229 products (allowed by robots.txt), authorised feeds, Fashion Product Images (English, translated), hand-checked samples |
| B6 | **Shopping search parser** ("a navy linen shirt for summer under 2 million") | text → filters | Phone T1+ (same model as B1) | B1 | Synthetic queries + MASSIVE |
| B7 | **Receipt and SMS reader** | photo/SMS → brand, item, size, price | SMS on phone (rules + B1). Photo receipts: phone OCR → laptop VLM. | **PaddleOCR Arabic PP-OCRv5 mobile** (covers Persian, ~8 MB, Apache-2.0, reported) + Qwen2.5-VL-3B on the laptop | **Synthetic Persian receipts** (rendered from templates with Iranian shop formats); SROIE/CORD for layout only (English/Indonesian) |
| B8 | **Size and fit advisor** | your kept/returned sizes + brand chart → size | Server or laptop (tiny tabular model) | Gradient-boosted trees | **RentTheRunway** (192,544 reviews) and **ModCloth** fit data (UCSD; check licence) |
| B9 | **Text moderation** (comments, profiles) | text → ok / offensive / hate | Phone T1+ (keep the current filter as the first gate) → laptop | ParsBERT-small classifier | **Pars-OFF**, **Persian offensive language corpus (6k X posts)**, **OPSD**, **ParsHate** (10k, public); check each licence |
| B10 | **Onboarding style profiler** | liked/disliked images + quiz → style vector | Phone T1+ | Mean of A4 vectors + small head | FashionStyle14 style labels (research), Polyvore, Poosha likes and dislikes |

### C. Making images (heavy)

| # | Agent | Input → output | Where now | Where later | Base model | Data |
|---|---|---|---|---|---|---|
| C1 | **Hidden-part fill** | cut-out with gaps → completed garment | Laptop SD 1.5 inpainting (built, 20–26 s) | Server SDXL/FLUX-class | SD 1.5 inpaint (CreativeML OpenRAIL-M) | Self-made: mask parts of clean garments from A2 output |
| C2 | **Prettify** (flatten wrinkles, clean light, studio flat-lay) | messy garment photo → clean product photo | Laptop: SD 1.5 img2img at low strength, slow and mediocre | **Server: Qwen-Image-Edit (Apache-2.0, reported; ~20 GB at 4-bit)** + our LoRA | Qwen-Image-Edit | **No public paired data exists.** Build pairs: clean product photos (Fashion Product Images and authorised shops) degraded with synthetic wrinkles, shadows and clutter |
| C3 | **Virtual try-on** | person photo + garments → person wearing them | Laptop CatVTON, testing only (16–25 min; non-commercial) | **Server: FASHN VTON v1.5 (Apache-2.0, 972M parameters, ~6 s on an A100; reported)**. Its default person parser is reported as non-commercial; swap in A6. | FASHN VTON v1.5 | VITON-HD and DressCode (research only) for checking; fine-tune later with consented, licensed photos |
| C4 | **Avatar ("your look on you")** | 1–3 selfies + body info → full-body avatar | Not possible on the laptop | Server: Qwen-Image-Edit + identity adapter, or a try-on base | to choose; InstantID/insightface face models are non-commercial | Consented photos only |
| C5 | **Runway / brand look try-on** | brand look → on your avatar | — | Server (C3 + C4) | — | Authorised brand lookbooks only |
| C6 | **Photo safety check** | image → safe / review | Laptop (built, SD safety checker) | Phone T2+ small NSFW classifier | — | — |

### Summary: where each agent runs

| Runs on | Agents |
|---|---|
| **Phone, all tiers (T1+)** | A1 detector, A2 cut-out (Android student / iOS Apple), A3 attribute reader, B1 intent router, B2 dates, B3 compatibility scorer, B6 search parser, B9 text moderation, B10 style profiler, A4 small embedder |
| **Phone, mid/high only (T2+/T3)** | A4 full embedder, A5 video scan, B4 stylist writer (T3 only, Qwen3-0.6B/1.7B) |
| **Laptop (M5, 16 GB)** | B4 stylist 3B (built), A6 person parser (built), Qwen2.5-VL 3B/7B photo reader (built) as fallback for A3/B7, B5 shop tagger, B7 receipt reader, B8 size advisor, C1 fill (built), C6 safety check (built), the CatVTON prototype |
| **GPU server (when rented)** | C2 Prettify, C3 commercial try-on, C4 avatar, C5 runway try-on, 7–14B stylist for release, re-training the teacher models |

### What can be trained on the laptop

| Can train on the M5 laptop | Too big for the laptop |
|---|---|
| A1 D-FINE-N fine-tune (hours, MPS) | Try-on (C3) training |
| A2 student distilled from BiRefNet-lite | Prettify LoRA on Qwen-Image-Edit (~20B) |
| A3 multi-head classifier | Avatar model (C4) |
| A4 student embedder distilled from SigLIP2 | Full fine-tune of 7B+ models |
| B1/B6/B9 text classifiers | |
| B3 compatibility transformer | |
| B4 LoRA on Qwen 0.6B–3B (already done for 3B) | |
| B8 trees | |
| C1 small SD 1.5 LoRA (slow but possible) | |

---

## 3. Datasets: licences and what we can use

| Dataset | Used for | Licence status | Use in Poosha |
|---|---|---|---|
| Fashionpedia | A1, A2, A3 | CC BY 4.0 (reported via mirrors) | **Product-safe** after confirming the licence |
| Fashion Product Images (Kaggle, Myntra) | A3, A4, B5, C2 pairs | Not stated; images belong to Myntra | Prototype only until confirmed |
| DeepFashion / DeepFashion2 | A1, A2, A4 | DeepFashion is research-only (verified); DeepFashion2 has a gated form, terms unclear | Prototype only |
| ModaNet | A1 | CC BY-NC (verified) | Prototype only |
| Polyvore Outfits | B3 | Unclear; original image links are dead | Prototype only |
| POG / iFashion | B3 | Unknown | Ask before use |
| MASSIVE (fa-IR) | B1, B2, B6 | CC BY 4.0 (reported) | **Product-safe** after confirming |
| Pars-OFF, offensive corpus, OPSD, ParsHate | B9 | Mostly public; check each | Check each |
| RentTheRunway / ModCloth | B8 | Research data on Kaggle; check | Prototype only |
| VITON-HD, DressCode | C3 checks | Research only | Testing only |
| **Our synthetic data** (closets, intents, receipts, degraded/clean pairs, composites) | B1, B3, B4, B7, C2, A2 | Ours | **Product-safe** |
| **Poosha user corrections and likes** | A3, B3, B10 | Only with consent; no photos leave the device without consent | Product-safe with consent |

**Rule for the prototype:** research-only data may be used to train **prototype** agents on the laptop. Those weights are labelled `research` in their model card and are **never shipped in a release build**. Release agents are re-trained on product-safe data only.

---

## 4. One contract for every agent

Every agent, on any device, uses the same envelope. That lets the app switch phone → laptop → server without new code:

```
request:  { agent: "A3.attributes", version, input, locale: "fa"|"en" }
response: { output, confidence 0–1, ms, ranOn: "phone"|"laptop"|"server"|"rules",
            model: "a3-effnet-lite0@0.1 (research)", fallbackFrom?: "phone" }
```

**The router in the app:**
1. Try the phone if the model is downloaded and the device tier allows it.
2. Otherwise try the laptop (`/agents/<id>`).
3. Otherwise rules, labelled as such.

Low confidence (below each agent's threshold) also escalates to the next level.

---

## 5. Quality logs, so we can review agents after you test

- **What each call logs:** agent, model version, where it ran, device tier, **input fingerprint** (a hash, plus image size; no photo), output, confidence, latency, fallback, and **what the user did next**: kept, edited (old → new value), deleted or regenerated.
- **Where the logs live:** on the phone in a small local store, and sent to the laptop API (`POST /agents/log`) when connected. They go into a Postgres table `agent_log` on the laptop only. Real photos are never stored. Logs are tied to an anonymous device ID, not the account name.
- **How we'll review them:** `scripts/agent-report.mjs` prints per-agent accuracy (how often your edits matched the output), latency by tier, fallback rate and the worst cases.

---

## 6. Steps

1. **Research (this document)**: done, pending your review.
2. **Data and base models**: download the approved datasets and base weights (list and sizes in section 7) into `~/PooshaModels/datasets` (outside git).
3. **Train on the laptop, in this order:** A3 attributes → A1 detector → A4 embedder → B1 router → B3 compatibility → B9 moderation → A2 Android cut-out student → B4 Qwen3-0.6B phone stylist. Each gets a held-out test set and a model card with its accuracy.
4. **Export:** ExecuTorch `.pte` files for the phone (int8, XNNPACK for Android, Core ML for iOS); laptop agents are served by the existing API at `/agents/<id>`.
5. **Connect Poosha:** the agent router, the phone model downloader (Wi-Fi only, by tier), the switch to a development build, and logs. Rebuild the Expo app.
6. **Test guide:** one section per agent with what to do in the app, what correct looks like and where to see its log.
7. **Server agents (C2–C5)**: wait for GPU rental; the contract above is ready for them.

---

## 7. Downloads needed before training (need your approval)

| Item | Source | Approx. size | For |
|---|---|---|---|
| Fashionpedia train/val images + annotations | CVDF / fashionpedia.github.io | ~3.5 GB | A1, A2, A3 |
| Fashion Product Images (small, 44k) | Hugging Face mirror `ashraq/fashion-product-images-small` | ~0.6 GB | A3, A4 |
| DeepFashion2 (needs a request form and password) | switchablenorms/DeepFashion2 | ~15 GB | A1, A4 (prototype) |
| Polyvore Outfits | Kaggle mirror | ~7 GB | B3 (prototype) |
| MASSIVE 1.1 (fa-IR only used) | Hugging Face `AmazonScience/massive` | ~0.1 GB | B1, B6 |
| Persian offensive datasets (Pars-OFF, marzimzf corpus, ParsHate) | GitHub / Hugging Face | <0.1 GB | B9 |
| RentTheRunway + ModCloth | Kaggle (UCSD) | ~0.2 GB | B8 |
| D-FINE-N COCO weights | GitHub (Peterande/D-FINE) | ~20 MB | A1 |
| EfficientNet-Lite0 / MobileNetV4 (timm) | Hugging Face timm | ~20–40 MB | A3, A4 |
| SigLIP2-B/16 | Hugging Face google | ~0.8 GB | A4 teacher |
| BiRefNet-lite | Hugging Face ZhengPeng7 | ~180 MB | A2 teacher |
| multilingual-e5-small | Hugging Face intfloat | ~0.5 GB | B1, B6, B9 |
| Qwen3-0.6B (and 1.7B) | Hugging Face Qwen | ~1.2 GB (+3.4 GB) | B4 phone stylist |
| PaddleOCR PP-OCRv5 mobile det + Arabic rec | Hugging Face PaddlePaddle | ~15 MB | B7 |
| Qwen2.5-VL-3B (laptop reader, smaller than the 7B) | Ollama | ~3 GB | A3/B7 fallback |

**Total:** about **35 GB** with DeepFashion2 and Polyvore, or **~12 GB** without them. Free disk space must be checked first.

---

## 8. Not covered or not verified

- Licences marked "reported" were read from secondary sources while researching. Check each LICENSE file before a release.
- No on-device speeds were measured yet. The tier limits above are typical figures for these model sizes, not Poosha measurements; step 3 measures them on your iPhone.
- I found no direct Gemma 3 vs Qwen3 Persian benchmark at 1–2B; B4's phone model will be chosen by our own Persian test (the work-outfit case).
- Iran phone share is web-traffic share, not sales; RAM tiers are my estimate from the common models.

## Sources
- [react-native-executorch](https://github.com/software-mansion/react-native-executorch) · [getting started (Expo SDK 55+, dev build)](https://docs.swmansion.com/react-native-executorch/docs/fundamentals/getting-started) · [model registry](https://docs.swmansion.com/react-native-executorch/docs/utilities/model-registry)
- [StatCounter Iran vendors](https://gs.statcounter.com/vendor-market-share/mobile/iran)
- [Fashionpedia](https://fashionpedia.github.io/home) · [HF card](https://huggingface.co/datasets/detection-datasets/fashionpedia) · [DeepFashion2](https://github.com/switchablenorms/DeepFashion2) · [DeepFashion terms](https://mmlab.ie.cuhk.edu.hk/projects/DeepFashion.html) · [ModaNet](https://github.com/eBay/modanet)
- [Fashion Product Images (HF mirror)](https://huggingface.co/datasets/ashraq/fashion-product-images-small) · [Polyvore dataset](https://www.github.com/xthan/polyvore-dataset)
- [MASSIVE](https://huggingface.co/datasets/AmazonScience/massive)
- [MobileCLIP (research licence)](https://github.com/apple/ml-mobileclip)
- [Commercially usable detectors](https://roboflow.com/blog/best-commercially-usable-object-detection-models) · [Ultralytics licence](https://ultralytics.com/license)
- [RMBG-2.0 (non-commercial)](https://huggingface.co/briaai/rmbg-2.0) · [BiRefNet listing](https://huggingface.co/fastforks/birefnet)
- [FASHN VTON 1.5](https://github.com/fashn-AI/fashn-vton-1.5) · [open-source try-on comparison](https://fashn.ai/blog/comparing-the-top-4-open-source-virtual-try-on-viton-models)
- [Qwen-Image-Edit](https://huggingface.co/Qwen/Qwen-Image-Edit)
- [PaddleOCR Arabic mobile rec](https://mixpeek.com/model/PaddlePaddle/arabic_PP-OCRv3_mobile_rec)
- [Persian offensive corpus](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11192314/) · [ParsHate](https://arxiv.org/pdf/2609.16393) · [OPSD](https://arxiv.org/abs/2404.05540v1)
- [Clothing fit data (Misra et al.)](https://rishabhmisra.github.io/Would-This-Clothing-Product-Fit-Me)
- [Persian LLM benchmark](https://arxiv.org/abs/2510.12807v1)
