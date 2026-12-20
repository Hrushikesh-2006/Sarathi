"""Download inputs listed in source-manifest.json, verifying known snapshot hashes.
The government-origin files are historical third-party mirrors, opt-in only.
"""
import argparse, hashlib, json, subprocess
from pathlib import Path
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--raw',type=Path,default=Path('directory-raw'));ap.add_argument('--include-gov-mirrors',action='store_true');ap.add_argument('--pbf',action='store_true');ap.add_argument('--allow-new-snapshot',action='store_true');a=ap.parse_args()
    manifest=json.loads((Path(__file__).resolve().parents[2]/'data/directory/source-manifest.json').read_text())
    a.raw.mkdir(parents=True,exist_ok=True)
    for item in manifest['files']:
        if item.get('mirror') and not a.include_gov_mirrors:continue
        if item.get('pbf') and not a.pbf:continue
        dest=a.raw/item['filename'];tmp=dest.with_suffix(dest.suffix+'.part')
        if not dest.exists():
            subprocess.run(['curl','--fail','--location','--silent','--show-error','--retry','2','--max-time','1800',item['url'],'--output',str(tmp)],check=True)
            tmp.replace(dest)
        with dest.open('rb') as f: actual=hashlib.file_digest(f,'sha256').hexdigest()
        if actual!=item['sha256'] and not (a.allow_new_snapshot and item.get('mutable')):raise SystemExit('Snapshot checksum mismatch: '+dest.name)
        print(dest.name,actual)
if __name__=='__main__':main()
