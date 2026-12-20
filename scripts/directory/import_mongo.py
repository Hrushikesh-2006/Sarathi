"""Dry-run by default. Writes only new isolated directory collections on --apply."""
import argparse, hashlib, json, math, os, re
from pathlib import Path
from collections import Counter
from pymongo import MongoClient, UpdateOne, GEOSPHERE
FILES={'osm.ndjson':('directory_osm','ODbL-1.0'),'government-mirrors.ndjson':('directory_government','GODL-India')}
def validate(r,license):
    if r.get('license')!=license or r.get('availability')!='unknown' or r.get('kind') not in ('hospital','blood_bank','police_station') or not r.get('name') or not r.get('directoryId'): raise ValueError('Invalid directory row')
    x,y=r['location']['coordinates']
    if r['location']['type']!='Point' or not all(isinstance(v,(float,int)) and math.isfinite(v) for v in (x,y)) or not 68<=x<=98 or not 6<=y<=38: raise ValueError('Invalid coordinates')
    if not r.get('provenance') or any(p.get('license')!=license or not re.fullmatch(r'[a-f0-9]{64}',p.get('sha256','')) or not p.get('sourceUrl') for p in r['provenance']): raise ValueError('Missing provenance')
    return r
def read(path,license):
    seen=set()
    with path.open(encoding='utf-8') as f:
        for line in f:
            row=validate(json.loads(line),license)
            if row['directoryId'] in seen: raise ValueError('Duplicate directoryId')
            seen.add(row['directoryId']);yield row
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--data',type=Path,default=Path('data/directory'));ap.add_argument('--apply',action='store_true');ap.add_argument('--include-gov-mirrors',action='store_true');a=ap.parse_args()
    report=json.loads((a.data/'report.json').read_text()); prepared={}
    for fn,(collection,license) in FILES.items():
        if collection=='directory_government' and not a.include_gov_mirrors: continue
        path=a.data/fn
        with path.open('rb') as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
        expected=report['output_counts'][license]
        if digest!=expected['output_sha256']: raise ValueError('Output digest mismatch')
        rows=list(read(path,license))
        if len(rows)!=expected['records']: raise ValueError('Row count mismatch')
        prepared[collection]=rows;print(collection,len(rows),dict(Counter(r['kind'] for r in rows)))
    if not a.apply: print('DRY RUN: no DB connection or writes');return
    uri=os.environ.get('MONGODB_URI')
    if not uri: raise SystemExit('MONGODB_URI is not configured')
    # Do not print secrets, connection strings, or full driver exceptions.
    try:
        with MongoClient(uri,serverSelectionTimeoutMS=5000) as client:
            db=client[os.environ.get('MONGODB_DB_NAME','sarathi-emergency')]
            client.admin.command('ping')
            for name,rows in prepared.items():
                c=db[name];c.create_index('directoryId',unique=True);c.create_index([('location',GEOSPHERE),('kind',1)])
                c.create_index([('kind',1),('name',1)])
                for i in range(0,len(rows),500):
                    c.bulk_write([UpdateOne({'directoryId':r['directoryId']},{'$set':r},upsert=True) for r in rows[i:i+500]],ordered=True)
                print(name,'upserted input rows',len(rows),'total collection rows',c.count_documents({}))
    except Exception as e: raise SystemExit('MongoDB import failed: '+type(e).__name__) from None
if __name__=='__main__':main()
