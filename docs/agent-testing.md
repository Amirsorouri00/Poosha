# Testing the expert agents

How to try each trained agent, what a good answer looks like, and how I read the quality log afterwards. The plan behind
these agents is [agent-experts-plan.md](agent-experts-plan.md). Every number below comes from the laptop runs listed in
"What was run"; none of them is a phone measurement yet.

## Before you start (laptop)

1. Postgres (Docker) and the Poosha API on port 8000, as usual.
2. The agents service on port 8110:

   ```bash
   ~/PooshaModels/agents-venv/bin/python -m uvicorn server:app --app-dir apps/agents --host 127.0.0.1 --port 8110
   ```

   `curl localhost:8110/agents` lists each trained agent with its version, licence and test scores.
3. The phone and laptop on the same Wi-Fi, and the app pointed at the laptop as before.

The phone app only talks to the API on 8000; the API forwards `/agents/*` to 8110. If 8110 is off, every agent falls back
to the rules that were there before, and the app says so instead of failing.

## Where each agent runs today

| Agent | What it does | Phone (dev build) | Laptop | Rules fallback |
|---|---|---|---|---|
| A3 attribute reader | Photo → category, colour, season, style, fine type | exported (.pte), loads once a dev build exists | yes | old colour/shape rules |
| A1 garment detector | Photo of several clothes → a box and category per piece | exported (.pte) | yes | draw boxes by hand |
| A2 piece cut-out | Crop around one piece → mask of that piece only (not its neighbours) | exported (.pte) | yes | Apple's lift (iPhone) or the rules cut-out |
| A4 similar items | Garment photo → 256-number vector for «مشابه» | exported (.pte) | yes | none |
| B4 phone stylist | Closet + request → looks (IDs, Persian title, reason) | 469 MB, opt-in on T3 phones | – (the 3B stylist runs behind the API) | the rules stylist |
| B5 shop tagger | Shop product title → category and colour | – | yes | the word rules (B5 is off in the crawler) |
| B10 style profile | Closet photos → sporty / formal shares | JSON head (runs in the app) | yes | colours only |
| B1 request router | Persian/English request → intent + slots (date, occasion, colour, exclusions…) | exported (.pte) | yes | keyword rules |
| B3 outfit harmony | 2–8 pieces → how well they go together (0–100%) | exported (.pte) | yes | none |
| B8 size advisor | Height, weight, sizes → best size | – | yes | none |
| B9 text check | Persian comment → ok / offensive | exported (.pte) | yes | the word filter in @poosha/core |

In Expo Go every agent runs on the laptop. In the development build (see "On-device agents") A3, B1, B9 and B3 run on the
phone itself.

## How to test each agent

Open **Profile → عامل‌ها (Agents)**. The lab lists every planned agent, where it would run on this phone (tier T1–T3)
and, for trained ones, their test scores. Tap a trained agent to try it. After every answer tap **درست بود** (right) or
**اشتباه بود** (wrong); that verdict is what I measure. Tap **ارسال گزارش‌ها به لپ‌تاپ** at the end to send the log now
(it also sends itself every 20 events).

### A3 attribute reader
- **In the lab:** pick a photo of one garment. You get category, colour, season, style and fine type with confidences.
- **In the real flow:** add photos as usual (Closet → +). The review screen now shows "تشخیص: A3 (لپ‌تاپ، ۸۷٪)" under
  each item. Fix anything wrong and save; the fix is logged as an edit, with the right value.
- **Try:** a plain T-shirt on a bed, a dark coat on a hanger, jeans folded, shoes on the floor, a scarf, a ring, your
  beige set photo (several pieces: A3 reads only the main one, so expect the dress or jacket), and something that is not
  clothing (a mug). For the mug it should say "لباس نیست".
- **Known weak spots:** colour is the weakest head (~71% on the test split), especially beige/cream/white and navy/black;
  photos with a person in them are harder than product shots, because it learned from product photos.

### A2 piece cut-out
- **In the real flow:** Closet → + → «چند لباس در یک عکس», pick a photo where pieces touch or overlap (the beige set:
  jacket on a hanger over the dress, sandals at the hem). Keep A1's boxes and tap «بررسی». Each piece's picture should
  show that piece alone on a clear background; before A2, the jacket's picture kept a strip of the dress.
- **What I read in the log:** an `a2-cutout` call per piece with `fg` (share of the crop kept) and where it ran; if a
  piece's picture is wrong, delete or edit it and tell me which one.
- **Known weak spots:** its mask is coarse (64×64), so thin straps and chains can be cut; when Apple's lift and A2
  disagree on a thin part, the app keeps only what both kept.

### B4 phone stylist
- **Turn it on:** Profile → عامل‌ها → «دانلود و روشن کردن» (only on T3 phones; about 469 MB from the laptop, keep the app
  open until the line says it is active).
