# SARATHI — Guiding Heroes. Saving Lives.

Emergency coordination development platform connecting public SOS requests,
verified ambulance crews, participating hospital receiving desks and traffic
police dashboards. This is not a production emergency service.

## Run locally (Windows)

```powershell
npm ci
npm run demo
```

Open http://localhost:3000. The local launcher starts MongoDB on loopback
(first run may download the MongoDB binary) and prints four synthetic demo
account credentials. Demo mode is isolated from production and external
providers. Do not enter real patient data.

Use `npm run dev` for persistent local development. Without a configured
MongoDB URI the launcher stores data under ignored `.sarathi-local/db`.
A local session key is generated when absent; production `npm start` requires
an explicitly configured database and strong session secret.

## Features and testing

- Public and ambulance registration and password sign-in; Google OAuth
  integration with explicit configuration; SMS OTP requires a real provider.
- SOS nearest verified available crew matching, timed acceptance, rematching,
  pickup tracking, and same-trip hospital/traffic coordination.
- Hospital-managed bed counts, receiving status and acknowledgement;
  road ETA only when Google Routes is configured.
- India reference directory with provenance and source licensing.
- GitHub Actions: production build, TypeScript, unit tests, real MongoDB HTTP
  integration, Chromium responsive checks and credential guard.

See [QUICKSTART.md](QUICKSTART.md), [DEPLOYMENT.md](DEPLOYMENT.md) and
[DIRECTORY_README.md](DIRECTORY_README.md). Demo data does not represent real
hospital availability, blood stocks or police participation. Production requires
verified partners, deployment secrets, provider testing, durable background
dispatch and push delivery, and safety/privacy review. Call 112 in a real emergency.
