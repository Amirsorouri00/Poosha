# Poosha agent handoff

Read [README.md](README.md) first. It is the only roadmap and status ledger. Use its phase IDs in commits. This repository contains documentation only until a clean application baseline is imported.

## Start here

Work on **P1**: obtain the maintainer-approved revision 13 source and v5 styling changes. Verify the source checksum, review what will be public, and import code separately from secrets, deployment configuration that grants access, data, and model weights. Document a reproducible launch command. If the source is missing, report that dependency; do not rebuild Poosha from the roadmap. Once imported, run the focused checks below, then work on **P2** browser inference.

## Work one issue at a time

1. Read only the files for the next unchecked exit gate; make the smallest working change. Avoid unrelated refactors and new services.
2. Use synthetic data. For UI or persistence changes, smoke-test Persian RTL on a phone viewport and capture → confirm/edit → save → reload → reopen. For styling, test a Persian work outfit with navy jacket and black shoes locked and jeans excluded; verify genuine owned IDs and honest no-match. For auth or catalog changes, verify account isolation or stale-listing suppression, respectively.
3. Record the command, device/runtime, observed result, and what you did not run. Distinguish rules, fixtures, real CPU inference, real browser inference, and live providers. Update the matching phase; no parity or production claim from a fixture.

## Boundaries

- Preserve Persian RTL, mobile navigation, existing wardrobe data, and the no-key path. Never send real photos externally without explicit consent. No secrets or private links in this public repository.
- Use the existing LiteLLM boundary for any approved provider integration; keep credentials server-side. Do not incur charges or enable hosted calls, external data collection, or provider comparisons without approval. Use on-device text styling where supported; label the rules fallback clearly.
- Keep sample merchant data labeled, require authorized feeds, and do not invent prices, stock, or exact matches. Keep unsupported features off.
- No deployment from a docs or feature commit. Never change Site sharing or publish to the owner preview without release approval.
