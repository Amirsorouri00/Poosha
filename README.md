# Poosha (پوشا)

Persian-first, right-to-left digital wardrobe and personal stylist. Alta is the benchmark for interaction, feature coverage, and visual quality. Use Poosha branding and independently made or licensed assets. The current Expo app is in `apps/mobile/` with FastAPI in `apps/api/`. The standalone browser baseline remains in `poosha-app/`. See [AGENTS.md](AGENTS.md) for verification rules.

## P5 · M6 · Expert agents trained on the laptop, wired into the app · 2026-12-18

Small expert agents now answer narrow jobs: each takes an input and returns an answer, a confidence and where it ran. The
app tries the phone first (development build), then the laptop, then the old rules. The plan is in
[docs/agent-experts-plan.md](docs/agent-experts-plan.md) and how to test each agent is in [docs/agent-testing.md](docs/agent-testing.md).
Open **Profile → عامل‌ها (Agents)** to try each agent and mark answers right or wrong; photo intake now uses A3.

| Agent | Test result (laptop) | Runs on |
|---|---|---|
| A3 attribute reader v0.2 (EfficientNet-Lite0) | Product photos: category 97.2%, type 89.2%, style 91.6%, season 74.1%, colour 73.9% (4,360). Polyvore photos: category 88.4% (3,200). 9 real flat-lay photos: category 6/9, colour 7/9 | phone (13.9 MB) or laptop, ~90 ms CPU |
| A1 garment detector 0.2 (MobileNetV4-small, CenterNet head) | Fashionpedia val AP50 0.601 (0.1: 0.617). 600 synthetic flat-lays AP50 0.799 (0.1: about 0.33). At the app's cut-off 0.28 (400 photos each): flat-lays precision 0.90 / recall 0.90, photos of people 0.65 / 0.66 | phone (6.8 MB) or laptop |
| A4 similar items 0.1 (MobileNetV4-small, distilled from SigLIP2-B/16) | 6,000 test items: same type among 10 nearest 79.6% (teacher 80.0%), same type and colour 32.1% (teacher 30.3%), phone-style copy finds its original 97.6% | phone (13.1 MB) or laptop |
| A2 piece cut-out 0.1 (MobileNetV4-small + small decoder) | Mask of the piece a box is about, 800 crops each: synthetic flat-lays IoU 0.88, Fashionpedia photos of people 0.82 (keeping the whole box: 0.55 and 0.48) | phone (5.6 MB) or laptop |
| B4 phone stylist 0.1 (Qwen3-0.6B + LoRA) | 60 held-out synthetic closets, app validator: valid look in 54/55 (untuned 0.6B: 26/55), looks filled 0.73 (0.32), invented IDs 0 (5), honest no-match 0/5. Phone file (4-bit) on the first 20: 18/20, 0.73 (full precision 19/20, 0.78) | phone T3 (469 MB, opt-in) |
| B5 shop tagger 0.1 (e5-small, full vocabulary) | English titles: category 99.3%, colour 96.9% (2,000). 48 hand-written Persian titles: category 70.8%, colour 83.3%; with garment words the templates never used 8/20 (the word rules: 5 right, 1 wrong, 14 left out) | laptop; off in the crawler (POOSHA_B5=1) |
| B10 style profile 0.1 (linear head on A4 vectors) | 6,228 held-out product photos: usage 90.7% (always "casual": 77.9%), balanced 85%; sporty found 73%, formal 83% | phone (JavaScript, 10 kB) or laptop |
| B1 request router (e5-small, pruned) | Template test: intent 99.2%, slot F1 0.96. 30 hand-written requests: 26/30 | phone (59.8 MB, int8) or laptop |
| B3 outfit harmony (2-layer transformer, 0.5M) | 29,538 Polyvore outfits: AUC 0.82 with photos, 0.74 from category and colour only | phone (1.8 MB, category and colour) or laptop |
| B8 size advisor | Weak: AUC 0.58–0.67 on 19,254 RentTheRunway reviews; demo only | laptop |
| B9 text check (e5-small, pruned) | 1,082 Pars-OFF posts: accuracy 88.0%, precision 84.5%, recall 74.9%; 0 of 22 friendly comments flagged | phone (58.1 MB, int8) or laptop |

