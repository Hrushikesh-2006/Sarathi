// Import checked-in licensed snapshots without Python. Never writes operational collections.
import { readFileSync,readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
const base=resolve('data/directory');
export function readSnapshot(name,license){
 const report=JSON.parse(readFileSync(resolve(base,'report.json'),'utf8')).output_counts[license];
 const files=readdirSync(resolve(base,'packed')).filter(f=>f.startsWith(name+'.gz.part-')).sort();
 if(!files.length)throw Error('Snapshot files missing');
 const data=gunzipSync(Buffer.concat(files.map(f=>readFileSync(resolve(base,'packed',f)))));
 if(createHash('sha256').update(data).digest('hex')!==report.output_sha256)throw Error('Snapshot checksum mismatch');
 const ids=new Set(),counts={};
 const rows=data.toString('utf8').split('\n').filter(Boolean).map(line=>{
  const r=JSON.parse(line),[lng,lat]=r.location?.coordinates??[];
  if(r.license!==license||r.availability!=='unknown'||!['hospital','police_station','blood_bank'].includes(r.kind)||!r.name||!r.directoryId||ids.has(r.directoryId)||r.location?.type!=='Point'||!Number.isFinite(lng)||!Number.isFinite(lat)||lng<68||lng>98||lat<6||lat>38||!r.provenance?.length||r.provenance.some(p=>p.license!==license||!/^[a-f0-9]{64}$/.test(p.sha256)||!p.sourceUrl))throw Error('Invalid directory row');
  ids.add(r.directoryId);counts[r.kind]=(counts[r.kind]||0)+1;return r;
 });
 if(rows.length!==report.records||Object.entries(report.by_kind).some(([k,v])=>counts[k]!==v))throw Error('Snapshot record count mismatch');
 return {rows,report};
}
export async function importLocalDirectory(uri,dbName,{includeGovernment=true,localOnly=true}={}){
 if(!uri||!dbName)throw Error('MongoDB configuration required');
 if(localOnly&&!/^mongodb:\/\/127\.0\.0\.1:\d+\/?(?:\?.*)?$/.test(uri))throw Error('Automatic import restricted to a local MongoDB server');
 const connection=await mongoose.createConnection(uri,{dbName,serverSelectionTimeoutMS:5000}).asPromise();
 try{
  for(const [name,license,collection] of [['osm','ODbL-1.0','directory_osm'],...(includeGovernment?[['government-mirrors','GODL-India','directory_government']]:[])]){
   const {rows,report}=readSnapshot(name,license);
   const c=connection.db.collection(collection),metadata=connection.db.collection('directory_import_meta');
   const marker=await metadata.findOne({_id:collection});
   if(marker?.sha256===report.output_sha256&&await c.countDocuments({})===rows.length){console.log(collection+': '+rows.length+' verified snapshot records already imported');continue;}
   await c.createIndex({directoryId:1},{unique:true});await c.createIndex({location:'2dsphere',kind:1});await c.createIndex({kind:1,name:1});
   for(let i=0;i<rows.length;i+=500)await c.bulkWrite(rows.slice(i,i+500).map(r=>({updateOne:{filter:{directoryId:r.directoryId},update:{$set:r},upsert:true}})),{ordered:true});
   await metadata.updateOne({_id:collection},{$set:{sha256:report.output_sha256,count:rows.length,importedAt:new Date()}},{upsert:true});
   console.log(collection+': '+rows.length+' reference records imported; '+await c.countDocuments({})+' total collection records');
  }
 }finally{await connection.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
   if(!process.argv.includes('--apply')){for(const [name,license] of [['osm','ODbL-1.0'],['government-mirrors','GODL-India']])console.log(name+': '+readSnapshot(name,license).rows.length+' validated records (no database writes)');}
   else await importLocalDirectory(process.env.MONGODB_URI,process.env.MONGODB_DB_NAME,{localOnly:false,includeGovernment:process.argv.includes('--include-gov-mirrors')});
 }catch(e){console.error('Directory import failed: '+e.name);process.exitCode=1}
}
