"""Normalize licensed directory snapshots; never a dispatch/availability feed."""
import argparse, csv, hashlib, json, math, re, unicodedata, zipfile
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit
from shapely.geometry import shape, Point
from shapely.ops import unary_union
from shapely.prepared import prep

HOT='https://data.humdata.org/dataset/hotosm_ind_health_facilities'
GOV='https://data.gov.in/catalog/'
ODBL='https://opendatacommons.org/licenses/odbl/1-0/'
GODL='https://data.gov.in/Godl'
SOURCES={
 'hot':dict(license='ODbL-1.0',licenseUrl=ODBL, attribution='© OpenStreetMap contributors; HOT / HDX',sourceUrl=HOT,snapshot='2026-10-09',downloadUrl='https://production-raw-data-api.s3.amazonaws.com/ISO3/IND/health_facilities/hotosm_ind_health_facilities_osm_geojson.zip'),
 'osm':dict(license='ODbL-1.0',licenseUrl=ODBL,attribution='© OpenStreetMap contributors; Geofabrik',sourceUrl='https://download.geofabrik.de/asia/india.html',snapshot=None,downloadUrl='https://download.geofabrik.de/asia/india-latest.osm.pbf'),
 'gov-blood':dict(license='GODL-India',licenseUrl=GODL,attribution='MoHFW / NIHFW, Government of India via OGD; historical mirror by atmajitg',sourceUrl=GOV+'blood-bank-directory-national-health-portal',snapshot=None,downloadUrl='https://raw.githubusercontent.com/atmajitg/bloodbanks/8f9385c80a8fb1ea87328ba6d5846c6bdd7eb00a/blood-banks_raw.csv',mirrorCommit='8f9385c80a8fb1ea87328ba6d5846c6bdd7eb00a',status='historical mirror; official file checksum not verified'),
 'gov-hospital':dict(license='GODL-India',licenseUrl=GODL,attribution='MoHFW / NIHFW, Government of India via OGD; historical mirror by manasac1107',sourceUrl=GOV+'hospital-directory-national-health-portal',snapshot=None,downloadUrl='https://raw.githubusercontent.com/manasac1107/india-pharma-district-mai/22465962a50a99d5a64c4f78a16803cac6458115/02_Data/hospital_directory.csv',mirrorCommit='22465962a50a99d5a64c4f78a16803cac6458115',status='historical mirror; exact government edition and checksum not verified'),
}
def clean(x):
    s=' '.join(unicodedata.normalize('NFKC',str(x or '')).split())
    return '' if s.casefold() in ('0','na','n/a','null','none','not available','-','\\n','nan') else s[:500]
def key(s): return ''.join(c for c in clean(s).casefold() if c.isalnum())
def phone(v):
    # Only institutional landline-shaped numbers; no named/officer/mobile columns.
    s=re.sub(r'[^0-9+]','',clean(v))
    if re.fullmatch(r'0[1-8][0-9]{9}',s): return s
    if re.fullmatch(r'\+91[1-8][0-9]{9}',s): return s
    if re.fullmatch(r'1800[0-9]{6,8}',s): return s
    return ''
def website(v):
    s=clean(v)
    if not s: return ''
    if s.startswith('www.'): s='https://'+s
    try:
        u=urlsplit(s)
        return s if u.scheme in ('http','https') and u.hostname and '.' in u.hostname and not u.username and not u.password and not u.query and not u.fragment else ''
    except ValueError: return ''
def email(v):
    s=clean(v).lower()
    return s if re.fullmatch(r'(info|contact|office|helpdesk|enquiry|enquiries|reception|bloodbank|hospital|admin)@[a-z0-9.-]+\.[a-z]{2,}',s) else ''
def classify(p):
    a,h=p.get('amenity'),p.get('healthcare')
    if a=='police': return 'police_station'
    if 'blood_bank' in (a,h): return 'blood_bank'
    if 'hospital' in (a,h): return 'hospital'
    return None
def point(g):
    try:
        q=shape(g)
        if q.is_empty or not q.is_valid: return None
        if q.geom_type=='Point': return q.x,q.y,'mapped_point'
        if q.geom_type in ('Polygon','MultiPolygon'):
            p=q.representative_point(); return p.x,p.y,'representative_point_not_entrance'
    except (ValueError,TypeError,AttributeError): pass
    return None
