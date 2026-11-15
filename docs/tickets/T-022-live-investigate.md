# T-022 — Live Investigate

Status: In review. User explicitly requested replacing page three on 2026-11-14.
Dependencies: existing T-008 adapter, T-010 metric policy and T-021 shell are present;
prior human review gates remain open.

Replace Demonstrate with consented microphone recording and a user-authored exact
reference in the spoken language. Compare identical audio with automatic detection
and a language-only hint. Reference text is never supplied as a provider hint.
Retain existing saved Investigate and recovery implementation for offline regression.

Acceptance: six pilot languages; explicit consent before capture/upload; 30-second
capture and 4 MiB payload limit; validated audio container; no arbitrary paths,
disk persistence or secrets in browser; two CER scores with raw transcripts and
explicit unavailable/unsupported/script states; n=1 and microphone provenance;
cleanup on navigation/language change; mocked provider tests and separate manual
live microphone preflight. No live recording is uploaded by automated tests.

Files: new backend live route, reusable byte-input adapter, new frontend live
component, App shell, targeted tests and contract/decision documentation.

## Observed verification — 2026-11-14

- Python suite: 73 passed, including new paired live endpoint/consent/type/size/
  script/failure tests and existing recovery/metrics tests. Command:
  `backend/.venv/Scripts/python.exe -m pytest backend/tests scripts/tests -q
  -p no:cacheprovider --basetemp=data/local/t022-tests-20261114`.
- Frontend: 15 unit tests passed; TypeScript/Vite production build passed.
- Chrome: 16 updated journey/regression cases passed, including saved Urdu
  playback/CER with backend unreachable, 390/1366/1440 layouts and mic denial.
  One additional synthetic-stream comparison test passed separately: local
  recording, explicit upload, two mocked CERs, and stale-result reset verified.
  No real microphone recording or provider request was made by these tests.
- `git diff --check` passed. Existing Vite future-config/chunk-size and
  Starlette httpx deprecation warnings remain.
- Initial Python attempts were blocked by sandbox sockets and Windows temp ACLs;
  successful run used local temp storage outside the socket restriction. Browser
  bundle was absent; successful runs used installed Chrome through the existing
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH configuration.

Manual verification: start localhost frontend/backend with the server key; open
Live Investigate, select language, consent, record up to 30 seconds, stop and
listen, enter exact original-language words, then Compare. Check two actual
provider outputs or explicit failure statuses. Real consented microphone/provider
preflight remains pending; do not mark Done. No new next implementation ticket is
authorized; existing review/rehearsal gates remain open.

## T-022 presentation follow-up

At the user's request, navigation is now Language map / Audio samples / Your
recording, with decorative step numbers removed. The recording page uses a
round microphone/stop icon, shorter instructions, a compact reference field and
a Compare action. Explicit consent remains visible. No API or metric changes.
