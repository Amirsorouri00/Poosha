# Poosha AI: how much GPU we need, and which agents are worth building

Written 2026-12-15. This document answers two questions:
1. How much GPU does Poosha need to run many small agents well?
2. Is a single "AI box" enough?

It also describes the agents worth building so that people do as little as possible and get the most out of the app.

**How to read the numbers.** Figures marked **measured** come from our own runs on the owner's Apple M5 laptop with 16 GB of memory (see README, M2/M3/M6). Every other figure is an **estimate** from typical public results for the same model sizes on NVIDIA cards. Treat estimates as a planning range, not a promise. Before buying anything, benchmark the shortlisted box with the script outline in section 7.

---

## 1. The short answer

| Stage | Daily active users | What it takes (estimate) |
|---|---|---|
| Development and private beta | up to ~300 | **One AI box with 48–128 GB of GPU memory.** All models stay loaded together, and fine-tuning runs overnight. An NVIDIA DGX Spark–class box (128 GB unified memory) or a workstation with one 48–96 GB card both fit. |
| Pilot | ~1,000–3,000 | **One strong box: two 32 GB cards, or one 96 GB card,** plus queues and caching. Try-on and first-time closet import are the bottlenecks, not chat. |
| Growth | ~10,000 | **About 6–8 cards in the RTX 5090 class** (or 3–4 H100s). That means several boxes, or a box for the steady load plus rented GPUs for evening peaks. |
| Scale | ~100,000 | **About 60–80 cards in the 5090 class.** That is a data centre or a cloud contract, not a box. |

**Is one AI box enough?** For building, training our small agents and a pilot with up to a few thousand users: yes, if it has **at least 48 GB of GPU memory** (96–128 GB is comfortable). It is not enough for a public launch with heavy try-on use. Plan to add a second box or rent GPUs for peaks.

The single most important design choice is this: **one shared base model with many small adapters, not one model per agent.** It lets 20–40 agents fit in the memory of about one or two models. Section 4 explains why.

---

## 2. What we have built so far

| Agent | Model | Where it runs now | Measured on the M5 laptop |
|---|---|---|---|
| Stylist: picks outfits from your closet | Qwen 2.5 3B, 4-bit, our LoRA trained on 2,000 synthetic Persian closets | Laptop (MLX, port 8090) | Trained on the laptop itself |
| Stylist, larger | Qwen 2.5 7B | Laptop (Ollama) | ~15 s per answer; 46/55 checks passed |
| Photo reader: type, colour, pieces in an outfit | Qwen 2.5 VL 7B | Laptop (Ollama) | 6–21 s per photo; category 8/8, colour 7/8 |
| Garment cut-out, flat photos | Apple on-device subject lift | Laptop or phone | Under 1 s |
| Garment cut-out, worn clothes | SCHP human parsing | Laptop | ~1–2 s |
| Fill hidden parts | Stable Diffusion 1.5 inpainting, starting from an OpenCV fill | Laptop GPU | 20–26 s per piece |
| Virtual try-on | CatVTON | Laptop GPU | **16–25 min** at 384×512–576×768, with the machine swapping |
| Photo safety check for community posts | Stable Diffusion safety checker | Laptop CPU | ~4 s for the first call |
| On-device stylist | Qwen3 0.6B in the browser or phone | User's device | 639 MB download |
| Shop tagging, recommendations, reminders | Rules in `@poosha/core` | Server | Instant |

**What the laptop tells us:**
- Text agents are already usable on 16 GB.
- Vision is usable but slow.
- **Try-on is far too slow on a 16 GB laptop.** It is limited by memory: with full attention, 768×1024 needed an 18 GB buffer. On a 24–32 GB NVIDIA card the same model is expected to take seconds, not minutes.
- That gap is the main reason to buy a box.

**Licences.** CatVTON (CC BY-NC-SA) and Qwen 2.5 3B (Qwen Research License) are for **non-commercial testing only**. Before launch, any box must run commercially licensed replacements: Apache-2.0 Qwen 7B/14B or similar for text and vision, and a try-on model with a commercial licence. This changes the memory budget a little, not the overall picture.