def coordinates(x,y,boundary,method):
    try:
        x,y=float(x),float(y)
        if not (math.isfinite(x) and math.isfinite(y) and 68<=x<=98 and 6<=y<=38): return None
        if not boundary.covers(Point(x,y)): return None
        return dict(type='Point',coordinates=[round(x,7),round(y,7)]),method
    except (TypeError,ValueError): return None
def sha(p):
    with open(p,'rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()
def hot_rows(path):
    with zipfile.ZipFile(path) as z:
        data=json.load(z.open('health_facilities.geojson'))
        for f in data['features']:
            p=f['properties']; yield dict(id=p.get('id'),kind=classify(p),name=p.get('name') or p.get('name_en'),coords=point(f['geometry']),state=p.get('adm1_name'),district=p.get('adm2_name'),address=p.get('addr_full'),city=p.get('addr_city'),sourceTag=p.get('source'))
def gov_rows(path,kind):
    with open(path,encoding=('utf-8-sig' if kind=='hospital' else 'cp1252'),errors='strict',newline='') as f:
        for i,r in enumerate(csv.DictReader(f),1):
            p={key(k):v for k,v in r.items() if k}
            if kind=='hospital':
                c=clean(p.get('locationcoordinates')).split(',')
                xy=(c[1],c[0],'source_reported') if len(c)==2 else None
                name=p.get('hospitalname'); tel=p.get('telephone'); addr=p.get('addressoriginalfirstline') or p.get('location'); em=p.get('hospitalprimaryemailid')
            else:
                xy=(p.get('longitude'),p.get('latitude'),'source_reported'); name=p.get('bloodbankname'); tel=p.get('contactno'); addr=p.get('address'); em=p.get('email')
            yield dict(id=clean(p.get('srno')) or str(i),kind=kind,name=name,coords=xy,state=p.get('state'),district=p.get('district'),city=p.get('city') or p.get('town'),address=addr,phone=tel,website=p.get('website'),email=em)
def osm_rows(path,nodes_only=False):
    import osmium
    from shapely import wkb
    factory=osmium.geom.WKBFactory()
    reader=osmium.io.Reader(str(path)); SOURCES['osm']['snapshot']=reader.header().get('osmosis_replication_timestamp') or None; reader.close()
    tags=(('amenity','police'),('amenity','hospital'),('amenity','blood_bank'),('healthcare','hospital'),('healthcare','blood_bank'))
    fp=(osmium.FileProcessor(str(path),osmium.osm.NODE) if nodes_only else osmium.FileProcessor(str(path)).with_locations().with_areas(osmium.filter.TagFilter(*tags))).with_filter(osmium.filter.TagFilter(*tags))
    for obj in fp:
        if obj.is_node():
            id_='node/'+str(obj.id)
            c=(obj.location.lon,obj.location.lat,'mapped_point') if obj.location.valid() else None
        elif obj.is_area():
            id_=('way/' if obj.from_way() else 'relation/')+str(obj.orig_id())
            try:
                g=wkb.loads(factory.create_multipolygon(obj),hex=True)
                if not g.is_valid or g.is_empty: c=None
                else:
                    p=g.representative_point();c=(p.x,p.y,'representative_point_not_entrance')
            except Exception: c=None
        else: continue
        p=dict(obj.tags);k=classify(p)
        if not k: continue
        yield dict(id=id_,kind=k,name=p.get('name') or p.get('name:en'),coords=c,state=p.get('addr:state'),district=p.get('addr:district'),city=p.get('addr:city'),address=p.get('addr:full') or p.get('addr:street'),phone=p.get('contact:phone') or p.get('phone'),website=p.get('contact:website') or p.get('website'),email=p.get('contact:email') or p.get('email'),sourceTag=p.get('source'))
def process(rows,source,boundary,checksum,records,aliases):
    count=Counter()
    src=SOURCES[source]
    for r in rows:
        count['raw']+=1
        if not r['kind']: count['other_category']+=1; continue
        count['target_category']+=1
        name=clean(r['name']); ident=clean(r['id'])
        if not name or not ident: count['missing_name_or_id']+=1; continue
        c=coordinates(r['coords'][0],r['coords'][1],boundary,r['coords'][2]) if r['coords'] else None
        if not c: count['invalid_or_outside_coordinates']+=1; continue
        loc,method=c
        ns='osm' if source in ('hot','osm') else source
        recordid=ns+':'+ident
        if ns=='osm' and not re.fullmatch(r'(node|way|relation)/[0-9]+',ident): count['invalid_source_id']+=1; continue
        if not key(name): count['missing_name_or_id']+=1; continue
        x,y=loc['coordinates']; dkey=(ns,r['kind'],key(name),round(x,4),round(y,4))
        prov=dict(src,sourceId=ident,sha256=checksum,reportedSource=clean(r.get('sourceTag')) or None)
        # Deduplicate only within a license/source layer; preserve alternatives across government and OSM.
        existing=records.get(recordid) or records.get(aliases.get(('id',recordid),'')) or (records.get(aliases[dkey]) if dkey in aliases else None)
        if existing:
            if existing['kind']!=r['kind']: count['conflicting_id']+=1; continue
            count['duplicates']+=1
            aliases[('id',recordid)]=existing['directoryId']
            if prov not in existing['provenance']: existing['provenance'].append(prov)
            for field,fn in [('phone',phone),('website',website),('email',email)]:
                v=fn(r.get(field))
                if v and not existing.get(field): existing[field]=v
            continue
        aliases[dkey]=recordid
        rec=dict(directoryId=recordid,kind=r['kind'],name=name,location=loc,coordinateMethod=method,coordinateValidation='India ADM0 boundary (approximate); not field verified',availability='unknown',state=clean(r.get('state')),district=clean(r.get('district')),city=clean(r.get('city')),address=clean(r.get('address')),phone=phone(r.get('phone')),website=website(r.get('website')),email=email(r.get('email')),provenance=[prov],license=src['license'])
        records[recordid]=rec; count['accepted_new']+=1
    return dict(count)

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--raw',type=Path,required=True);ap.add_argument('--out',type=Path,required=True);ap.add_argument('--include-gov-mirrors',action='store_true'); ap.add_argument('--pbf',action='store_true'); ap.add_argument('--nodes-only',action='store_true'); a=ap.parse_args()
    a.out.mkdir(parents=True,exist_ok=True)
    boundary_file=a.raw/'boundary.geojson'; boundary=prep(unary_union([shape(f['geometry']) for f in json.load(boundary_file.open())['features']]))
    inputs=[('hot','osm-health.zip',hot_rows)]
    if a.pbf: inputs.append(('osm','india.osm.pbf',lambda p:osm_rows(p,a.nodes_only)))
    if a.include_gov_mirrors: inputs.extend([('gov-blood','gov-blood-mirror.csv',lambda p:gov_rows(p,'blood_bank')),('gov-hospital','gov-hospital-candidate.csv',lambda p:gov_rows(p,'hospital'))])
    records={}; aliases={}; stats={}
    for source,file,reader in inputs:
        p=a.raw/file; print(f'Processing {source}: {file}',flush=True); checksum=sha(p)
        stats[source]=dict(process(reader(p),source,boundary,checksum,records,aliases),sha256=checksum)
    result={}
    for license in ['ODbL-1.0','GODL-India']:
        rs=[r for r in records.values() if r['license']==license]
        out=a.out/('osm.ndjson' if license=='ODbL-1.0' else 'government-mirrors.ndjson')
        with out.open('w',encoding='utf-8') as f:
            for r in sorted(rs,key=lambda r:r['directoryId']): f.write(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n')
        result[license]={'records':len(rs),'by_kind':dict(Counter(r['kind'] for r in rs)),'institutional_contact_records':sum(bool(r['phone'] or r['email'] or r['website']) for r in rs),'phone_records':sum(bool(r['phone']) for r in rs),'distinct_state_label_strings':len({r['state'] for r in rs if r['state']}),'output_sha256':sha(out)}
    report=dict(osm_extraction='nodes_only' if a.nodes_only else 'nodes_and_areas',source_counts=stats,output_counts=result,boundary_sha256=sha(boundary_file),notes='Counts are separate directory records, not unique institutions across licenses; no availability verified.')
    (a.out/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
if __name__=='__main__': main()
