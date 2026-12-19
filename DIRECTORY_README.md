# SARATHI India directory integration

Directory layer for Hrushikesh-2006/Sarathi (Next.js 14 / mongoose 8). Integrated into the separate sarathi-india-directory staging branch; main is not modified. The repository contains compressed data plus import/ETL scripts, Next.js directory endpoint and page. The directory layer remains isolated from verified dispatch institution collections; operational changes are documented in DEPLOYMENT.md.

## Sources, scope, cautions

- **OpenStreetMap, ODbL 1.0**: © OpenStreetMap contributors. HOT/HDX India's health facility export, snapshot 2026-10-09, and Geofabrik India extract, data timestamp 2026-12-18T21:21:19Z. Both are community reference data, not a complete inventory or a government registry. Source/attribution and SHA-256 are retained for each record. [License](https://www.openstreetmap.org/copyright).
- **Historical government-origin mirrors, GODL-India**: MoHFW / NIHFW National Health Portal [hospital catalog](https://data.gov.in/catalog/hospital-directory-national-health-portal), [blood bank catalog](https://data.gov.in/catalog/blood-bank-directory-national-health-portal), and [license](https://data.gov.in/Godl). Direct official catalog retrieval returned HTML, not source CSV; historical mirrors are from atmajitg and manasac1107, with exact government edition and checksum unverified. The mirror rows are separate and **opt-in**; they are not asserted to be current or independently authenticated government records. Review provenance and confirm licensing before enabling public production redistribution.
- **Boundary validation**: geoBoundaries gbOpen IND ADM0 (2011, CC BY 2.5 IN, source metadata URL in manifest); geographic bounds and polygon membership, not entrance or ground-truth verification. Simplified boundary may exclude edge locations; the underlying ADM0 source includes territorial representation choices. Polygon locations use an interior point, not necessarily an entrance.
- Government police mirror found with unspecified license, excluded. No fabricated institutional records, contact people, personal mobile columns, passwords, emergency dispatch or availability data.
- Contacts are conservatively selected from institutional telephone/website/role email fields. Phone syntax checked, not independently verified, and some valid phones omitted; no personal contacts deliberately retained. No live beds, blood stock, traffic or response time inferred from reference records.
- Exact ID and normalized-name/rounded-coordinate dedupe within source/layer; cross-license records intentionally remain separated (may be the same real institution). Distinct names/buildings may still refer to one institution. No automatic geocoding or fabricated coordinates.
- OSM derived records must retain attribution and ODbL distribution terms; government layer remains separate. Raw government mirrors contain columns deliberately not redistributed here.

## Run
1. Use the sarathi-india-directory branch. Run python scripts/directory/unpack.py to reconstruct and verify the NDJSON snapshots. No API keys are included.
2. Python 3.12+ and `pip install -r scripts/directory/requirements.txt`.
3. Test and dry run:
   ```
   python -m unittest discover -s scripts/directory -p "test_*.py" -v
   python scripts/directory/import_mongo.py
   python scripts/directory/import_mongo.py --include-gov-mirrors
   ```
4. Configure `MONGODB_URI` and optionally `MONGODB_DB_NAME` in the shell or deployment secret manager (not in git). Existing app defaults to sarathi-emergency. Import to isolated collections, after backup and review:
   ```
   python scripts/directory/import_mongo.py --apply
   # Optional only after review of government mirrors:
   python scripts/directory/import_mongo.py --include-gov-mirrors --apply
   ```
   Unique key and 2dsphere indexes; batch upserts; no destructive deletion. A rerun updates matching IDs but does not remove old records; source refresh needs separate reviewed retirement workflow.
5. Existing app: npm install, npm run dev, then visit /directory. Endpoint GET /api/directory?kind=hospital&source=osm&lat=17.4&lng=78.4&radiusKm=25&limit=30. Distances are straight-line, not road routing. A missing DB/collection yields 503 instead of fake results. No Google Maps key required for this directory alone. Directory lists do not authorize traffic workflows.

## Recollect and clean
```
python scripts/directory/download.py --raw directory-raw --pbf --include-gov-mirrors
python scripts/directory/prepare.py --raw directory-raw --out data/directory --pbf --include-gov-mirrors
```
The Geofabrik and HOT URLs track latest versions. Default download validates observed SHA-256 for exact snapshot; for intentional new snapshots use --allow-new-snapshot, then review metadata, update manifest and source snapshot date (HOT ZIP README) before using publicly. Raw full PBF is 1.7 GB; pyosmium needs RAM/disk for locations. Delivered extraction uses nationwide PBF nodes and polygon ways/relations plus the HOT health export. Non-area ways are omitted; the alternate --nodes-only option was also tested. Read source-manifest.json and report.json for actual source and cleaned counts. No application runtime/production database guarantee.