---

## 3. What an AI box has to hold

These are approximate GPU memory needs when every agent stays loaded, so there is no waiting for a model to load:

| Part | Model class | Memory (estimate) |
|---|---|---|
| Shared text base for all text agents | 7B at 4-bit (or 14B at 4-bit for higher quality) | 5 GB (9 GB) |
| 20–40 small adapters, one per agent | LoRA rank 16–64 | 0.5–2 GB in total |
| Conversation memory for ~32 simultaneous users | KV cache | 6–12 GB |
| Photo reader | 7B vision-language model at 4-bit | 6–8 GB |
| Cut-out and parsing | BiRefNet / SCHP | ~1–2 GB |
| Fill hidden parts | SD 1.5 or SDXL inpainting | 3–8 GB |
| Try-on | Diffusion try-on at 768×1024 | 8–16 GB peak |
| Search vectors for the closet and shops | SigLIP / CLIP embeddings | ~1 GB |
| Safety and moderation | Small image and text classifiers | ~1–2 GB |
| **Total** | | **~35–55 GB**, plus headroom for training |

So **48 GB is the practical minimum** for one box that holds everything at once, and **96–128 GB** leaves room to fine-tune agents on the same machine.

### Which kind of box

Two hardware numbers matter:
- **Memory size** decides how many agents fit at once.
- **Memory speed** (bandwidth) decides how fast text comes out. Image models like try-on and fill depend mostly on raw compute.

| Box type | GPU memory | Bandwidth | Good for | Weak at |
|---|---|---|---|---|
| DGX Spark–class (GB10, unified memory) | 128 GB | ~273 GB/s | Holding every model and adapter, fine-tuning 7–14B models, development | Text speed per user and try-on throughput are several times lower than desktop GPUs |
| Workstation, 1× RTX 5090 | 32 GB | ~1.8 TB/s | Fast text and image generation | Everything doesn't fit at once at 32 GB; needs careful loading |
| Workstation, 2× RTX 5090 | 2 × 32 GB | ~1.8 TB/s each | **Best value for a pilot**: one card for text and vision, one for try-on and fill | Power, heat and noise; needs proper hosting |
| Workstation, 1× RTX PRO 6000 (Blackwell) | 96 GB | ~1.8 TB/s | Everything loaded on one card plus training; the simplest setup | Higher price per card |
| Mac Studio, Ultra chip | up to 512 GB | ~800 GB/s | Large models at low power; runs our current MLX setup unchanged | Diffusion (try-on, fill) is much slower than NVIDIA; less serving software |
| Data-centre GPU (H100 / H200) | 80–141 GB | 3.3–4.8 TB/s | Scale | Usually rented, not bought as a box |

**Recommendation for us now:** a workstation with **two 32 GB cards or one 96 GB card**. It runs try-on in seconds, which a DGX Spark–class box cannot match. A Spark-class box is a good **second** machine for training and development, or the first one if the budget is tight and try-on can wait.

**Before ordering:** check where the box will be installed against export-control rules, warranty and power. A box of this size draws 0.6–1.6 kW and needs cooling.

---

## 4. Why many small agents are cheap: one base, many adapters

Each small agent we train is a **LoRA adapter**, a few dozen MB, on top of **one shared base model**. Serving software such as vLLM and LoRAX keeps the base loaded once and switches adapters for each request in the same batch. As a result:
- **20–40 agents cost about the same memory as one model.** Adding an agent costs about 20–200 MB, not 5–15 GB.
- Each agent stays small, fast and testable, which is how we built the stylist: rules write the training data, a validator rejects invented IDs, and the rules stylist is the fallback.
- **Per-request cost is about the same as one call to the base model.**

Do the same for vision with a single shared vision-language model and adapters per task (reading garments, reading receipts, reading inspiration photos).

**Rule of thumb:** an agent needs its own full model only when it makes images (try-on, fill). Everything that reads, decides or writes text is an adapter.

