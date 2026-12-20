# SARATHI staging deployment (not yet a licensed emergency service)
This branch is a staged integration. Verify with an isolated MongoDB database and approved participating organizations before any public emergency use. No automatic police signal control, SMS delivery, or guaranteed ambulance attendance. For immediate emergency help use 112 in India.

## Configuration
Use deployment provider's protected environment settings, not repository files or chat messages:
- MONGODB_URI and MONGODB_DB_NAME (real staging database, least-privilege account).
- SARATHI_SESSION_SECRET (random 32+ bytes; rotate, invalidates sessions).
- NEXT_PUBLIC_GOOGLE_MAPS_KEY (browser key, **visible in the browser by design**; restrict to authorized site origins and used APIs).
- GOOGLE_MAPS_SERVER_KEY (separate restricted server key, Routes API; never client-exposed). If absent, ETA is unknown. Google Directions links also work without this key.
- OTP_PROVIDER_URL and OTP_PROVIDER_TOKEN (trusted OTP service; no delivery claim before provider success).
- GROQ_API_KEY (optional; do not enable public AI use without enforcement and quota).
Rotate the Maps key shared in chat before deployment. No supplied key was committed or used. See https://developers.google.com/maps/api-security-best-practices.

## Deploy
Connect this repository and staging branch to a Next.js-compatible host (e.g. Vercel), set env vars in its protected settings, deploy only after CI checks pass. npm ci / npm run build / npm start. Requires Node 24 for tests. No production hosting account, DATABASE_URI, OTP, Google credentials or traffic authority integration has been provisioned by this patch.

## Directory snapshot
Run python scripts/directory/unpack.py and pip install -r scripts/directory/requirements.txt. Dry run python scripts/directory/import_mongo.py, then with staging credentials run --apply. Government-origin historical mirror import is optional --include-gov-mirrors after verifying licensing/source; OSM ODbL attribution retained. No actual availability recorded. Snapshots preserve source data counts and checksums.

## Institution and crew provisioning
Create verified institution records in Hospital/PoliceStation collections only after checking real-world operator identity, contact details, specialty and jurisdiction. OSM records cannot automatically become dispatch targets. Use an operator-controlled shell with MONGODB_URI, MONGODB_DB_NAME and INSTITUTION_ACCESS_PASSWORD for institution setup. Run node scripts/provision-operator.mjs hospital ID or police ID (password in environment; never arguments). For driver, register via UI, verify identity/license/vehicle/type in organizational process, then node scripts/provision-operator.mjs driver ID. Drivers must refresh GPS and availability; stale locations are not assignable. Hospital receiving status and public bed count freshness expire after 30 minutes; only the authenticated receiving desk can update its own total and available beds. No dispatch decrements or reserves a bed. All parties log in separately.

## Operational workflow
Public SOS records a pending request and signed browser receipt; never confirms dispatch. When a participating receiving desk is selected and available, it may assign a verified available driver. Crew may also initiate patient pickup dispatch from the driver dashboard. Crew describes concern (including maternity/labour), sets reported priority, searches participating facilities by reported specialty and approximate proximity, and confirms pickup and destination. Authorized organ transport is a separate critical coordination category and requires the coordinator-designated transplant receiving centre, not automatic allocation. Needs clinical review; no automatic triage/diagnosis. Confirm receiver by call if urgent. A hospital request and closest participating traffic station request are persisted in the trip. Hospital acknowledgement and team-ready status are explicit. Traffic acknowledgement is not clearance; nearest station may not have jurisdiction. Google Routes ETA only when configured; ordinary Google navigation obeys road rules. Patient details are not included in traffic messages. Browser notification shortcut opens SOS, doesn't silently send; not a permanent native notification-shade tile.

## Remaining production gates
Clinical/EMS protocol review, authority partnership, resilient delivery/acknowledgement/escalation, real-time route/jurisdiction verification, DB transaction/race testing, durable audit/rate limits, access revocation, encryption/retention policy, OTP production provider and hosting/monitoring. GitHub Actions runs build, unit tests, source unpack/hash verification and dry import; it does not deploy or mutate the database. No live integration or end-to-end emergency delivery has been validated.

## Integration tests
CI runs real HTTP dispatch and role authentication against an isolated MongoDB service. Only test databases named sarathi_test_* are permitted by the integration script. Run node tests/dispatch.integration.mjs with TEST_BASE_URL, MONGODB_URI and MONGODB_DB_NAME set, on a locally configured app. Optional TEST_BROWSER=1 runs browser smoke tests with Python Playwright and Chromium installed. All fixture names/credentials are synthetic and test-only. Live Google Routes, external delivery and authority integration remain outside this test.

## Google sign-in and nearest eligible receiving facility
Create a Google OAuth **Web application** client in Google Cloud, configure the exact HTTPS callback URL `<SARATHI_APP_URL>/api/auth/google/callback`, and set GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, SARATHI_APP_URL and SARATHI_SESSION_SECRET in protected hosting environment settings. Google Maps keys do not provide OAuth access. Start with only the required OpenID, email and profile scopes. No Google access or refresh tokens are persisted. Existing accounts must sign in first and explicitly link Google; verified email alone never links an existing account. New Google drivers still provide license, phone and vehicle information, and require operator verification. Hospital and police credentials and role verification remain enforced. SOS remains available without sign-in. Old user databases with a non-sparse phone uniqueness index must be backed up and migrated during maintenance before enabling Google signup: inspect using `node scripts/migrate-google-phone-index.mjs`, then explicitly apply using `--apply`. No production index migration was performed by this patch.

