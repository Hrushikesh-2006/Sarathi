'use client';
import { useState, FormEvent } from 'react';

type Facility = {directoryId:string; name:string; address?:string; state?:string; city?:string; district?:string; phone?:string; website?:string; email?:string; distanceMeters:number; coordinateMethod:string; location:{coordinates:[number,number]}; provenance:{attribution:string; sourceUrl:string; licenseUrl:string; snapshot?:string; status?:string}[]};
export default function DirectoryPage() {
  const [kind,setKind]=useState('hospital'), [source,setSource]=useState('osm');
  const [lat,setLat]=useState(''), [lng,setLng]=useState('');
  const [rows,setRows]=useState<Facility[]>([]), [status,setStatus]=useState(''), [busy,setBusy]=useState(false);
  async function submit(e:FormEvent) {
    e.preventDefault();setBusy(true);setRows([]);setStatus('');
    try {
      const p=new URLSearchParams({kind,source,lat,lng,radiusKm:'50',limit:'50'});
      const r=await fetch('/api/directory?'+p), data=await r.json();
      if(!r.ok) throw new Error(data.error || 'Directory unavailable');
      setRows(data.records);setStatus(data.records.length ? data.records.length+' directory results' : 'No records found within 50 km for this source.');
    } catch(e) {setStatus(e instanceof Error ? e.message : 'Directory unavailable');} finally {setBusy(false);}
  }
  function locate(){if(!navigator.geolocation){setStatus('Location is not supported by your browser.');return;} navigator.geolocation.getCurrentPosition(p=>{setLat(String(p.coords.latitude));setLng(String(p.coords.longitude));setStatus('Location ready. Select Search.');},()=>setStatus('Location unavailable. Enter coordinates manually.'),{timeout:10000});}
  return <main className="mx-auto max-w-5xl px-5 py-10 text-slate-900 bg-white min-h-screen">
    <a className="text-blue-700 underline" href="/">SARATHI home</a>
    <h1 className="text-3xl font-bold mt-6">India emergency directory</h1>
    <p className="mt-2 text-slate-600">Reference listings only. Call the institution to confirm address, contact and service availability. No live beds, blood stock or dispatch status.</p>
    <form onSubmit={submit} className="mt-6 grid gap-4 rounded-xl border p-5 sm:grid-cols-2">
      <label>Facility type<select className="block w-full rounded border p-2" value={kind} disabled={busy} onChange={e=>{setKind(e.target.value);setRows([]);setStatus('');}}><option value="hospital">Hospitals</option><option value="police_station">Police stations</option><option value="blood_bank">Blood banks</option></select></label>
      <label>Data source<select className="block w-full rounded border p-2" value={source} disabled={busy} onChange={e=>{setSource(e.target.value);setRows([]);setStatus('');}}><option value="osm">OpenStreetMap</option><option value="government">Historical government mirror</option></select></label>
      <label>Latitude<input className="block w-full rounded border p-2" type="number" step="any" value={lat} onChange={e=>setLat(e.target.value)} required /></label>
      <label>Longitude<input className="block w-full rounded border p-2" type="number" step="any" value={lng} onChange={e=>setLng(e.target.value)} required /></label>
      <button disabled={busy} type="button" className="rounded border p-3" onClick={locate}>Use my location</button><button disabled={busy} className="rounded bg-slate-900 p-3 text-white" type="submit">{busy?'Searching…':'Search within 50 km'}</button>
    </form>
    <p role="status" className="my-5">{status}</p>
    <ul className="grid gap-4">{rows.map(r=><li key={r.directoryId} className="rounded-xl border p-5">
      <h2 className="font-semibold text-lg">{r.name}</h2><p className="text-slate-600">{[r.address,r.city,r.district,r.state].filter(Boolean).join(', ')||'Address not supplied'}</p>
      <p>{(r.distanceMeters/1000).toFixed(1)} km straight-line · Availability unknown</p>
      <p>Phone: {r.phone||'Not provided'} {r.email && <span> · {r.email}</span>} {r.website && /^https?:\/\//i.test(r.website) && <a className="underline" href={r.website} target="_blank" rel="noreferrer"> · Website</a>}</p>
      <p className="text-sm">Coordinate: {r.location.coordinates[1]}, {r.location.coordinates[0]} · {r.coordinateMethod==='mapped_point'?'Mapped point':r.coordinateMethod==='source_reported'?'Reported point':'Approximate area point, not entrance'}</p>
      <div className="mt-2 text-sm">{r.provenance.map((p,i)=><p key={i}><a className="underline" href={p.sourceUrl} target="_blank" rel="noreferrer">{p.attribution}</a> · <a className="underline" href={p.licenseUrl} target="_blank" rel="noreferrer">License</a> · {p.snapshot||'Snapshot date unknown'} {p.status && ' · '+p.status}</p>)}</div>
    </li>)}</ul>
  </main>;
}
