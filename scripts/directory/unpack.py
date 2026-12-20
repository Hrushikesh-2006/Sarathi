"""Reconstruct checked-in licensed compressed snapshots, verify report hashes."""
from pathlib import Path
import gzip, hashlib, json, shutil
base=Path(__file__).resolve().parents[2]/'data/directory'
report=json.loads((base/'report.json').read_text())
for name,license in [('osm','ODbL-1.0'),('government-mirrors','GODL-India')]:
    chunks=sorted((base/'packed').glob(name+'.gz.part-*'))
    if not chunks: raise SystemExit('Snapshot pieces missing: '+name)
    path=base/(name+'.ndjson')
    tmp=base/(name+'.ndjson.tmp')
    import io
    with gzip.GzipFile(fileobj=io.BytesIO(b''.join(p.read_bytes() for p in chunks))) as src,tmp.open('wb') as dst: shutil.copyfileobj(src,dst)
    with tmp.open('rb') as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
    if digest!=report['output_counts'][license]['output_sha256']:tmp.unlink();raise SystemExit('Snapshot digest mismatch: '+name)
    tmp.replace(path)
    print(name, 'checksum verified')