---

## 5. How the load grows: worked estimate

**Assumptions per daily active user per day:**
- 8 chats or stylist calls
- 6 background agent runs, done off-peak
- 2 photo reads and 2 cut-outs
- 0.3 fills
- 0.5 try-ons (renders are cached per look)
- 5% of daily users are new, and each imports ~60 garments
- The busiest hour (Iranian evening) carries 15% of the day's work

**GPU-seconds per job on a 5090-class card, with batching (estimates):** text call 0.2, photo read 0.8, cut-out 0.1, fill 1.5, try-on ~6 (8–15 for a heavier commercial try-on model).

| Busy-hour load, in cards kept busy | 1,000 DAU | 10,000 DAU | 100,000 DAU |
|---|---|---|---|
| Chat and stylist | 0.07 | 0.7 | 7 |
| Photo reading | 0.07 | 0.7 | 7 |
| New-user closet import (queued, ready within minutes) | 0.15 | 1.5 | 15 |
| Fill | 0.02 | 0.2 | 2 |
| Try-on | 0.13 | 1.3 | 13 |
| **Total busy cards** | **~0.45** | **~4.4** | **~44** |
| **Cards to buy at ~60% use** | **1** | **~7** | **~70** |

Background agents run at night on the same cards and don't add to the evening peak.

**Ways to halve these numbers:**
- **Push work to the phone:** cut-outs with Apple subject lift, quick tagging, and the 0.6B stylist when offline. This removes most cut-outs and some reads.
- **Cache:** one try-on render per look per user, reused. Reuse fills for identical garments.
- **Queue first-time imports** with progress shown and a notification when done, instead of answering instantly.
- **Use small models first:** a 3B adapter answers, and the 7–14B model is called only when the validator rejects the answer.
- **Batch shop work** (tagging new products, refreshing matches) at night.

---

## 6. The agent vision: an app that dresses you with almost no effort

**North star:** add your clothes once, and Poosha does the rest every day. Each agent below removes a chore. Agents act on their own only when the action is reversible and private. Anything that spends money, posts publicly or sends photos outside the device needs a tap.

### A. Building the closet (the biggest effort today, so the biggest win)
1. **Photo intake (built):** finds every garment in a photo, cuts it out, completes hidden parts, and reads type and colour.
2. **Closet scan from video (built, rules):** you film the wardrobe once and it adds dozens of pieces.
3. **Receipt and order reader (built, basic):** reads a purchase SMS, receipt or order email and adds the item with brand, size and price.
4. **Product-link import (built):** paste a shop link and the piece is added from the product page.
5. **Duplicate and outfit-photo matcher:** in your selfies or outfit photos, recognises pieces you already own, merges duplicates and logs what you wore.
6. **Attribute filler:** adds fabric, season, formality and fit from the photo and title. Better tags mean better outfits without you typing.

### B. Every day
7. **Morning stylist (built as chat, to become proactive):** has one outfit ready at 7:00 for the weather, your calendar and what you wore recently.
8. **Occasion planner:** reads "wedding Thursday" or "interview Sunday" from your calendar (Persian dates) and proposes a look days ahead, with time to iron or buy.
9. **Trip packer (built, basic):** a packing list from destination weather and the days of the trip, as mix-and-match looks.
10. **Wear tracker:** a one-tap "I wore this", or detection from your outfit photo. It feeds cost-per-wear and keeps outfits from repeating.
11. **Laundry and care agent:** knows what's in the wash and what needs dry-cleaning, keeps those pieces out of suggestions and reminds you to pick them up.
12. **Rediscovery agent:** "you haven't worn the green cardigan in 4 months; here are 3 ways to wear it."