For patient dispatch and public SOS, only verified participating, specialty-matching hospitals reporting readiness and a positive valid bed count within 30 minutes are ranked by Haversine distance (within the current 100 km search radius). The closest is preselected for crew confirmation; the crew can choose another eligible facility. Revalidate before sending requests. This is neither road distance nor guaranteed bed allocation. Organ transports must use the designated receiving transplant centre; patient bed counts do not determine organ transport destination.

## SOS pickup coordination (staging)
A medical SOS offers the request to the nearest verified available crew (Haversine, within 30 km, GPS heartbeat at most two minutes old). A unique trip reservation prevents two simultaneous assignments to a crew. Driver has 60 seconds to accept; decline/expiry advances to another eligible crew while the patient/driver dashboards are polling, for up to five minutes. The patient sees accepted crew, vehicle, authorized recent location, and traffic-aware pickup ETA when Google Routes is configured. Pickup and destination confirmation reuse the same trip; hospital/traffic alerts are generated only after that confirmation. No hospital or police patient details are sent at SOS offer creation. A released pickup may rematch before pickup only. 
Foreground polling and optional local notification require the PWA open, online and GPS allowed; background Web Push, durable matching workers, safety escalation, and abuse prevention must be implemented and reviewed before use as a real emergency service. No real emergency service or police dispatch is guaranteed. Call 112 for immediate assistance. 


### Credential handling

Store OAuth secrets, MongoDB credentials, session secrets and the Google Routes key
only in local ignored `.env.local` or the hosting platform's protected runtime
environment settings. Never paste them in chat, source, build logs or pull requests.
Rotate credentials that have already been shared. The Maps JavaScript browser key
(`NEXT_PUBLIC_GOOGLE_MAPS_KEY`) is intentionally visible to browsers: restrict it to
approved HTTP referrers and the Maps JavaScript APIs needed by the application.
Use a separate server-only key (`GOOGLE_MAPS_SERVER_KEY`), restricted to Routes API
and server IPs where possible. Do not prefix server secrets with `NEXT_PUBLIC_`.
Run `node scripts/check-secrets.mjs` after staging changes; CI runs this targeted
check against tracked files. It detects common Google/Mongo/private-key patterns
and private environment/OAuth download filenames; it is not a complete audit of
all secret types, binary archives or repository history.

### Hospital receiving desk

Institution login lists only participating, enabled hospitals. Operators use
the access password provisioned by the administrator; directory entries alone
are not operational accounts. The dashboard restores identity from the signed
HTTP-only session rather than browser storage. Disabled institutions lose
access on the next request. Incoming cases are displayed only after a dispatch
request has been queued for that institution. Acknowledge before marking the
receiving team ready; both operations are idempotent and cannot be reversed.
The desk separates active cases from the most recent 20 completed transports.
The ambulance position is trip-specific and is shown only when updated in the
last two minutes; an ETA is the last route estimate, not a guarantee. Hospital
staff must explicitly confirm bed counts and receiving status every 30 minutes.
No automatic reservation or medical discharge is inferred.

### Windows / local development without a MongoDB installation

After pulling this branch, run `npm ci` once, then `npm run dev`. If no
MongoDB URI is configured, the local launcher downloads a compatible MongoDB
binary on first startup, listens on loopback, and stores local development
data in the ignored `.sarathi-local/db` directory. It generates a persistent
local session signing secret in the same ignored directory. The first download
requires internet access; use a separately installed MongoDB via
`MONGODB_URI` if downloads are blocked. Production `npm start` still requires
explicit configuration and never provisions a demo database.

For a full isolated walkthrough, use `npm run demo` instead. It starts an
ephemeral local MongoDB with clearly marked synthetic hospital, police, driver
and public accounts and prints a random temporary password in your terminal.
It does not send real SMS, Google requests, or emergency alerts. The demo data
is deleted when the launcher exits normally. Allow location permission, use
separate browser profiles for each role, and use simulated coordinates near
17.4, 78.4 to exercise the demo routing. Do not enter real patient details.

Google sign-in and SMS OTP require their own live provider credentials.
Create `.env.local` from the example only if it does not already exist, then
enter rotated credentials locally. Use `http://localhost:3000` as the OAuth
origin and `http://localhost:3000/api/auth/google/callback` as its redirect
URI. Do not commit or send secrets. Restart the app after changing settings.
An unconfigured provider is explicitly indicated in the UI rather than
presented as a successful sign-in. Driver OTP challenges now use hashed MongoDB records, an atomic one-time consume,
a 60-second resend cooldown, a five-attempt limit and five-minute expiry.
Production still needs global abuse/rate limits and real SMS provider testing.

The local launcher also verifies the bundled checksums, validates all rows and
imports 61,140 OSM and 13,224 historical government-mirror directory records
into separate indexed reference collections. It does not update operational
hospital or police records. For an explicitly configured external database, use
the documented Python import or `npm run directory:import` with environment
variables set intentionally; `npm run directory:check` never writes a database.
