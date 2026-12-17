# Poosha on Expo · Journey guide

| Today · امروز | Add · افزودن | Stylist · استایلیست |
| --- | --- | --- |
| ![Today with an empty wardrobe](preview/home.png) | ![Wardrobe intake options](preview/add.png) | ![Stylist composer](preview/stylist.png) |

These are captures of the Expo web build at 440 × 956. The default guest wardrobe starts empty. A piece without a photo uses its color. The reference archive and testing fixtures stay out of the app.

## Run on a phone

On this Mac, open **Start Poosha.command** in the checkout. For a fresh checkout, use a current Node 22 LTS or newer with npm and run the following from the root.

```sh
npm ci --ignore-scripts
npm run dev:mobile
```

Connect the phone and Mac to the same trusted Wi-Fi. Scan Metro’s QR code with an Expo Go version supporting SDK 58. Press **w** in the terminal to open the Expo browser version. Stop with **Ctrl+C**. The guest closet, rules stylist, manual fitting, calendar and trip planner work without a server or model. The separate Next.js client uses `npm run dev:web`.

### A first session

1. Tap **+ → Pick from photos** and choose a top, trousers and shoes photographed separately on a contrasting background. Review the cutout and labels. Tap a category to confirm or correct it, then save. Reopen **Closet** after a reload and check your photos.
2. Open **Home** and tap the stylist prompt. Select a piece, change category or search, then confirm the selection. Ask for **برای جلسه کاری فردا، بدون جین**. Try a combination your closet cannot supply to see the missing pieces.
3. Open an outfit in the studio. Keep a piece fixed while changing the others. Try **Try on me** with a full-length picture or use the flat lay. Save an owned look to **Profile → Looks** and schedule it in the calendar.
4. In **Closet → Wishlist**, add a piece with a photo, name and optional price or link. Style it with your wardrobe. Choose **I own this** and confirm only after buying. This removes the wish and adds the garment.
5. In **Profile → Trips**, choose stops and activities. Swap an outfit, check off a packing item and revisit the trip.

## Optional local API

The launcher starts Metro only. For sign-in, sync, community and shop endpoints, run FastAPI in another terminal. The prepared checkout has a Python environment. For a fresh copy, install it first with Python 3.11 and uv.

```sh
uv venv --python 3.11 apps/api/.venv
uv pip install --python apps/api/.venv/bin/python -r apps/api/requirements.txt
```

For browser testing on this Mac, start the API from the repository root.

```sh
cd apps/api
.venv/bin/python -m uvicorn poosha_api.main:app --host 127.0.0.1 --port 8000
```

Use localhost port 8081 for the Expo browser origin. For a phone on a private test network, change the API bind address to `0.0.0.0`. The app uses the Metro host on port 8000. Override with `EXPO_PUBLIC_POOSHA_API=http://<Mac-LAN-IP>:8000` when starting Metro if needed. Keep that address stable when testing synced media. Set `POOSHA_CORS` to the actual browser origin if using a different port or host.

Default development mode uses SQLite and prints one-time codes in the API terminal. A loopback client can also receive the code in the response. Leave delivery credentials unset. Use test accounts and non-sensitive data. Signed-in media sync uploads to the configured server. Local HTTP and static media URLs need protection before public use. Keep the dev server off public networks.

Guest data stays separate. After sign-in, explicitly copy guest garments from the profile if desired. The copy leaves the guest closet on the device. Wardrobe, looks, plans, profile, wishlist, trips and collections sync by account. The server rejects duplicate records and mismatched IDs and returns the newer record for a stale write. Local teaching examples, help attachments and fitting previews stay on the device. Existing unscoped mobile data is assigned once to the session active at upgrade.

## Reference coverage

The supplied archive contained 37 current captures, 62 earlier images and 12 storyboard frames. The four original videos were referenced separately. Screen numbers below correspond to the current captures. Each row explains what to try and where the interaction differs. Stills cannot establish animation timing or every branch.

