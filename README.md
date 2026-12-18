# Yalla — Let’s go, Egypt

Yalla helps visitors explore Egypt, plan a trip and find travel tools and emergency phone numbers. The [public site](https://tamerrrabee-sketch.github.io/yalla-app/) is separate from this source snapshot. This branch does not establish what is deployed or what services are staffed.

## Build and preview locally

Use Node.js 22 and Python 3. Build the visitor app from `web/`:

```sh
cd web
npm ci
npm test
npm run build
cd ..
python3 -m http.server 8765 --bind 127.0.0.1 --directory web/dist
```

The built site opens at `http://localhost:8765/`. Before interactive testing, replace `web/dist/config.js` with `window.YALLA_CONFIG = {};` for a **local-only preview**, or intercept that request in the test harness. The snapshot's root `config.js` points at the existing public configuration. Never use it for test submissions, bookings or SOS events, and never commit a private key or database URL.

| Area | Source |
|---|---|
| Visitor app | `web/index.html`, `web/src/` → Vite builds `web/dist/` |
| Provider and admin portals | `provider.html`, `admin.html`, `js/`, `css/` |
| Database | `supabase/migrations/`, `supabase/rollbacks/`, `supabase/tests/` |
| PWA and offline | `sw.js`, `manifest.webmanifest`, `web/vite.config.ts` |
| CI and packaging | `.github/workflows/`, `capacitor.config.json`, `ios/` |

Root `index.html`, `prototype/src.html` and the `tools/build_index.py` string-patch pipeline are historical. Do not use them to update the deployed UI. `supabase/schema.sql` and `supabase/v7_providers.sql` are legacy bootstrap inputs for the disposable database harness; they contain historical demo data. Do not run them by themselves in a hosted project. No supported fresh hosted setup is established by this snapshot. A maintainer must reconcile the live ledger, extensions, roles, auth, Realtime and Storage settings before provisioning a new environment.

## Booking, support and mobile status

Guide checkout requires a real slot and a response from the booking server. The provider can still accept or decline it. Visitors pay the provider on arrival; Yalla does not collect online payment. Transport listings are estimates, not dispatch. Emergency call links are separate from optionally recording an event with Yalla; the app does not promise monitoring or response.

The PWA can be installed through supported browsers after loading once. The Android debug workflow and iOS build source are not store releases. Native signing, physical-device and permission tests, privacy forms, and publishing require owner setup. See [release gates](docs/RELEASE_CHECKLIST.md), [architecture](docs/ARCHITECTURE.md), and the [backup runbook](docs/RECOVERY_RUNBOOK.md).

## Places and sources

Places cover Cairo and Giza, Luxor, Aswan and Abu Simbel, Alexandria, and Sinai and the Red Sea (`tools/enhance_v8_data.py`). Opening hours and foreign-adult ticket prices were checked in December 2026 on the Ministry of Tourism and Antiquities site (egymonuments.gov.eg) and the Bibliotheca Alexandrina site; each place links to its source. Where no official hours were found (Sinai nature sites), the app says to check before going. Hospitals list their JCI accreditation with a source link. Photos come from Wikimedia Commons with credits in `photos/credits.json`.