Every call and the user's verdict (kept, edited and how, deleted) go to the laptop's `agent_log` table with no photo or
typed text; `scripts/agents/report.py` summarises quality per agent. Training data is research-licensed (Fashion
Product Images, Polyvore, RentTheRunway, Pars-OFF) except MASSIVE (CC BY 4.0), so these models are for testing, not a
release. Verified: training and test runs above on the MacBook (MPS), the phone model files run through the ExecuTorch
runtime on the laptop with the same answers as the laptop models (A3 9/9, B1 4/4, B9 6/6, B3 4/4 examples), the web build's Agents
screen calls the laptop and logs the verdict. On a physical phone (development build via `xcodebuild` with a free
personal team, Xcode 26.6 / iOS 26.5 SDK, iPhone 16 Pro Max on iOS 27.2.1, tier T3, laptop over the phone's hotspot): the
phone downloaded all four phone models from the laptop; A3 ran on the phone in 34 and 76 ms (laptop: median 265 ms) and both
judged answers were kept. Six A3 calls answered below the 0.6 confidence bar on the phone and were re-run on the laptop
with the same model; the app now skips that re-run when the laptop's version matches. The log queue had not reached the
laptop; it now sends on start-up and when the app goes to the background, the Agents screen shows why a send failed, and
the API skips events it already holds. Not verified: B1, B9 and B3 on the phone (not tried yet), Android, and older phones.
Follow-up the same day: B3 now ranks Home's looks (blended with the rules' order; save/dislike are logged as its outcome);
Home shows up to 6 looks per occasion with «پیشنهادهای بیشتر» adding 6 more, three looks for each other occasion, and,
when no look is possible, names the missing piece (and suggests fixing a set saved as a top). B9 checks a comment before
it is posted and asks first when it looks offensive; B1 supplies the stylist's occasion when the keyword rules find none.
Shops: the stale-listing rule had dropped every Modiseh product because the crawler wrote Persian dates; the API now
reads both and the crawler writes ISO dates. Verified in the web build at 375×812 (missing-piece text, 7 → 13 looks,
B3 score shown, 227 Modiseh products back); not verified: the B9 comment prompt in the UI (needs a signed-in post).
Home feed (Alta-style): below the top card, an endless feed of ten scenario cards (brunch, city, workout, office, date
night, travel, meeting, coffee, family, errands) with two looks each, three cards at a time while scrolling, up to 30;
a repeated occasion shows its next looks. When the closet cannot complete a look, one shop piece per missing category
fills it (real listings first, else the labelled sample catalogue), shown as «N تکه پیشنهادی · M برای خرید»; saving or
editing bookmarks it. The rules now widen their search for more looks and fill with one-piece variations once varied
looks run out. Phone agents wait up to 3 s for cached models at start-up instead of sending the first calls to the
laptop. Verified in the web build at 375×812 with a two-tops/two-shoes closet (6 → 12 looks, feed loads all ten
scenarios and a second round); on the iPhone only through Metro reload, not checked by eye.
A1 garment detector 0.1: MobileNetV4-small + CenterNet-style head on Fashionpedia (45,623 train / 1,158 val photos,
7 Poosha categories), 10 epochs on the laptop (MPS), best epoch 9: val AP50 0.617, mAP 0.347 (dress 0.86, bottom 0.81,
layer 0.73, shoes 0.68, top 0.62, bag 0.35, accessory 0.29). Phone file 6.8 MB fp32, ExecuTorch output within 0.0005 of
PyTorch; the iPhone 16 Pro Max downloaded and registered it. Laptop: 283 ms on a 480×600 photo. On held-out photos of
people it boxes jackets, dresses, trousers, shoes and hats separately; on the flat-lay beige set (jacket and dress
overlapping on hangers) it gives one box (top 0.53 / dress 0.37) plus the belt buckle as an accessory: product
flat-lays are outside its training data. The multi-garment screen asks A1 for suggested boxes and logs kept/edited;
not verified: A1 running on the phone from that screen (needs a photo picked on the device).
A1 0.2 (flat-lays): `scripts/agents/flatlay.py` lays 1–4 product cut-outs from 17,500 Polyvore photos on plain
backgrounds with overlaps, shadows, light changes and blur; 35% are matching sets dyed one colour (like the beige set).
Fine-tuned from 0.1 in two rounds (4 + 3 epochs, 15,000 Fashionpedia + 15,000 synthetic photos each); results in the
table. On the beige set it now boxes the dress, the jacket and the sandals.
Multi-garment photo, iPhone 16 Pro Max, beige set (jacket, dress, sandals on a grey floor): three pieces saved as
«پیراهن بلند بژ» (dress), «کت بژ» (layer) and «کفش مشکی» (shoes), backgrounds removed on the phone. How:
A1's category is used from 0.35 (85% right on test flat-lays); below that, A3's category counts from 30% when A1
proposed it for the same spot. Colour is chosen among those covering 25%+ of the piece, the one A3 rates highest
(black straps vs a beige insole). The background is removed by Apple's on-device subject lift (Vision, iOS 17+) through
a local Expo module, `apps/mobile/modules/poosha-lift`; web and Android keep the rules cut-out, which fails on beige
on a light floor. Save waits until A3 has read every piece (at most 20 s). Fixed on the way: the phone kept old model
weights under a new version (react-native-executorch caches by URL without its query, so the version is now in the
path and the server refuses a mismatch); log rows sent twice at once were both stored (inserts now one batch at a time);
a call that fails on every rung is now logged, with why each rung did not answer. Not right yet: touching pieces stay
together in each other's cut-out; sandals are saved as shoes (no shoe types); A1 is a little worse on photos of people.
Sandal type: shoes get the type «صندل» when A3's type head reads Sandals, Sports Sandals or Flip Flops at 15% or more
(the closet filter, editor and shop pages list it after «کفش»). Phone models: after a reinstall iOS moved the app's
folder and every phone model failed to load (AccessFailed), so all calls went to the laptop; saved paths are now
re-based at start-up and a missing file is downloaded again.
A2 piece cut-out 0.1: for a crop from a multi-garment photo, A2 returns a 64×64 mask of the piece the box is about,
trained on crops (loose, tight, shifted like A1's boxes) of synthetic flat-lays where every pixel's piece is known and
of Fashionpedia garment outlines, 6 epochs (results in the table). The app keeps Apple's lift pixels where A2 agrees
(sharp edges, only this piece) and uses A2 alone when the lift misses it or is not there (web, Android). Phone file
5.6 MB, ExecuTorch output within 0.000002 of PyTorch. On the beige set (laptop copy of the phone's path) the dress strip
and the sandal leave the jacket's cut-out and the jacket's sleeve leaves the dress's; the lift-and-A2 combination drops
part of a thin sandal strap. Not verified: A2 on the iPhone (needs a relaunch to download it). A3 reads the sandals'
type at 8–15% on a small 330×440 copy of that photo and 24% on the phone's full-size photo, so «صندل» depends on size.
B4 phone stylist 0.1: Qwen3-0.6B with a LoRA on all 28 layers, trained with MLX on the 2,000 synthetic closets used for
the laptop's 3B stylist (1,000 steps; validation loss 1.87 → 0.043 and flat after step 500; a first run at a 4× higher
learning rate diverged and was restarted). Results in the table: close to the laptop's 3B (55/55, 0.83) and above an
untuned 7B (46/55, 0.68), 1.5 s median on the laptop. Exported with ExecuTorch (int4 weights, int8 activations and
embeddings, XNNPACK) to a 469 MB file; scored through ExecuTorch on the laptop with the same script. On a T3 phone the
Agents screen offers to download it; once on, the stylist screen tries it first, labels its looks «هوش مصنوعی روی گوشی»
and falls back to the server stylist and the rules when its looks fail the validator. Not verified: download and
answers on a phone, speed on a phone. It answers impossible requests with invalid looks (0/5 honest); the validator
drops them, so the app then says no look is possible.
B5 shop tagger 0.1: reads a product title the crawler's word rules cannot tag. Trained on 41,602 Fashion Product Images
titles and 30,000 synthetic Persian shop titles (results in the table). It is confidently wrong on Persian garment words
it has never seen («پافر» → shoes at 97%), so where the rules leave a product out, B5 would list most of them under the
wrong kind; the crawler therefore uses it only with POOSHA_B5=1. Real Persian titles with their shop category (from the
category page they were collected on) are the data that would fix it.
B10 style profile 0.1: a linear head on A4's vectors trained on Fashion Product Images' usage labels (casual, sport,
formal, ethnic; results in the table, random split, so near-identical products may sit on both sides). The profile
editor shows «پوشا از کمدت حدس می‌زند»: the sporty and formal shares from up to 24 closet photos, plus minimal or
colourful from the colours; classic and street have no labels and stay the user's pick. The head is a 10 kB JSON file
kept on the phone per version. Verified in the web build at 375×812 with three sporty and three formal held-out product
photos: «مینیمال ۱۰۰٪ · اسپرت ۲۹٪ · رسمی ۲۰٪» (the head gives part of each piece to casual). Fixed on the way: the API
passed only three file names to the phone (the phone stylist's tokenizer_config.json and B10's head were refused) and
read each model file whole into memory; it now streams them (469 MB in under a second on the laptop, about 116 MB of
memory). Not verified: B10 and the phone stylist download on a phone.
A4 similar items 0.1: MobileNetV4-small student distilled from SigLIP2-B/16 (teacher vectors for 135,602
Fashion Product Images + Polyvore photos, PCA 768→256), 8 epochs, best epoch 7 (results in the table; a phone-style
copy is a crop, tilt, light change and tinted background). Phone file 13.1 MB, ExecuTorch output identical to PyTorch. The closet item page shows «مشابه در کمدت» (60% within a category, 80% across categories; ≥90% «شاید تکراری»)
and «مشابه در فروشگاه‌ها» (real listings of the same category, "similar, not the same product"); vectors are cached
on the phone per model and cleared when a newer model arrives. iPhone 16 Pro Max (laptop rung, phone file not yet
exported): 5 closet photos read, median 553 ms; the two pieces of the beige set scored 0.76, a boot saved as a coat
0.13 against a real coat. Fixed on the way: iOS could not open closet photos served by URL (now downloaded first),
and log batches failed when a model name exceeded the 80-character column (now trimmed). Not verified: the shop row
with many listings on the phone (web cannot read shop images across sites), outcome logging on tap.

## P5 · M2–M8 · Expo interface revision · 2026-12-17

The Expo app now opens with English navigation. Choose **Profile → فارسی** for Persian RTL. Some secondary workflows and stylist responses remain in Persian. The floating dock opens Home, Closet, Discover and Profile. Use the separate plus button for intake. Looks, collections and trips are accessible from Profile.

Verified on macOS with Expo SDK 58. Mobile type checking, 51 JavaScript tests and two API tests passed. Expo exported iOS, Android and web. Chrome at 440 × 956 exercised intake, outfit editing, wishlist conversion, a fixture catalog, manual fitting and Persian navigation. Physical-device behavior and model rendering remain unverified. Local photos, catalog and development data are excluded.

## P5 · M2–M8 · Expo journey redesign · 2026-12-17

**Start here** — Open **Start Poosha.command** on macOS, or run `npm ci --ignore-scripts` followed by `npm run dev:mobile` from the root. Scan the QR with Expo Go for SDK 58, or press **w**. See the [launch guide, screens, journey checklist and verification record](docs/expo-journeys.md) for local API setup and remaining device checks.

- **M2–M4.** Persian RTL navigation, empty guest closet, photo review and correction learning, search and selection, stylist, outfit studio, calendar, collections, trips and packing. Personal photos and color swatches replace the seeded mobile inventory.
- **M5–M6.** Wishes, brand discovery, shop freshness checks, personal runway and manual fitting with your own images. A shop feed and heavy models are optional dependencies. Local rules and a small classifier work without weights.
- **M7–M8.** Separate guest and account storage, explicit guest garment import, wish, trip and collection sync, community links, activity and local reminders. Concierge and help are clearly labeled local previews.
- **Verification.** 51 JavaScript and two API tests passed. Mobile and web TypeScript checks passed. Metro started and Expo exported iOS, Android and web. Chrome phone-viewport tests covered the principal paths and an isolated two-account API session. Physical devices, real-world label accuracy, live feeds and model rendering remain unverified. These changes are local. Earlier release and standalone browser entries below describe prior builds.

## Release status · 2026-12-11

- **Site v5:** Published to the existing owner-only preview. Free, on-device Qwen3-0.6B selects among outfits from the user's closet. No API key or paid calls. The real model and garment-ID validation passed on a synthetic wardrobe on CPU. The browser controls and download start were checked; full browser inference and iPhone performance were not. First download is about 639 MB. Text styling only; wardrobe photo recognition is separate. Version 4 is the rollback point.
- **Private beta source, revision 13:** A separate, more complete local build. Its wardrobe, accounts, catalog, and other features below are not all verified on Site v5. The public baseline combines that source with the published v5 on-device styling adapter.
- **Phase count:** 1 complete, 5 partial, 1 not started using the exit gates below. This is not a percentage of Alta parity.

## Run the standalone browser baseline

With Node.js 22+, npm and Python 3.11+, run from the repository root:

```sh
cd poosha-app
npm ci --ignore-scripts
node build.mjs
python3 server/serve.py --port 8765
```

Open http://127.0.0.1:8765/ for the local closet. For separate signed-in storage, run `python3 server/beta.py` and follow the local account prompt. In Stylist, the optional Qwen control downloads the official 639 MB weights on request. Both source paths keep the Persian rules fallback. Numbered sample swatches replace the private build’s sample photographs.

P1 source provenance: revision 13 ZIP SHA-256 `6950cb6d6e5d467626fc16eca76a85156609002f12396f346d8c6765b742fbb5`. The device adapter and opt-in controls came from the published v5 source. The browser runtime is installed from the pinned npm package. Run `node --test tests/*.test.cjs` after building and `python3 tests/privacy_http.py` for the two-account deletion and isolation drill. Browser inference and physical-phone reopen remain pending.

## Monorepo (P5 workspace)

The full Alta-parity plan and milestones are in [PLAN.md](PLAN.md). **M0 foundation, M1 design (v2, approved), the v3 style and all M2 slices (on-device intake, product-link import, closet video scan, receipt import, on-device Prettify, AI engine picker) are done.** **M3 is done** (weather, like/dislike, chat stylist, real-model check with Qwen 2.5 7B). **M4 is done** (Persian calendar, trips, collections). M5 in progress: Discover, the wishlist and Shops and brands (picks for your closet, brands, bookmark to buy) are done, with 229 Modiseh shoes and bags collected where robots.txt allows; clothing from Modiseh and Digikala waits for authorised feeds ([docs/shop-feeds.md](docs/shop-feeds.md)); shopping search and price alerts wait for authorised retailer feeds. M6 laptop AI (fine-tuned stylist, photo reading, background removal, try-on) runs on the MacBook and the phone uses it over Wi-Fi. M7 community (follow, feed, comments, restyle, Top 100, privacy, moderation) is built. M8 reminders are built.

```
packages/core        shared domain model, Persian rules stylist, LLM prompt + ID validation,
                     on-device photo cut-out, colour and category guess (@poosha/core/vision)
packages/api-client  typed client: OTP sign-in, token refresh, media upload, offline-first sync, AI stylist
packages/ui          v3 design tokens, line icons, dock tabs and drawn product-style garment illustrations
apps/web             Next.js 16 static export and installable PWA (manifest, offline service worker), Persian RTL, local-first
apps/mobile          Expo 58 + expo-router: dock Today / Discover / Stylist / Closet / Lookbook; profile and calendar from the header
apps/api             FastAPI: email/phone OTP, Google sign-in, JWT + rotating refresh, /sync, /media, /ai
infra/               docker-compose: Postgres (pgvector) and Redis
poosha-app/          previous prototype, kept as reference
```

```sh
docker compose -f infra/docker-compose.yml up -d
python3 -m venv apps/api/.venv && apps/api/.venv/bin/pip install -r apps/api/requirements.txt
cp apps/api/.env.example apps/api/.env   # then export the values, or set them in your shell
npm install
npm run dev:api        # http://127.0.0.1:8000 (POOSHA_DEV=1 returns the OTP code in the response)
npm run dev:web        # http://localhost:3000
npm run dev:mobile     # Expo; the app calls the API on the Metro host at port 8000
npm test               # core stylist and vision checks
```

Free AI: install [Ollama](https://ollama.com), then `ollama pull qwen2.5:3b`, and optionally `ollama pull qwen2.5vl:3b` for photo tagging (photos are sent only with the user's consent). Without a model, every client falls back to the labeled local rules stylist. Model answers are validated in `@poosha/core`: invented IDs, excluded IDs and missing locked IDs are rejected.

**M0 verification, 2026-12-11 (macOS, Node 26, Postgres 17 in Docker)**

- Web on a 375 px viewport: signed in with an email OTP (dev code), added a garment, and it synced to Postgres.
- A second client on the same account pulled that garment and pushed one of its own; the web app pulled it and showed both.
- A second account saw zero records (account isolation).
- API checks: phone OTP with Persian digits, token refresh, media upload, and account deletion.
- Mobile: type-checks and bundles for iOS with expo-router.
- Core tests pass.
- Not run: the mobile app on a simulator or device, Google sign-in (needs client IDs), real SMS/email delivery, and a real LLM.

**M2 first slice, 2026-12-11: closet intake on the device**

What it does:

- Add to closet takes several photos at once, from the library or the camera.
- Each photo is cleaned on the device: the background is removed, the dominant colour is named, and the category is guessed from the garment's outline. It runs in the browser on a canvas and on the phone through expo-image-manipulator and upng-js. There are no model weights and no uploads.
- A review queue flags unsure items. The user edits them, then adds everything in one step.
- The closet, add sheet, review and item page follow the approved v2 design on web and mobile.
- The optional vision model refines the name and category only with the user's consent.

Checks run:

- Core vision test: 30 synthetic photos covering 6 garment shapes, 12 colours and 5 backgrounds.
  - 29/30 cut-outs succeeded, with a mean overlap of 0.97 against the true outline.
  - 29/30 colours and 29/30 categories were correct.
  - The miss was a white skirt on an off-white sheet; it is refused with a reason. The test also requires every weak cut-out to report low confidence, and a busy background is refused.
- Web on a 375 px viewport: 8 synthetic photos were processed in 0.56 s, reviewed (one category fixed, one item renamed) and saved. They were still there after a reload, the item page opened, and the console showed no errors.
- Mobile: type-checks and bundles for iOS. The PNG decode → cut-out → encode path ran in Node with the same libraries.

Limits:

- This is classical image processing, not a learned model. It needs a plain, contrasting background. Real photos on busy backgrounds are refused rather than cut badly.
- Category guesses come from the outline only and miss bags and accessories.
- Not run: real camera photos, the phone app on a simulator or device, link and receipt import, and video scan.

**v3 visual style, 2026-12-11** (from the user's reference Today screen)

- Light-grey ground with white product cards.
- Header: the date and a calendar button on one side, the پوشا / POOSHA wordmark in the centre, and the profile avatar on the other.
- Today shows the look as a two-column product flat-lay. Actions: dislike, details, plan for today, save to lookbook, "another style", and "for a specific occasion".
- A floating black dock (Today, Discover, a silver stylist orb, Closet, Lookbook) on web and mobile.
- Sample items use drawn product-style illustrations, not stock photos. The user's own items show their cut-out photos.

Checks run:

- Web at 390 px: Today, swap, save, details, occasion picker, Lookbook, calendar and Closet all work.
- PWA: the manifest loads and the service worker activates and caches the app shell.
- Mobile: type-checks and bundles for iOS.

Not run:

- The offline reload; the preview pane could not hold the origin with the server stopped.
- PWA install on a phone.
- The phone app's browser build fails on a React 19.3.0 vs 19.3.1 split in the workspace. The app itself was later checked by the user on an iPhone in Expo Go (Today, dock, closet, add flow).

**M2 product-link import, 2026-12-11**

- Paste a shop's product link in the add sheet. Poosha reads the page's own schema.org Product data (then Open Graph tags): name, brand, product photo, and category and colour when the page names them. The photo then goes through the usual on-device cut-out and review.
- Prices and stock are never read or stored. Category and colour are a guess the user confirms in review; when the page names neither, the photo analysis fills them.
- Phone: the page and photo are fetched on the phone itself; no Poosha server or account is needed.
- Web: browsers cannot read other sites' pages, so the signed-in user's Poosha server fetches them (`POST /import/page`, `POST /import/image`). It allows http(s) only, on ports 80, 443, 8080 and 8443, and refuses any host that resolves to a non-public address (loopback, private, link-local, metadata). Redirects are followed by hand and re-checked. Pages are capped at 1.5 MB, images at 8 MB, with a 10 s timeout and no cookies. Not covered: DNS rebinding between the check and the connection, and per-user rate limits. `POOSHA_IMPORT_ALLOW_PRIVATE=1` lifts the address check for local testing; it is ignored unless `POOSHA_DEV` is on.
- The parser is `@poosha/core/product`.

Checks run:

- `npm test`: 9 pass, including 4 parser tests on synthetic pages: JSON-LD, `@graph`, ProductGroup, Open Graph, Persian whole-word categories, colour words, no-image failure.
- API guards via FastAPI TestClient: loopback, `localhost`, 169.254.169.254, 10.x, `[::1]`, IPv4-mapped IPv6, ftp, credentials in the URL and port 22 are refused with 400; no sign-in gives 401; an HTML page sent as an image gives 415.
- Web at 390 px against a local synthetic shop page (with a sample-brand navy blazer), signed in with a dev test code:
  - The item reached review named «کت تک پشمی» with its brand, as a navy layer, and was cut out.
  - After saving and reloading it was still there, with a source note and no price.
  - A page with no image and a 404 both show a Persian message.
- Mobile: type-checks and bundles for iOS.

Not run:

- Real shop pages.
- The phone flow on a device. Later, the user checked on an iPhone that the add sheet stays above the keyboard.

**M2 closet video scan, 2026-12-11**

- Film the closet and hold each garment up for about two seconds. Poosha samples 2 frames per second (at most 120) and analyses each on the device.
- It skips frames with no clear garment or a garment cut off at the edge. It groups frames of the same garment by category, shape, aspect and colour (a garment shown again later joins its earlier group), and sends the sharpest, most confident frame of each group to the usual review.
- A short, similar-coloured group in the middle of another garment's continuous run is dropped as a misread (for example motion blur).
- Web reads frames with a video element and canvas. The phone uses expo-video-thumbnails. Nothing is uploaded. The logic is `@poosha/core/scan`.

Checks run:

- `npm test`: 12 pass, including 3 scan tests.
  - Synthetic 42-frame "video": 6 showings of 5 garments, with empty frames, garments entering cut off, and blurred frames. All 5 garments are found; the blazer shown twice is one group; empty and cut-off frames are skipped; the blurred frame is never chosen.
  - A grouping regression test: a garment shown at the start and the end must not hide the ones in between. The first browser run caught this bug.
- Web at 390 px: a WebM recorded in the browser from drawn garments (jacket, jeans, dress, then the jacket again; 14 s). It was scanned in about 9 s, and review showed 3 items with the right categories and colours. Nothing was saved.
- Mobile: type-checks and bundles for iOS.

Not run:

- Real closet videos.
- The phone scan on a device. Speed on a phone is unknown. The user later confirmed the scan works on their iPhone.

**M2 receipt import, 2026-12-11**

- The add sheet has **رسید خرید**. Paste the text of a receipt, an order email or an SMS. Poosha lists the clothes the text names, with category and colour when written, and the user ticks, edits and adds them.
- A line becomes an item only if it names a garment; a following «رنگ: …» or "Color: …" line sets its colour.
- Prices, totals, shipping, SKUs, sizes and quantities are stripped and never stored. Items without a colour are flagged «رنگ؟». Items are added without photos and show the drawn illustration. The parser is `@poosha/core/receipt`.
- Category reading now follows head-noun order: the first garment word in Persian, the last in English ("oxford shirt" is a top).
- Receipt photos (web only): text is read in the browser with tesseract.js (Apache-2.0) and its Persian and English data from `@tesseract.js-data`.
  - `apps/web/scripts/copy-ocr.mjs` runs before dev and build and copies the engine and data from node_modules into `public/ocr`, so they are served from Poosha itself: no CDN, the photo never leaves the device, and the files are not committed.
  - The browser downloads about 7 MB the first time.
- The phone reads pasted text only; Expo Go has no text recognition. A development build could add it later.

Checks run:

- `npm test`: 16 pass. They include 4 receipt tests on synthetic receipts (a Persian shop receipt, an English order email, OCR text with direction marks, no garments) and head-noun cases.
- Web at 390 px:
  - A pasted Persian receipt gave 3 items; shipping and the total were ignored; the bag without a colour showed «رنگ؟».
  - A receipt image drawn in Vazirmatn was read in about 1.5 s and gave all 3 garments and no totals. «آبی» was misread as "JT", so that item asked for a colour.
  - Adding only the ticked item kept it after reload, with no price. The test item was then removed.
- Mobile: type-checks and bundles for iOS.

Not run:

- Real receipt photos.
- The phone receipt screen on a device. The user later confirmed pasting a receipt works on their iPhone.

**Photo sync fix, 2026-12-14:** phone photo uploads were refused (415) because React Native labels in-app photos `application/octet-stream`. The server now decides the type from the file's own bytes (JPEG, PNG or WebP; anything else is refused). Two follow-on problems were fixed with it. Sync used to replace the phone's photo with the server link, and that link said `127.0.0.1`, which a phone cannot open; now the device keeps its own photo, only the synced record carries the link, and without `POOSHA_PUBLIC_URL` the link uses the address the client called. If an upload fails, the photo stays local and is retried on the next sync. Checks: `npm test` 42 pass, including 2 sync tests with a stand-in server. Against the laptop API over Wi-Fi, a JPEG labelled octet-stream was stored and fetched back as `image/jpeg`, and a text file named `.jpg` was refused. Not run: a sync from the phone after the fix.

**M2/F5 Several clothes in one photo: pick each piece, cut out, complete hidden parts, read type and colour, 2026-12-14**

- Flow (web and phone): Add → «چند لباس در یک عکس» → drag a box around each piece (up to 6) → each box is cropped on the device → review. In review, the laptop cuts it out and Qwen reads type and colour automatically (only laptop engines; hosted ones still need consent). «تکمیل بخش‌های پنهان» completes covered parts; the result is labelled «تکمیل‌شده با هوش مصنوعی», and «بدون پس‌زمینه» keeps the original cut.
- Cut-out (`/ai/clean` engine `parts`): for worn clothes, human parsing (SCHP, from the try-on weights) keeps only the largest garment in the box, not arms or face. It marks pixels covered by arms, hair, a bag or another garment as hidden. Photos with no person use Apple's cut.
- Fill (`/ai/fill` → laptop `/fill`): completes only the marked pixels; for flat photos, bites out of the outline. Stable Diffusion 1.5 inpainting (text encoder and tokenizer downloaded 2026-12-14 from stable-diffusion-v1-5/stable-diffusion-inpainting) starts from the OpenCV Telea fill at strength 0.75 on a square 512 input; without those files the Telea fill alone is used. Checked through laptop `/fill` on a flat grey cardigan with 27% and 15% removed: matching grey knit, no text, 20–26 s on MPS; the green placket and ribbed hem are not continued. Other input sizes gave noise on MPS, and a "product photo" prompt drew text into the gap.
- Checked with a test account on the laptop (CatVTON demo photos, synthetic): a worn navy tank top and white jeans were cut cleanly without skin. Qwen read «top/navy» and «bottom/white» in 6–13 s. The tank top's V-neck stayed open ("nothing hidden"), and the jeans' waistband under the top was filled white in 0.3 s. A cardigan with 27% removed got the right colour but a smooth smear; a real texture needs Stable Diffusion.
- Web smoke at 375 px (static build): «چند لباس در یک عکس» opens; two boxes on a synthetic photo crop into two review items, read on the device as navy and white. Not run: the fill button in the browser (needs sign-in; checked through the API), the phone screens, Stable Diffusion fill, photos of clothes laid on top of each other.

**M7 Community: follow, feed, comments, restyle, weekly Top 100, privacy and moderation, 2026-12-14**

- **Privacy:** nothing is shared by default. Profiles start private; followers need approval. A look is shared only when its owner posts it, as a snapshot of its pieces (name, category, colour and, optionally, their photos). The rest of the closet, the try-on avatar and renders are never sent. Sample pieces are left out. A public profile can post to everyone; a private one only to approved followers. Private profiles are found only by their exact handle.
- **Community:** handles and bios, follow requests (accept, decline, remove a follower), a feed of people you follow, likes, comments, the weekly Top 100 (public looks from public profiles, ranked by likes in the last 7 days), title and place on a post. **Restyle** matches a friend's pieces to your own closet with the Discover matcher and says honestly what is missing; the result can be saved and shared, linked to the original.
- **Safety:** block (hides both people everywhere and removes follows), report a post, comment or account, a Persian and English insult filter that also refuses phone numbers and links, and a photo check on the laptop before anyone else sees a post. The check is Stable Diffusion's safety checker from the try-on weights, run on the CPU by `apps/tryon` (`/check`). A flagged photo, 3 reports, or a checker that is off sends a post to review: only its owner sees it until a moderator decides. Moderators are user ids in `POOSHA_MODERATORS` and get a queue on web and mobile. Deleting an account removes everything it posted, liked, commented, followed or reported.
- Server `apps/api/poosha_api/social.py`; shared `@poosha/core/social`; phone screens `community`, `u`, `post`, `share`, `moderation` (from Discover «جامعه» and the share button on lookbook cards); web under Discover «جامعه» and «هم‌رسانی» on saved looks.

Checks run:

- `scripts/social-check.py` (in-process API, throwaway SQLite, 5 synthetic accounts): 32 pass, 0 fail. It covers private-by-default, request vs access, follower-only and public visibility, the text filter, Top 100, restyle link, block, reports to review, checker-off pending, the moderator gate and account deletion.
- Photo check on the 12 clothed CatVTON demo photos: all 8 garment photos pass; 1 of 4 person photos (a woman in a tank top) is flagged. This is a known false positive of this checker, which is why flags go to review rather than being hidden. About 4 s for the first call, including loading.
- Web at 375 px against the laptop API with two synthetic accounts: sign in, find a public profile, follow (immediate), open the look, restyle (honest no-match on a sample-only closet), comment, an insult refused with its Persian message, like. RTL layout checked by screenshot.
- `npm test`: 40 pass. Web and mobile type-check; web builds; mobile bundles for iOS.

Not run: the phone screens on a device; two phones following each other; the moderator queue with a real moderator id; image check on real user photos; push notifications for follows and comments (not built).

**M6 Laptop AI: stylist, photo reading and try-on on the owner's MacBook, 2026-12-14**

Everything runs on one Apple M5 laptop with 16 GB of memory. No photo leaves it. Model weights live outside the repo (`~/PooshaModels`); the code and the `.claude/launch.json` entries `api`, `stylist` and `tryon` start each part.

- **Stylist:** Qwen 2.5 3B (4-bit MLX), fine-tuned with LoRA on 2,000 synthetic Persian closets whose answers come from `styleRules` (`scripts/stylist-data.mjs`, `scripts/train-stylist.sh`). Served by `mlx_lm server` on port 8090; the API uses it through `POOSHA_STYLE_URL` and `POOSHA_STYLE_MODEL`. The rules stylist is still the fallback.
- **Photo reading:** Qwen 2.5 VL 7B in Ollama (`POOSHA_VISION_MODEL`), used by `/ai/read` and `/ai/pieces`. Local engines are asked for JSON output.
- **Try-on:** CatVTON in `apps/tryon` (port 8100, Mac GPU, fp16, safety checker on), reached through the API's `/tryon`, which needs sign-in. «پرو» on a saved look, after a full-body photo is added with consent in Profile. The photo and renders stay on the device.
- **Background removal on the laptop:** the API's `mac` cleanup engine uses Apple's built-in Vision subject-lift model (macOS 14+, compiled from `apps/api/tools/lift.swift` on first start; no download). The phone now picks it by default when it is offered and still runs its own prettify step on the cut-out. On two synthetic floor photos (a cream dress on beige, a grey cardigan on grey, both with shadows), the phone's colour method failed on one and tore the other; Apple's model cut both cleanly in 0.2–1.4 s, including the API round trip. Not run: real phone photos with this engine.
- **Phone access:** the dev sign-in key is now random and kept in `apps/api/.jwt-secret` (ignored by git), and the dev sign-in code is returned only to requests from the laptop itself.

Licences: CatVTON is CC BY-NC-SA 4.0 and Qwen 2.5 3B is under the Qwen Research License. Both are for non-commercial testing only. Qwen 2.5 VL 7B and Qwen 2.5 7B are Apache-2.0. A product release needs the 7B stylist or a commercial licence, and a different try-on model.

Quality checks run (fixtures and real local inference, not phones):

| Task | Model | Result | Typical time |
|---|---|---|---|
| Stylist, 60 held-out synthetic closets | fine-tuned 3B | valid look in 55/55, 0.93 of looks filled, 0 invented IDs, honest no-match 5/5 | 6 s |
| Same cases | Qwen 2.5 7B (Ollama) | 46/55, 0.68, 2 invented, 0/5 | 15 s |
| Same cases | 3B before tuning | 19/55, 0.27, 5 invented, 0/5 | 5 s |
| Real check: Persian work outfit, navy jacket and black shoes locked, no jeans | fine-tuned 3B | 5/5 runs valid, 0 invented; the first tuning run scored 0/5 | 8 s |
| Read one garment, 8 product photos | Qwen 2.5 VL 7B | category 8/8, colour 7/8, name in English not Persian | 21 s |
| List pieces in an outfit, 4 model photos | Qwen 2.5 VL 7B | 9 of 10 pieces found with the right colour, no extra pieces | 20 s |
| Try-on at 576×768, 30 steps | CatVTON | colour, number print and side panels kept; old top shows at the collar; small text garbled | about 25 min |
| Try-on at 384×512 | CatVTON | wrong colour, print mostly lost | 16–19 min |
| Try-on at 768×1024 | CatVTON | first step had not finished after 13 min; stopped | over 6 h |

The photos are the public CatVTON demo set, labelled by hand (`scripts/vision-eval.mjs`). The repo's sample tiles in `poosha-app/assets` are numbered placeholders, not garments. Times were measured with other apps open and the machine swapping. Try-on attention runs in chunks; without that, 768×1024 needed an 18 GB buffer.

Not run: the phone using the laptop over Wi-Fi; the try-on from the app end to end; Persian names from the vision model (the prompt asks for them, but it answers in English); the 7B stylist on the real work-outfit case in this round.

**M8 Reminders on the device, 2026-12-13**

- `@poosha/core/notify`: `planReminders` builds the next reminders from the user's own data.
  - A daily outfit reminder at the chosen time. It names the planned looks for that day when there are any, and opens the calendar when tapped.
  - A reminder at 20:00 the evening before each trip with the packing count («چمدان: X از Y»). It opens that trip.
  - Past times are skipped, and the list is capped at 60 because iOS keeps at most 64 pending notifications.
- Mobile: `expo-notifications` local notifications only. There is no push token, no push server and no Expo push service, so nothing leaves the phone.
  - Settings are in Profile → «یادآورها»: a daily reminder (07:00–10:00) and trip-eve reminders. Permission is asked only when one is turned on. The next reminder time is shown.
  - Reminders are rescheduled automatically after any data change.
- Price-drop reminders are off without an authorised feed, and the app says so. Social notifications wait for M7.
- Web: a note in Profile says reminders live in the phone app.

Checks run:

- `npm test`: 37 pass. Off gives none. Daily 08:30 skips today when it has passed and names a planned «جلسه» look. The trip reminder is set for the evening before with the packing text. The list stays at or below 60 over 200 days.
- Mobile type-checks and bundles for iOS. `expo-notifications` ~58.1.11 was added with `npx expo install`.

Not run:

- A notification firing on a device, tapping it to open a screen, and the permission prompt on iOS. Remote push was not built, by design.

**M5 Wishlist: style a piece with your closet before buying, 2026-12-13**

- `@poosha/core/wish`:
  - A wish has a name, category, colour, occasions, and optionally a photo, link and price. The price is only what the user types (`parsePrice` accepts Persian or Latin digits). Duplicates by id or link are refused.
  - `fitWithCloset` styles the wished piece locked with owned pieces only. It spreads up to 3 looks across the chosen occasions, counts how many owned pieces it combines with, and flags owned pieces that are already similar (same category, close colour).
  - `buyWish` moves it to the closet with the typed price.
  - Sample-shop wishes stay labelled «نمونه», cannot be "bought", and carry no price.
- `PRICE_ALERTS.enabled` is false. The app says alerts need an authorised store feed, and none is connected.
- Web: Discover has «الهام | آرزوها». The wishlist has an add form, a detail sheet with fit text and looks, «خریدم، به کمد ببر» and delete. Sample shop lines in Discover have «+ آرزوها».
- Mobile: a «آرزوها» button in Discover opens the `/wishlist` screen, which has the same features.
- The wishlist stays on the device and does not sync yet.

Checks run:

- `npm test`: 36 pass. A red work/party blouse: refused as a duplicate, looks for both occasions made of owned pieces only, a navy wish flags the owned navy piece, buying moves it to the closet with the price, alerts are off.
- Web at 375 px with sample data: a red blouse at «۱٬۲۰۰٬۰۰۰» toman for everyday and work makes 3 looks with 8 owned pieces. The first version showed only everyday looks, and was fixed to spread them across occasions. «خریدم» added it to the closet (16 → 17 pieces) with the price. The test data was restored afterwards.
- Mobile type-checks and bundles for iOS.

Not run:

- The wishlist on a device, intake from the share sheet, price-drop alerts (no authorised feed) and syncing.

**M5 Discover: recreate an inspiration photo from your closet, 2026-12-13**

- `@poosha/core/inspo`:
  - `piecesFromPhoto` makes a rough on-device guess (top, bottom and shoes colour bands of a full-length photo against its background). The user corrects or adds pieces before matching.
  - `matchCloset` finds an owned piece of the same category with the same or a close colour (Lab distance), or gives an honest no-match. `recreate` builds the look and names what it still lacks.
  - `shopMatches` returns similar items from `SAMPLE_SHOP`, a synthetic catalogue labelled «فروشگاه نمونه»: no prices, no stock, always "similar", never "exact".
- API: `POST /ai/pieces` lists the garments in a photo with a vision engine (GPT, Claude or a vision-capable Qwen). It has the same guards as `/ai/read`: sign-in, a key on the server, consent for hosted engines and a data-URL image. Categories and colours are validated on the server and again in the client.
- Web and mobile Discover replace «به‌زودی». You pick a photo, edit the pieces, see closet matches with same/close/none, save the recreated look to the Lookbook, and see labelled sample shop items.

Checks run:

- `npm test`: 35 pass. A synthetic navy/grey/black outfit reads back as top navy, bottom grey and shoes black. Matches are owned pieces only. Red trousers get the honest no-match while sample shop items stay labelled with no price. Model output with unknown categories or colours is dropped.
- API guards with TestClient: 401 without sign-in, 404 for an engine without a key, 422 for a non-data-URL image. The local qwen2.5:7b gives 503, because it is a text-only model.
- Web at 375 px with a synthetic photo (navy top, grey trousers, red shoes): pieces were read as navy/grey/red. Trousers were the same colour, the top matched a close colour (black T-shirt; the sample closet has no navy top), the red shoes got the honest no-match with «کم دارد: کفش», and sample shop items were labelled. The test data was restored afterwards.
- Mobile type-checks and bundles for iOS.

Not run:

- A real inspiration photo (the on-device guess is rough on busy backgrounds), a vision model end to end (no vision key, and the local Qwen is text-only), Discover on a device, the wishlist, price alerts and real retailer feeds (these need authorised feeds).

**M4 Collections, 2026-12-13**

- `@poosha/core/collection`: named, ordered groups of saved looks and closet pieces with an optional note.
  - Each entry is added once. The first entry is the cover until one is chosen, and moving up or down reorders without drag.
  - Deleted looks or pieces are skipped rather than shown broken, and the cover falls back to the first remaining entry.
  - `piecesIn` counts unique pieces. `shareText` makes a plain-text summary, so no photos leave the device.
- Web and mobile Lookbook have «استایل‌ها | مجموعه‌ها | سفرها». Collections show a cover grid, quick names (کپسول کاری, کمد زمستانی…), and «افزودن به مجموعه» on each saved look.
  - The collection page has add look, add piece, rename with a note, share (Web Share or clipboard on web, the system share sheet on phone), cover, ↑/↓ and remove.
- Collections stay on the device and do not sync yet.

Checks run:

- `npm test`: 33 pass. A new collection test covers add-once, cover, reorder, unique pieces, share text, a deleted piece skipped with the cover falling back, and removal.
- Web at 375 px with sample data: a saved look was added to a new collection, then 2 pieces were added, one was made the cover and it was moved up. The card showed the count, and the state matched. The ↑/↓ arrows first appeared reversed in right-to-left layout and were fixed. The test data was restored afterwards.
- Mobile type-checks and bundles for iOS.

Not run:

- Collections on the phone on a device, the share sheet on a device, and syncing collections.

**M4 Trips: several cities, an outfit per event, packing list, 2026-12-13**

- `@poosha/core/trip`:
  - A trip is a list of cities with dates. Days get a default event: «سفر» on the first day, the last day and city changes, «روزمره» otherwise. The user can change an event's occasion or add more events to a day.
  - `planTrip` picks an outfit per event from the user's own closet with the rules stylist. It uses that day's forecast when known, and favours pieces already packed so the suitcase stays small. It never repeats the previous event's outfit, and uses each exact outfit at most twice when others exist.
  - Honest no-match per event when the closet cannot dress it. `swapEvent` changes one event and keeps the rest. `packingList` lists unique pieces with how many events use each. Dates are validated (overlaps, more than 31 days).
- Weather: the forecast is optional per trip, with a consent line that only city names go to Open-Meteo. It covers up to 16 days ahead, clipped to the trip; later days show «بدون پیش‌بینی» and use the calendar season.
- Web: Lookbook has «استایل‌ها | سفرها». The trip builder takes city, from and to per stop, plus more cities. The trip page shows each day's weather and the events, with swap, occasion chips, extra events, a packing checklist and «افزودن به تقویم».
- Mobile: the same, with a builder that uses a start day and nights per city (no date picker needed in Expo Go), and screens `/trip-new` and `/trip`.
- Trips stay on the device and do not sync yet.

Checks run:

- `npm test`: 32 pass, including 4 trip tests and 1 forecast test.
  - Tehran 2 days then Shiraz 3 days, plus a dinner party: every event dressed from owned IDs, a layer on the cold Tehran day, fewer pieces than slots, and a swap that changes only its event.
  - Without shoes, all 5 events get the honest «کفش» no-match. Overlapping dates are refused. The 5-day trip gives 5 distinct outfits from 9 of 16 pieces.
  - The forecast window is clipped to 16 days, and daily parsing works.
- Web at 375 px with sample data and the live forecast (Tehran −3 to 7°, Shiraz −3 to 12°): 5 days dressed, 5 distinct outfits and 10 pieces to pack. Swap changed one day only, and an added party got its own look. The test data was restored afterwards.
- Mobile type-checks and bundles for iOS.

Not run:

- The phone trip screens on a device, trips longer than the forecast window live, and syncing trips.

**M4 Calendar: Persian month, several looks a day, monthly stats, 2026-12-13**

- `@poosha/core/calendar`: Jalali↔Gregorian conversion with the standard 33-year arithmetic, without Intl, so it is identical on web and Hermes. Also month grids starting on Saturday, month navigation and per-day entries.
- Days hold several looks. «برای امروز», planning and «پوشیدم» add to a day instead of replacing it; the same look twice on one day is ignored, and «پوشیدم» marks the matching planned look worn or logs a new one.
- Web and mobile calendars show a month grid with dots (filled = worn, outline = planned) and today outlined. Tapping a day opens a sheet: its looks, «پوشیدم» for past or present days, remove, and add from the lookbook as a plan or as worn.
- Monthly stats: outfits and days logged, the 3 most worn pieces, and the pieces owned that month but not worn. Sample items are left out.

Checks run:

- `npm test`: 28 pass, including 3 calendar tests:
  - known dates (1 Farvardin 1404 = 2025-03-21; 22 Azar 1405 = 2026-12-13), the leap 30 Esfand 1403, and a round trip every 13 days over 2024–2026;
  - 1 Dey 1405 sits in the Tuesday column;
  - two looks on one day plus a duplicate, and monthly most/least worn.
- Web at 375 px with sample data: Azar 1405 showed 22 under ی (Sunday). Logging a worn look and planning a second one on the same day gave two dots and «۱ استایل در ۱ روز ثبت شد» with the most-worn pieces. The test data was restored afterwards.
- Mobile type-checks and bundles for iOS.

Not run:

- The phone calendar on a device, and months outside 1404–1405 in the UI.

**M3 Real-model check: Qwen 2.5 7B on this Mac, 2026-12-13**

- Ollama 0.40.22 (MIT, Homebrew) runs `qwen2.5:7b` locally. It was started for this session with `ollama serve`, not as a login service. The API's default text model is now `qwen2.5:7b` (`POOSHA_LLM_MODEL` overrides it).
- Reproducible check: `node scripts/model-check.mjs qwen2.5:7b 5`. It runs the Persian work outfit (navy jacket and black shoes locked, jeans excluded) through the real model with the apps' own prompt and validator, and then checks the honest no-match.
- First run with the old prompt: 0 of 15 looks were valid. Qwen used the jacket as the top, and kept the locked pieces only in its first look. The validator rejected all of them, and no IDs were invented.
- Fixes:
  - The prompt now names categories in English, says a layer never replaces a top, allows one item per category, and repeats «EVERY look must include ALL of these IDs».
  - If the model drops a locked piece, the validator puts it back in place of the same category. That look then gets Poosha's own title and reason, so the text never names a piece that is no longer in it. Looks with unknown IDs, excluded pieces or no top are still dropped.
- After the fixes: 5 of 5 runs gave valid looks (13 of 15 looks valid in the first run after the fix), with 0 invented IDs; median time about 10.5 s, about 22 s in a later run while the Mac was busy. The jacket, shoes and no-jeans rule held in every accepted look. A closet with no shoes gets the honest no-match from the rules, and the model is not called.
- Through the API (`POST /ai/style`, sign-in overridden in TestClient): 200 in about 15 s from `qwen2.5:7b`.
- `npm test`: 25 pass, including 2 new tests (a locked piece is put back; a repaired look's text never names the replaced piece).

Not run:

- The web or phone stylist signed in against the live API with the model, the vision model (`qwen2.5vl`, not downloaded), and other phones or slower machines. The timings are this Mac's only. This is real local CPU/GPU inference, not browser inference and not a hosted provider.

**M3 Chat stylist with history, 2026-12-13**

- The stylist on web and mobile is now a chat. Each message refines the previous request instead of starting over (`@poosha/core/chat`):
  - the occasion carries over until a new one is named;
  - «بدون …» adds exclusions, and «با / همین / نگه دار …» locks pieces; a bare category word such as «کفش» means that piece of the last look;
  - «کفش را عوض کن» drops that piece of the last look, and «یکی دیگر» skips the looks already shown;
  - «از اول» starts over.
- The current locks and exclusions show as removable chips above the input, next to quick follow-ups. The reply line says what was kept, dropped and changed, and whether it came from the AI or the local rules.
- The last four user messages go to the server model as its note; returned IDs are still validated. The history (last 60 turns) stays on the device and does not sync. «گفتگوی تازه» clears it.
- Added a shared `send` icon, flipped for right-to-left.

Checks run:

- `npm test`: 23 pass. A new conversation test covers work → «بدون جین» → «با کت سرمه‌ای» → «کفش را عوض کن» → «یکی دیگر» → «از اول، برای مهمانی». It checks that locks, exclusions and the occasion carry over, that the swapped shoes are gone, that there are no repeats, and that the reset clears everything.
- Web at 375 px with sample data: the same five messages gave replies that tracked the locks and exclusions, with matching chips. The 10 bubbles survived a reload. The test chat was cleared afterwards.
- Mobile type-checks and bundles for iOS.

Not run:

- The phone chat on a device (keyboard and scrolling), and the chat through a real model.

**M3 Today: weather and like/dislike learning, 2026-12-13**

- Weather (web and mobile Today):
  - The first time, Today asks whether to match clothes to the profile city's weather. Nothing is fetched until the user taps «بله», and «خاموش» turns it off.
  - Uses Open-Meteo (free, no key). Only the city's built-in rounded coordinates are sent; there is no GPS and no geocoding call. 20 Iranian cities are built in (`@poosha/core/weather`); another city shows no card.
  - Cached for an hour. A failed fetch leaves the calendar season in place.
  - The rules stylist uses the feels-like temperature: below 14° it prefers a layer, above 26° it avoids layers, and winter and summer pieces are weighted to match. The reason line mentions cold, heat or rain.
- Like/dislike (web and mobile): 👍 and 👎 on today's look update a taste profile, stored in the profile so it syncs.
  - Each vote changes the score of each garment in the look by ±0.5, and of each colour pair by ±1, capped at ±6.
  - 👎 also hides that exact look from now on, on Today and in the stylist.
  - The taste profile is used by Today and the stylist (rules and the server model's fallback).

Checks run:

- `npm test`: 22 pass, including 3 new tests.
  - A cold day puts a layer in the top look and a hot day leaves it out.
  - 👎 hides the exact look, and three 👍 move a liked look to first place.
  - Open-Meteo parsing works, the URL carries only the city, and an unknown city gives no URL.
- Web at 375 px with synthetic sample data: after «بله», live Open-Meteo showed Tehran 6°, feels like 2°, partly cloudy. The top work look added a beige trench, and its reason said «با رویه برای هوای سرد». 👍 and 👎 saved the taste profile and hid the disliked look, and the weather card persisted after reload. The test browser's profile was reset afterwards.
- Mobile type-checks and bundles for iOS.

Not run:

- The phone Today on a device, a hot or rainy day live, and the taste profile syncing between two devices.

**M2 AI engines for photos and reading, 2026-12-12** (the user found the classical Prettify too weak and asked for on-device, paid GPU and GPT/Claude/Qwen options)

- Review now has an engine panel. The free on-device method stays the default, and nothing changes unless the user picks an engine and taps «اجرا».
  - Photo cleanup: the on-device ISNet model (web only), GPU BiRefNet and Qwen Image Edit on fal.ai, and GPT Image on OpenAI.
  - Reading the garment (name, type, colour, occasions): the server's own Qwen, GPT or Claude. Claude only reads; it cannot make images.
- Every hosted engine is off until its key is set on the server in the API's environment:
  - `POOSHA_OPENAI_KEY`: GPT reading and GPT Image cleanup.
  - `POOSHA_ANTHROPIC_KEY`: Claude reading.
  - `POOSHA_FAL_KEY`: GPU BiRefNet and Qwen Image Edit.
  - Optional: `POOSHA_LLM_HOSTED=1` when `POOSHA_LLM_URL` is a hosted Qwen, so photos need consent. `POOSHA_OPENAI_URL` and `POOSHA_ANTHROPIC_URL` can point at a LiteLLM proxy; model names can be overridden with `POOSHA_OPENAI_VISION_MODEL`, `POOSHA_OPENAI_IMAGE_MODEL` and `POOSHA_ANTHROPIC_MODEL`. `GET /ai/engines` lists only engines that have keys and never returns keys.
- `POST /ai/clean` and `POST /ai/read` need sign-in, accept only image data URLs, and refuse a hosted engine with 403 unless the request carries the user's consent. The review shows a consent box naming the services, and the run button stays off until it is ticked.
- Each item shows which engine made its photo and reading. A failed engine shows the error and keeps the on-device result.
- On-device model: ISNet general-use (Apache-2.0, about 170 MB) on onnxruntime-web (MIT), WebGPU when available, otherwise WebAssembly. The weights are not in the repository: `npm run fetch-model -w @poosha/web` downloads them into `apps/web/public/models` (gitignored). The phone offers only server engines, because Expo Go cannot load the model; it needs a custom build.

Checks run:

- API via TestClient: engines list only key-holding engines; no sign-in → 401; hosted engine without consent → 403; engine without key → 404; non-data-URL image → 422. No paid or external call was made.
- Web at 375 px with the local API: the panel showed the free defaults and Qwen; running Qwen without sign-in showed the error on the item and kept the on-device result. The browser's API setting was reset afterwards.
- `npm test` 19 pass; web and mobile type-check; mobile bundles for iOS.

- On-device model, 2026-12-12: weights downloaded with `npm run fetch-model` (178,648,008 bytes, SHA-256 `60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a`). In Node (onnxruntime-web, WebAssembly, 1 thread) on 3 synthetic 720×900 photos, the garment-mask overlap (IoU) with the true shape was:
  - navy jacket on a wood floor: ISNet 0.990, old method 0.976;
  - white shirt on a light sheet: ISNet 0.934, old method failed;
  - black shoes on a patterned rug: ISNet 0.985, old method 0.865.
  - About 6.5 s per photo. ISNet kept part of a hard drop shadow on the white shirt.

Not run:

- The on-device model in a real browser: the hidden preview tab stalled, and inference currently runs on the page's main thread, so the page freezes while it works. A Web Worker would fix that.
- Any hosted engine with a real key, cost or speed per photo, real garment photos, and the phone's engine panel on a device.

**M2 Prettify, on the device, 2026-12-12** (the user chose on-device over a paid GPU server)

- Every successful cut-out also gets a catalogue-style picture. The steps:
  - The garment is straightened when its main axis tilts 2–20°.
  - The light is evened out: a linear brightness gradient across the item is removed and its average colour kept.
  - Edge pixels take the garment's own colour, so no background fringe remains.
  - The item is centred on a light 4:5 tile (480×600) with a soft contact shadow.
- Review has three choices per item: مرتب‌شده (default when the cut-out is confident), بدون پس‌زمینه, and عکس اصلی.
- Classical image processing in `@poosha/core/prettify`: no model weights and no network, so it runs on the web and in Expo Go. It does not redraw creases or hidden parts. An on-device segmentation model could later improve edges on busy backgrounds; that needs licence and size review first.

Checks run:

- `npm test`: 19 pass, including 3 prettify tests:
  - a 12° tilt is measured and corrected, and an upright item is left alone;
  - a strong left-to-right lighting gradient is reduced by more than 60% with the average colour kept;
  - the output is an opaque 4:5 tile with the plain ground in the corners and no dark halo from a dark floor.
- Web at 390 px: 4 synthetic photos (tilted 5–12°, uneven light, 3 backgrounds) were processed in about 0.65 s in all. All were straightened exactly and review defaulted to مرتب‌شده. Nothing was saved.
- Prettify takes about 17 ms per cut-out in Node.
- Mobile: type-checks and bundles for iOS.

Not run:

- Real garment photos.
- The phone review on a device.

## Product, business, and technical roadmap

| Phase / state | Product | Business | Technical exit gate |
| --- | --- | --- | --- |
| **P0. Scope · Complete** | Persian RTL; benchmark Alta on mobile. Prioritize capture → first outfit → save. | Initial audience: people in Iran who want more use from clothes they already own. | Record what shipped locally versus on the Site; retain a no-key path. |
| **P1. Closet · Partial** | Camera/bulk intake, editable confirmation, lookbook, and receipt/product-link intake work locally (manual product-link intake). No artificial cap on closet size. | Recruit a small opt-in cohort; measure intake time and time to first saved outfit. | Clean baseline imported. On real iOS and Android browsers, confirm an edited garment, reload, and reopen it. Track import failures and two-tab consistency. |
| **P2. Stylist · Partial** | Persian occasion prompts, locked pieces, exclusions, owned-item substitutions and honest no-match work locally. Qwen text styling shipped privately. | Track saved and actually worn outfits, repeat use, and cold/warm latency before a pricing test. | Finish real browser inference on fixtures; measure time, memory and caching. Keep the labeled rules fallback. Live photo vision via LiteLLM is not verified: run only with explicit consent and approved credentials, verify model provenance, and reject invented IDs. |
| **P3. Inspo & shopping · Partial** | Local inspiration boards, outfit comparison, missing-piece recommendations and sample catalog work. Real photo-to-closet/catalog matching and virtual try-on are open. | Pilot a small set of authorized Iranian retailers with real stock and prices. Keep affiliate and sponsored ranking off until feed quality and attribution are proven. | Use consented images and authorized feeds; reject stale stock and ambiguous currency. Define an honest no-match and verify top results. Prototype try-on only with an approved engine and clear image consent. |
| **P4. Accounts & data · Partial** | Local beta has accounts, recovery, recipient-bound sharing, backup, export and deletion. | Invite beta users gradually; define support and ownership for data requests. | Verify two-account isolation, save/reopen, revoke, backup/restore and deletion on the intended host. Keep preview storage isolated; never silently migrate or wipe a closet. |
| **P5. Private beta · Partial** | Owner-only preview exists. Complete Alta comparison screen by screen: Today, Closet, Stylist, Planner, and Profile; include empty/error states. | Track activation, first saved look, weekly return, suggestions worn, and cost per active user with opt-in aggregate metrics. | Ship a reproducible build tied to a commit, check key mobile flows, and verify an access-preserving rollback. |
| **P6. Production · Not started** | Ship parity blockers first; keep unsupported features visibly off. | Use free core styling; test affiliate commission from confirmed purchases first, then consider paid features or clearly labeled sponsorship. | Require licensed assets, verified feeds, consent and deletion, operational monitoring, backup recovery, and a release go/no-go. No automatic public deployment. |

## What to do next

1. Reproduce the public build and keep local and signed-in wardrobe storage isolated.
2. Verify real Qwen browser inference on a synthetic closet, then run one real-phone RTL capture → save → reload → outfit check. Measure download size, latency and fallback; keep unsupported capabilities labeled.
3. Close the live AI and retail dependencies, then run a small private beta and review the production gates.

Alta references: [Guide](https://www.altadaily.com/guide), [feature walkthrough](https://www.altadaily.com/blog/alta-main-features), and [closet scanner](https://www.altadaily.com/blog/closet-scanner). Benchmark against the actual screens and flows. A local substitute or a fixture does not establish parity.