### C. Shopping, only what fits your closet
13. **Gap finder (built as rules):** "a white shirt would add 14 new looks." It shows the missing piece that unlocks the most outfits.
14. **Shop tagger (built as rules, to become a model):** reads authorised shop feeds, tags style, colour and category, and drops stale stock.
15. **Picks for your closet (built):** ranks products by how many looks they make with what you own.
16. **Price and stock watcher:** watches bookmarked items and tells you about drops or your size coming back. Needs authorised feeds.
17. **Size and fit advisor:** learns your sizes from what you kept and returned, per brand.
18. **Shopping search in plain Persian:** "a navy linen shirt for summer under 2 million" → real, in-stock results with honest "no match".
19. **Inspiration matcher:** a photo from Instagram becomes the same look from your closet, plus the one missing piece from shops.

### D. Try it on and get it right
20. **Try-on (built, slow on the laptop):** see a look on your own photo before wearing or buying it. This is the agent that most needs the box.
21. **Fit and proportion critic:** "a shorter jacket balances these wide trousers": short tips on a try-on or outfit photo.
22. **Colour and season analyst:** finds which colours suit you from a consented selfie and uses that in every suggestion.

### E. Community
23. **Feed curator (built: follow, feed, Top 100):** ranks posts by your style, not just popularity.
24. **Restyle helper (built):** "make this look with my clothes" on anyone's post.
25. **Moderation agent (built: photo check, insult filter):** checks every public photo and comment before others see it, with humans deciding flags.

### F. Long-term value
26. **Resale and donation agent:** finds pieces you never wear, writes the listing and suggests a price or a donation point.
27. **Closet insights:** cost per wear, most-worn colours and money saved by restyling instead of buying.
28. **Sustainability coach:** "you bought 3 black tops this year; you already own 6."

### G. The conductor
29. **Concierge (router):** one chat box. It understands what you want ("something for tonight", "pack for Shiraz", "is this worth buying?"), calls the right agents and checks their answers with our validators. It never invents garments or prices.

**What this needs:**
- Agents 1–29 are about **24 text or vision adapters on one shared base**, plus **3 image generators** (try-on, fill, and possibly an image cleaner) and **2–3 small classifiers**.
- That is exactly the budget in section 3. The box holds all of it.

### Order to build (most effort removed per GPU-hour)
1. The proactive **morning stylist**, the **wear tracker** and the **concierge router**. They are cheap text adapters, and people open the app every day.
2. Faster **try-on** on the box, so people use it to decide.
3. **Outfit-photo matcher** and **attribute filler**, so the closet fills itself.
4. **Price watcher**, **size advisor** and **shopping search**, once authorised shop feeds arrive.
5. **Resale**, **insights** and **sustainability**.

---

## 7. Before buying: the one-day benchmark

Run this on any box we're considering (borrowed or rented for a day). It answers "is it enough?" with our own models instead of estimates:

1. **Text:** the Qwen 7B (Apache-2.0) base plus our stylist adapter in vLLM. Measure answers per second for 1, 8, 32 and 64 simultaneous users on the Persian work-outfit case (navy jacket and black shoes locked, jeans excluded). Record time to first word and how often the validator passes.
2. **Vision:** the 8 product photos and 4 outfit photos from `scripts/vision-eval.mjs`. Measure seconds per photo and accuracy.
3. **Fill:** the cardigan test from the README. Measure seconds per piece at 512 and 768.
4. **Try-on:** the candidate commercial try-on model at 768×1024. Measure seconds per render and peak memory.
5. **Everything at once:** all four running together for 30 minutes at the 1,000-DAU busy-hour mix in section 5. The box passes if 95% of chat answers arrive in under 3 s, photo reads in under 5 s and try-ons in under 30 s.

Use synthetic or demo photos only. No real user photos leave the device without consent (AGENTS.md).

---

## 8. What this document does not cover

- **No box has been tested.** Every NVIDIA and box figure is an estimate; only the M5 laptop numbers are measured.
- **No prices.** They change quickly and depend on where the box is bought; get quotes for the shortlisted options.
- **Usage assumptions are guesses.** Replace them with real numbers from the beta: chats, try-ons and imports per user.
- **The commercial replacements for CatVTON and Qwen 3B are not chosen yet.** Their speed decides the try-on row in section 5.
