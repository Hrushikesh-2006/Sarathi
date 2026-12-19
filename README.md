# SARATHI V2 — development snapshot
Guiding Heroes. Saving Lives.

This is the full SARATHI source tree from the supplied archive, excluding RepoGuardian. Not production-ready; do not use for real dispatch or patient data. Original dashboards and APIs are retained, with initial security fixes and a synthetic hospital operations screen at `/hospital/operations`.

## Windows setup
Use Node.js 22, PowerShell and a dedicated development MongoDB database.

```powershell
npm ci
Copy-Item .env.example .env.local
# Fill in your own development credentials in .env.local
npm run dev
```
Open http://localhost:3000. Never commit .env.local. OTP requires an actual compatible SMS provider; the in-memory store is development only. Maps requires a restricted browser key. Traffic and AI endpoints explicitly report unavailable integrations rather than inventing data. SOS records pending requests, not confirmed dispatches. Call 112/108 in a real emergency.

## Verification
`node --experimental-strip-types --test tests/otp.test.mjs` — two tests passed in the authoring environment. `npm ci` failed in that environment; `npm run build` could not find Next.js. Full build, browser, database and integration tests remain outstanding.

## Remaining release blockers
Server-side session authentication and per-record authorization across all legacy endpoints, verified hospital/police accounts, driver dispatch concurrency, abuse controls, persistent OTP, real traffic/notification providers, database migration and privacy/security review. Hospital operations is a synthetic in-memory prototype; the Bed schema is not wired to it. OPD/IPD, UHID, billing and clinical modules are not implemented. Existing seed data and legacy route estimates are not verified real-world data. Rotate any previously exposed credentials. Do not deploy publicly until blockers are resolved.
