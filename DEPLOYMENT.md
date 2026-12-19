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
Create verified institution records in Hospital/PoliceStation collections only after checking real-world operator identity, contact details, specialty and jurisdiction. OSM records cannot automatically become dispatch targets. Use an operator-controlled shell with MONGODB_URI, MONGODB_DB_NAME and INSTITUTION_ACCESS_PASSWORD for institution setup. Run node scripts/provision-operator.mjs hospital ID or police ID (password in environment; never arguments). For driver, register via UI, verify identity/license/vehicle/type in organizational process, then node scripts/provision-operator.mjs driver ID. Drivers must refresh GPS and availability; stale locations are not assignable. Hospital receiving status expires after 30 minutes; no bed reservation implied. All parties log in separately.

## Operational workflow
Public SOS records a pending request and signed browser receipt; never confirms dispatch. When a participating receiving desk is selected and available, it may assign a verified available driver. Crew may also initiate patient pickup dispatch from the driver dashboard. Crew describes concern, sets reported priority, searches participating facilities by reported specialty and approximate proximity, and confirms pickup and destination. Needs clinical review; no automatic triage/diagnosis. Confirm receiver by call if urgent. A hospital request and closest participating traffic station request are persisted in the trip. Hospital acknowledgement and team-ready status are explicit. Traffic acknowledgement is not clearance; nearest station may not have jurisdiction. Google Routes ETA only when configured; ordinary Google navigation obeys road rules. Patient details are not included in traffic messages. Browser notification shortcut opens SOS, doesn't silently send; not a permanent native notification-shade tile.

## Remaining production gates
Clinical/EMS protocol review, authority partnership, resilient delivery/acknowledgement/escalation, real-time route/jurisdiction verification, DB transaction/race testing, durable audit/rate limits, access revocation, encryption/retention policy, OTP production provider and hosting/monitoring. GitHub Actions runs build, unit tests, source unpack/hash verification and dry import; it does not deploy or mutate the database. No live integration or end-to-end emergency delivery has been validated.