| Capture | Poosha path and behavior | Boundaries |
| --- | --- | --- |
| 6081, 6096 | Today, occasion suggestions, weather, reactions, wardrobe prompt, calendar, profile and friends | Weather is opt-in. Friends require sign-in. Profile is the fourth tab and includes Looks and Trips. |
| 6082–6085 | Stylist conversation, refinement, closet and wish picker, persistent selection across filters and empty searches | Rules work locally. Use Discover for a reference image. Voice entry uses system dictation. |
| 6086 | Activity links back to saved products, looks, plans and concierge previews | Local history and optional device reminders. Remote push delivery is outside this build. |
| 6087–6090 | Outfit studio, add, hide, lock, regenerate, flat lay, title, notes, date, place and try-on | Owned looks can be saved and scheduled. Wish pieces can be previewed before buying. |
| 6091–6093 | Add from camera, system gallery, multiple crops, closet video, product link, brand, pasted receipt or manual entry | Native scan analyzes recorded frames. Receipt entry takes text. Brand results need an authorized catalog. |
| 6094–6095 | Review photo, cleaned image or cutout. Edit name, color, season, occasion and category. Find a brand or choose no brand. | Ten inventory choices including suits. Jewelry and other pieces keep their labels while using the accessory slot for styling. |
| 6097–6098 | Closet search, counts, filters, favorites, wear sorting, multiple selection, styling, editing and removal | A manual entry may have only a color. |
| 6099–6105 | Wishes, recent views, sorting, filters, product photo, price and link, similar pieces, styling, try-on and confirmed transfer | User-entered details work offline. Merchant comparisons depend on feed coverage. |
| 6106–6110 | Discover products, brands, looks or people. Follow a brand, switch items and looks, inspect components, share and try on. | Personal runway combines actual wardrobe and wish pieces. Social actions live on community posts. No promotional runway footage is bundled. |
| 6111–6112 | Compare a full-length picture with a look. Tap to position, resize, hide or reset layers. Switch between manual fitting and flat lay. | This is a visual preview. Render progress, retry and gallery require the optional model, sign-in and consent. It cannot predict size or fit. |
| 6113–6114 | Shop detail, similar items, category filters, sharing, external purchase link, save and undo | No checkout or price alerts. The API hides unavailable listings and dates that are missing, future or more than seven days old. |
| 6115–6116 | Profile photo, avatar, name, city, Instagram, style and fit preferences, counts, sharing, looks and trips | Preferences can be completed later. Account and follower features require the API. |
| 6117 | Help topics, question composer, image attachment, clear history | Local automated answers only. No human support request is dispatched. |

### Additional reference groups

- **01–02, onboarding and core.** Start as a guest. Add preferences in profile. Use the Jalali monthly log to track wear, browse closet statistics, save looks to collections or match a reference image against the closet. Review the suggested pieces before using them.
- **03–05, closet scan, Prettify and dressing room.** Select several photos or crop up to six pieces from a single outfit. Compare the original with available cleanup options. Heavy image completion and CatVTON rendering are optional. Manual placement works with personal photos.
- **06, travel.** Choose destinations and itinerary activities. Review suggestions, swap pieces or looks, filter the packing checklist, mark packed items and add plans to the calendar. Live forecasts depend on network availability.
- **07–09, shopping, community and runway.** Use a saved wish as a starting point. In the signed-in community, use profiles, privacy, following, friend posts, comments, reports, restyling and the weekly Top 100. Open **Discover → Runway** for local combinations. Retailer data requires an [authorized feed](shop-feeds.md) in the API catalog directory.
- **10, concierge.** Choose a city, wardrobe size and date. Review the plan, revisit it through Activity, cancel it or add photos yourself. This preview makes no appointment.
- **12–13, store screens and video frames.** These overlap the onboarding, wardrobe browsing, styling, dressing room and cleanup flows. The app uses original Poosha screens and typography.

## What learns on the laptop or phone

Basic segmentation, color extraction and silhouette rules run locally. A small nearest-neighbor classifier learns from category taps on saved photos with usable segmentation. It retains up to 160 shape vectors and labels per local profile. It skips distant or conflicting examples and falls back to the original rules. Reset the learned examples in profile. A brand suggestion comes from the user's saved brands.

No neural weights were trained or downloaded for this change. A synthetic silhouette test is useful for detecting regressions. Real garment accuracy still needs a labeled set with unseen photos, varied backgrounds and several examples per category. Keep corrections separate from evaluation photos. Measure per-category mistakes and how often the classifier abstains before enabling more automation.

## Verification · 2026-12-17

macOS, Node 26.13.1, Python 3.11.18, SQLite, Expo SDK 58 and Chrome in a Persian 440 × 956 viewport.

| Command or check | Observed |
| --- | --- |
| `npm ci --offline --ignore-scripts --no-audit --no-fund` | Clean workspace install from the local cache |
| `npm test` | 51 passing. Synthetic photo suite classified 29 of 30. Includes correction, abstention, inventory transfer, locked items, impossible matches, sync and deletion tests. |
| `npm run check:mobile` and `node_modules/.bin/tsc -p apps/web --noEmit` | Both passed |
| `cd apps/api && .venv/bin/python -m unittest discover -s tests -v` | Two passing. Account isolation, stale writes, deletions, validation and shop freshness. A Starlette TestClient deprecation warning remains. |
| `npm run export:mobile -- --max-workers 3` | Web, iOS and Android exported. Native bundles compiled to Hermes bytecode. |
| `npm run dev:mobile -- --localhost --port 18651` | Metro reported running at its status endpoint |
| Browser with synthetic input | Photo chosen, category changed, renamed, saved and reopened after reload. Wish moved to closet. Manual look saved and planned. Trip created. Profile saved. Help, receipt, concierge, runway and manual fitting exercised. |
| Rules stylist | A navy jacket and black shoes remained in all three work looks with jeans excluded. Results used owned IDs. |
| Browser with a test catalog | Product, save, undo, brand follow, looks and styling from a wish exercised |
| Browser with temporary FastAPI and SQLite | First account had zero garments, then four after confirmed guest copy. A second account had zero. Community opened. |

Physical iOS and Android devices, native gestures, camera and video capture, notification delivery, large storage batches, real-world label accuracy, live retailer inventory, full multi-user moderation, live travel weather and model-generated fitting remain unverified. No hosted provider or paid inference was used.