- **Try:** the stylist chat with a work outfit, navy jacket and black shoes locked, jeans excluded. Replies made on the
  phone are labelled «هوش مصنوعی روی گوشی». Ask for something your closet cannot make (a dress when you own none): it
  should say no look is possible.
- **What I read in the log:** `b4-stylist` calls with how long they took and whether the looks passed the validator.

### B10 style profile
- **Try:** Profile → ویرایش نمایه. Under «سبک‌های محبوب» a line «پوشا از کمدت حدس می‌زند: …» appears after a few seconds
  (it reads up to 24 closet photos). Tell me whether the sporty and formal shares match your closet.
- **Known weak spots:** only sporty and formal are read from photos; it learned from product photos, not worn clothes.

### B1 request router
- **In the lab:** type a request, e.g. «پنجشنبه عروسی دارم، یه تیپ بده ولی جین نباشه». Expect intent `style_request`
  with occasion «عروسی», date «پنجشنبه», exclude «جین».
- **Try** each kind: a trip («هفته بعد میرم شمال، چی ببرم؟»), a shopping search («یه کیف قهوه‌ای زیر ۲ میلیون»), logging
  wear («امروز کت سرمه‌ای رو پوشیدم»), laundry, weather, try-on, and something off-topic («بلیط سینما بگیر») which should
  be `out_of_scope`. English works too.
- **Known weak spots:** its training sentences are mostly made from templates; colloquial spelling and long sentences
  with two requests are where it will miss.

### B3 outfit harmony
- **In the lab:** select 2–6 pieces from your closet and tap «سنجش هماهنگی». Try a set you like, then swap one piece for
  something clashing (e.g. sports shoes with a formal suit) and see the score drop.
- It uses each piece's category and colour (and the photo when the laptop has it); pieces without photos still work.
  AUC 0.82 with photos and 0.74 without, on 29,538 held-out Polyvore outfits (0.5 is chance). The phone uses category and
  colour only.
- **Known weak spots:** it learned from Polyvore (Western fashion sets), so it knows nothing about hijab-specific layering.

### B8 size advisor
- **In the lab:** enter height, weight and the sizes on offer. You get the most likely size to fit, and for each size
  the chance it is small / right / large.
- **Weak, demo only.** On 19,254 held-out RentTheRunway reviews it ranks "fits" barely above chance (AUC 0.58; 0.67
  for "too small"). Height, weight and size alone do not predict fit well; it needs your own kept and returned sizes and
  each brand's size chart. US dress sizes only. Test it to see the flow, not to judge quality.

### B9 text check
- **In the lab:** type a normal comment («چه ست قشنگی») and something rude. Flags go to the moderation queue for a human;
  it never deletes anything by itself.
- **Known weak spots:** 88% accuracy, 84.5% precision and 75% recall on 1,082 held-out Pars-OFF posts: it misses about one
  insult in four. Pars-OFF is political Twitter, so fashion-specific rudeness («عجب تیپ مزخرفی») and short insults
  («تو یه آشغالی») slipped through in my checks. The word filter in @poosha/core still runs before it.

## What I watch afterwards

On the laptop:

```bash
apps/api/.venv/bin/python scripts/agents/report.py --days 7
```

For each agent it prints calls, where they ran, fallbacks, median latency by phone tier, and your verdicts: kept rate
(right), edited (wrong, with the field and the value you chose), and confident misses (wrong answers with high
confidence, the most useful ones to fix). The log holds the agent's output, its confidence and a fingerprint of the
input, but never your photos or the text you typed, and the device ID is random.

## On-device agents (development build)

Expo Go cannot load ExecuTorch, so the phone models need Poosha's own development build. It is set up (react-native-executorch,
iOS 17 minimum, generated project in `apps/mobile/ios`, not committed). Once Xcode is selected:

```bash
cd apps/mobile && npx expo run:ios --device
```

Pick your iPhone from the list (connected by cable, Developer Mode on, your Apple ID signed in under Xcode → Settings →
Accounts; a free Apple ID works, and the app then expires after 7 days). First launch: the app downloads the phone models
from the laptop (A3 about 14 MB, B1 and B9 about 100 MB each before int8) while on the same Wi-Fi, and keeps them. From then on:

- The Agents screen shows **گوشی** (phone) for A3, B1, B9 and B3 if your phone is tier T1 or higher.
- Turn the laptop off and try them again: they still answer, labelled "(phone)" in the result line.
- The quality log records `ran_on: phone` and your phone's tier, so I can compare phone and laptop answers and speed.
- The library's download analytics are switched off in code; nothing goes to its vendor.

## Not yet possible

- **Android:** needs Android Studio and an Android device or emulator: `npx expo run:android`.
- **Agents still waiting:** B7 receipt reader, and the GPU-server agents (Prettify, try-on, avatar, runway).
