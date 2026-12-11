# Poosha: full Alta-parity implementation plan

Goal: build the complete feature set, UX quality and AI behaviour of Alta in Poosha. The app is Persian-first and right-to-left, with its own branding and assets. Mobile (Expo) is the primary product. Web (Next.js) has the same features. FastAPI plus AI workers run behind both. Status for each item lives in README.md.

Source of the feature list: altadaily.com (home page, guide, feature, scanner, Prettify, avatar, trip, community and AI-shopping posts), read 2026-12-11. Their download page returned 404 and the in-app tab order is not published, so we benchmark against the real app on a phone before calling any screen done.

## 1. Feature inventory → Poosha scope

| # | Alta feature | Poosha implementation | AI / service (free-first) |
|---|---|---|---|
| F1 | Sign in: Google, Apple, email | Email + OTP (phone/SMS for Iran), Google, Apple; terms/privacy consent | FastAPI auth, JWT + refresh |
| F2 | 2-min onboarding quiz, style goals («بیشتر از لباس‌هایم استفاده کنم»…) | 6–8 animated steps: goals, style, occupation/activities, body/fit, brands & budget, city | — |
| F3 | Closet upload: photos, bulk, selfie/fit pic, product link, receipt, catalog search | All six intake paths, bulk queue with progress, edit-confirm screen | Workers below |
| F4 | **Closet Scan**: live camera, hold items up, ~100 items / 5 min | Live camera; frame-stability detection; auto-capture → queue | On-device detector + server Prettify |
| F5 | **Prettify**: background removal, wrinkle/shadow cleanup, product-style shot; split a full-outfit selfie into items | Cutout + white/studio background + shadow + crop; multi-item split | BiRefNet / RMBG (check licence) or rembg; SAM 2 + clothing segmenter (SegFormer-clothes) for splitting |
| F6 | Auto-tagging: category, colour, season, dress code | Tags + Persian names; user reviews | Qwen2.5-VL-7B (Apache-2.0), dominant-colour extraction |
| F7 | Closet browse: categories, sort most/least worn, build outfit around a piece | Storefront grid, filters, sort, multi-select "استایل با این‌ها", item detail with wear stats, cost per wear | — |
| F8 | Home: daily outfits from closet + weather + profile; like/dislike; avatar button; friends' logged looks on top | Today feed: weather card, 3–5 swipeable looks, 👍/👎 that update the style profile, "wear today", friends' strip | Open-Meteo (free, no key); stylist LLM |
| F9 | "Ask Alta anything" search; toggle to shopping mode | Chat-style stylist with history, locks/exclusions, closet vs shopping toggle, avatar preview | Qwen2.5-7B-Instruct via vLLM/Ollama; strict ID validation (exists) |
| F10 | Calendar / log: multiple looks per day, monthly most/least worn, planned avatar outfits | Persian (Jalali) month calendar, log from photo or saved look, monthly stats, plan ahead | — |
| F11 | Trips: multiple destinations, dates, itinerary events, weather-aware outfits per event, packing list, lookbook, avatar preview, swap | Trip builder → itinerary → outfits per event → checklist packing → shareable trip lookbook | Open-Meteo forecast/climate; stylist LLM |
| F12 | Inspo / Discovery feed; tap a look → closet matches + shopping matches; upload your own inspo | Feed + upload; "recreate from my closet" with honest no-match; similar products | CLIP/SigLIP embeddings (open) + vector search (pgvector) |
| F13 | Wishlist: save from web/community, price-drop alerts, style wishlist with closet before buying | Wishlist with share-sheet/link intake, "how it fits my closet" looks, price-drop push (authorized feeds only) | Merchant-feed poller |
| F14 | AI shopping search tuned to taste/budget | Shopping mode over **authorized Iranian retailer feeds** only; never invent price/stock | Embeddings + LLM reranker |
| F15 | Lookbooks / collections (capsules, seasonal edits) | Collections with covers, reorder, share | — |
| F16 | **Avatar ("Alta Ego")**: from face photo, body photo, height/weight, skin/hair, poses, tuck preference; tap Avatar on any outfit | Avatar setup wizard; render any outfit on the avatar; poses; saved renders | Hardest piece. Open try-on models (IDM-VTON, CatVTON, OOTDiffusion). **Most are licensed for non-commercial use only**, so we need a licence review or a commercial engine. Needs a GPU. |
| F17 | Community: follow, view friends' closets, comment, restyle a friend's outfit, feed, weekly Top 100, title + location on outfits | Profiles, follow, feed, comments, "restyle", leaderboard, reports/blocks/moderation | Image moderation model |
| F18 | Privacy: public / friends / private profile, closet, avatar | Per-object visibility; export and delete (exists in prototype) | — |
| F19 | Partners: closet concierge (TaskRabbit), resale (Poshmark) | Later: Iranian equivalents (e.g. Divar/Sheypoor resale listing export) only with agreements | — |
| F20 | Notifications | Push (Expo) for daily look, trip reminders, price drops, social | Expo Push |

