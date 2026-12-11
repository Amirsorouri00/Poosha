# Poosha (پوشا)

Persian-first, right-to-left digital wardrobe and personal stylist. Alta is the benchmark for interaction, feature coverage, and visual quality. Use Poosha branding and independently made or licensed assets. This repository starts with the handoff; the runnable app has not yet been imported here. See [AGENTS.md](AGENTS.md) for the next task and verification rules.

## Release status · 2026-12-11

- **Site v5:** Published to the existing owner-only preview. Free, on-device Qwen3-0.6B selects among outfits from the user's closet. No API key or paid calls. The real model and garment-ID validation passed on a synthetic wardrobe on CPU. The browser controls and download start were checked; full browser inference and iPhone performance were not. First download is about 639 MB. Text styling only; wardrobe photo recognition is separate. Version 4 is the rollback point.
- **Private beta source, revision 13:** A separate, more complete local build. Its wardrobe, accounts, catalog, and other features below are not all verified on Site v5. Source and access material stay with the maintainer until an approved clean source baseline is imported.
- **Phase count:** 1 complete, 5 partial, 1 not started using the exit gates below. This is not a percentage of Alta parity.

## Product, business, and technical roadmap

| Phase / state | Product | Business | Technical exit gate |
| --- | --- | --- | --- |
| **P0. Scope · Complete** | Persian RTL; benchmark Alta on mobile. Prioritize capture → first outfit → save. | Initial audience: people in Iran who want more use from clothes they already own. | Record what shipped locally versus on the Site; retain a no-key path. |
| **P1. Closet · Partial** | Camera/bulk intake, editable confirmation, lookbook, and receipt/product-link intake work locally (manual product-link intake). No artificial cap on closet size. | Recruit a small opt-in cohort; measure intake time and time to first saved outfit. | Import the clean baseline; on real iOS and Android browsers, confirm an edited garment, reload, and reopen it. Track import failures and two-tab consistency. |
| **P2. Stylist · Partial** | Persian occasion prompts, locked pieces, exclusions, owned-item substitutions and honest no-match work locally. Qwen text styling shipped privately. | Track saved and actually worn outfits, repeat use, and cold/warm latency before a pricing test. | Finish real browser inference on fixtures; measure time, memory and caching. Keep the labeled rules fallback. Live photo vision via LiteLLM is not verified: run only with explicit consent and approved credentials, verify model provenance, and reject invented IDs. |
| **P3. Inspo & shopping · Partial** | Local inspiration boards, outfit comparison, missing-piece recommendations and sample catalog work. Real photo-to-closet/catalog matching and virtual try-on are open. | Pilot a small set of authorized Iranian retailers with real stock and prices. Keep affiliate and sponsored ranking off until feed quality and attribution are proven. | Use consented images and authorized feeds; reject stale stock and ambiguous currency. Define an honest no-match and verify top results. Prototype try-on only with an approved engine and clear image consent. |
| **P4. Accounts & data · Partial** | Local beta has accounts, recovery, recipient-bound sharing, backup, export and deletion. | Invite beta users gradually; define support and ownership for data requests. | Verify two-account isolation, save/reopen, revoke, backup/restore and deletion on the intended host. Keep preview storage isolated; never silently migrate or wipe a closet. |
| **P5. Private beta · Partial** | Owner-only preview exists. Complete Alta comparison screen by screen: Today, Closet, Stylist, Planner, and Profile; include empty/error states. | Track activation, first saved look, weekly return, suggestions worn, and cost per active user with opt-in aggregate metrics. | Ship a reproducible build tied to a commit, check key mobile flows, and verify an access-preserving rollback. |
| **P6. Production · Not started** | Ship parity blockers first; keep unsupported features visibly off. | Use free core styling; test affiliate commission from confirmed purchases first, then consider paid features or clearly labeled sponsorship. | Require licensed assets, verified feeds, consent and deletion, operational monitoring, backup recovery, and a release go/no-go. No automatic public deployment. |

## What to do next

1. Import a maintainer-approved, secret-free source snapshot and note its checksum and build command. Reconcile v5 with the local beta without reverting either or mixing their storage.
2. Verify real Qwen browser inference on a synthetic closet, then run one real-phone RTL capture → save → reload → outfit check. Measure download size, latency and fallback; keep unsupported capabilities labeled.
3. Close the live AI and retail dependencies, then run a small private beta and review the production gates.

Alta references: [Guide](https://www.altadaily.com/guide), [feature walkthrough](https://www.altadaily.com/blog/alta-main-features), and [closet scanner](https://www.altadaily.com/blog/closet-scanner). Benchmark against the actual screens and flows. A local substitute or a fixture does not establish parity.