## 2. Architecture

```
apps/mobile   Expo (expo-router, Reanimated, expo-camera, expo-image, FlashList), primary client
apps/web      Next.js app with identical features + marketing/landing
apps/api      FastAPI · Postgres + pgvector · S3-compatible storage (MinIO locally) · Redis queue
apps/worker   Python AI workers (Prettify, tagging, segmentation, embeddings, try-on) on a GPU box
packages/core shared domain, rules stylist, LLM contract and validation (exists)
packages/ui   design tokens, icons, Persian typography; RN + web primitives
packages/api-client  typed client generated from FastAPI OpenAPI
infra/        docker-compose for local; deployment later, with release approval
```

Everything works without the GPU: if a worker is down, intake saves the raw photo, the stylist uses the rules engine, and the avatar is hidden with a label.

## 3. Design system (custom, not Alta's)

- Language: editorial fashion. Warm ivory, deep ink and one accent. Vazirmatn plus a display face. Product-style garment tiles on clean backgrounds (these depend on Prettify).
- Motion: spring transitions between screens, swipeable look cards, haptics, skeleton loaders, polished empty and error states.
- Navigation (5 tabs, RTL): **امروز** (Today) · **کمد** (Closet) · **استایلیست** (Ask, centre) · **کشف** (Discover/community) · **من** (Profile: lookbooks, calendar, trips, wishlist, settings).
- Deliverable before coding screens: Figma-quality mock-ups of every screen in a design artifact for approval.

## 4. Milestones (each ends with a working build you can open)

| M | Scope | Done when |
|---|---|---|
| **M0 Foundation** (≈1 wk) | expo-router, packages/ui, Postgres/MinIO/Redis compose, auth (email OTP + Google), typed API client, sync | Sign up on phone and web, closet syncs between both |
| **M1 Design** (≈1 wk, parallel) | Full screen mock-ups + tokens; onboarding flow | You approve the look |
| **M2 Closet + Prettify** (≈2 wk) | F3–F7: all intake paths, bulk queue, Closet Scan, Prettify, auto-tag, review UI, closet grid/sort/detail | 30 synthetic photos → clean product tiles with correct tags |
| **M3 Stylist + Today** (≈2 wk) | F8–F9, weather, like/dislike learning, chat stylist with history, Qwen 7B server | Persian work outfit check (locks/exclusion/honest no-match) through the real model |
| **M4 Calendar, Lookbooks, Trips** (≈2 wk) | F10, F11, F15 | Multi-city trip → per-event looks + packing list |
| **M5 Discover, Wishlist, Shopping** (≈2 wk) | F12–F14, embeddings, authorized feeds | Inspo photo → closet matches + labeled shop matches |
| **M6 Avatar / try-on** (≈3 wk) | F16 | Outfit rendered on your avatar in < 30 s on the GPU box |
| **M7 Community** (≈2 wk) | F17–F18, moderation, leaderboard | Two accounts follow, comment, restyle; privacy respected |
| **M8 Notifications + polish + beta** (≈2 wk) | F20, performance, accessibility, store builds (TestFlight/APK) | Private beta checklist in README P5 |

Testing stays minimal, as you asked: core stylist tests, one end-to-end smoke test per milestone on a phone viewport, and model-output validation.

## 5. Decisions needed from you

1. **GPU hosting.** Prettify, the vision models and the avatar need a GPU (≈ one 24 GB card, e.g. a rented RTX 4090/A10 for roughly $150–400 a month, or your own machine). Free LLMs still need hardware. Without one, M2/M6 run only on a local Mac, slowly.
2. **Try-on licence.** The best open try-on models are non-commercial. Options: use them for the private beta only, licence a commercial engine, or build on permissively licensed parts.
3. **Sign-in for Iran.** Is phone OTP (Kavenegar or similar SMS provider) the primary sign-in? Google and Apple sign-in may be unreliable there.
4. **Retail partners.** Which Iranian stores will give authorized feeds (Digikala Fashion, Modiseh, etc.)? Without feeds, shopping stays labeled sample data.
5. **Social scope at launch.** Include community (moderation burden) in the first beta, or defer it to after M6?
