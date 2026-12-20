'use client';
import {useState} from 'react';
import {Ambulance,MapPin,Navigation,ShieldCheck,Radio} from 'lucide-react';
type Candidate={id:string;name:string;address:string;distanceKm:number;phone:string;bedsAvailable:number|null;bedCountUpdatedAt:string|null};
type Result={hospital:{name:string;message:string;phone:string};traffic:{station:string|null;message:string|null;status:string};etaMinutes:number|null;navigationUrl:string;notice:string};
export default function DriverDispatch(){
 const [kind,setKind]=useState('medical'),[priority,setPriority]=useState('unknown'),[coords,setCoords]=useState<{latitude:number;longitude:number}|null>(null),[candidates,setCandidates]=useState<Candidate[]>([]),[selected,setSelected]=useState(''),[confirmed,setConfirmed]=useState(false),[organConfirmed,setOrganConfirmed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[result,setResult]=useState<Result|null>(null);
 async function send(hospitalId?:string){
  setBusy(true);setMessage('');
  try{
   const gps=await new Promise<{latitude:number;longitude:number}>((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve({latitude:p.coords.latitude,longitude:p.coords.longitude}),reject,{enableHighAccuracy:true,timeout:12000}));
   setCoords(gps);
   const r=await fetch('/api/dispatch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...gps,emergencyType:kind,priority,...(hospitalId?{hospitalId,confirmPickup:confirmed,organDestinationConfirmed:organConfirmed}:{})})});
   const d=await r.json();if(!r.ok)throw Error(d.error||'Service unavailable');
   if(hospitalId)setResult(d);else{setCandidates(d.candidates);setSelected(d.recommendedId||'');setConfirmed(false);setOrganConfirmed(false);setMessage(d.candidates.length?d.notice:'No participating specialty hospital has a recently reported available bed. Contact emergency control; directory listings are unverified.');}
  }catch(e){setMessage(e instanceof Error?e.message:'Location unavailable. Contact emergency control.');}finally{setBusy(false);}
 }
 return <section className="ops-panel mb-6">
  <div className="flex items-center gap-3 mb-4"><div className="ops-icon"><Ambulance size={25}/></div><div><h2 className="text-xl font-bold">Pickup & dispatch</h2><p className="ops-muted text-sm">Crew assessment only · no automated diagnosis</p></div></div>

  <div className="grid sm:grid-cols-2 gap-4">
   <label className="ops-label">Reported emergency<select disabled={busy||!!result} value={kind} onChange={e=>{setKind(e.target.value);setPriority(e.target.value==='organ_transport'?'critical':e.target.value==='maternity'?'urgent':'unknown');setConfirmed(false);setOrganConfirmed(false);setCandidates([]);setSelected('');setCoords(null)}} className="ops-input"><option value="medical">General medical</option><option value="heart_attack">Cardiac concern</option><option value="stroke">Stroke concern</option><option value="trauma">Trauma / accident</option><option value="burn">Burn injury</option><option value="pediatric">Pediatric emergency</option><option value="maternity">Maternity / labour pains</option><option value="organ_transport">Authorized organ transport</option></select></label>
   <label className="ops-label">Crew-reported priority<select disabled={busy||!!result||kind==='organ_transport'} value={priority} onChange={e=>{setPriority(e.target.value);setCandidates([]);setSelected('')}} className="ops-input"><option value="unknown">Not assessed</option><option value="critical">Critical — immediate review</option><option value="urgent">Urgent — prompt review</option><option value="routine">Routine — coordinate handover</option></select></label>
  </div>
  {!result&&<><button disabled={busy} className="ops-primary mt-4" onClick={()=>{setCoords(null);send()}}><MapPin size={17}/>{busy?'Checking…':'Find participating receiving centres'}</button>
  {candidates.length>0&&<div className="grid gap-3 mt-4">{candidates.map((h,i)=><label key={h.id} className="ops-choice"><input type="radio" name="hospital" value={h.id} checked={selected===h.id} onChange={()=>setSelected(h.id)}/><div className="flex-1"><strong>{h.name}</strong>{i===0&&kind!=='organ_transport'&&<span className="ml-2 text-xs font-bold text-teal-700">Nearest eligible · recommended</span> }<p className="ops-muted text-sm">{h.address} · {h.distanceKm} km straight-line (Haversine)</p><p className="ops-muted text-xs">{h.bedsAvailable===null?'Bed availability not recently reported':h.bedsAvailable+' beds reported available · not a reservation'}</p><a href={'tel:'+h.phone} className="text-teal-700 underline text-sm">Call receiving desk</a></div></label>)}
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> {kind==='organ_transport'?'Organ transport pickup confirmed; coordinator has reviewed the destination.':'Patient picked up; crew has reviewed this destination and will coordinate with receiving desk.'}</label>
   {kind==='organ_transport'&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={organConfirmed} onChange={e=>setOrganConfirmed(e.target.checked)}/> Authorized transplant coordinator designated this specific receiving centre.</label>}
   <button disabled={busy||!selected||!confirmed||(kind==='organ_transport'&&!organConfirmed)} onClick={()=>send(selected)} className="ops-primary"><Radio size={17}/> Queue pre-arrival & passage request</button></div>}</>}
  {message&&<p className="mt-3 ops-muted text-sm" role="status">{message}</p>}
  {result&&<div className="mt-5 space-y-3"><p className="ops-notice"><ShieldCheck size={18}/> Awaiting hospital acknowledgement · {result.traffic.status==='awaiting_acknowledgement'?'Traffic request queued':'No participating traffic station'}</p><h3 className="font-bold">{result.hospital.name}</h3><p>ETA: {result.etaMinutes===null?'Unavailable':result.etaMinutes+' min (traffic-aware estimate)'}</p><a className="ops-primary" href={result.navigationUrl} target="_blank" rel="noreferrer"><Navigation size={17}/> Open navigation after crew confirmation</a><p className="ops-muted text-sm">{result.notice}</p><details><summary>Hospital request preview</summary><pre className="whitespace-pre-wrap text-xs mt-2">{result.hospital.message}</pre></details><details><summary>Traffic request preview</summary><pre className="whitespace-pre-wrap text-xs mt-2">{result.traffic.message??'Not queued'}</pre></details></div>}
  <p className="mt-4 text-xs ops-muted">Do not operate the screen while driving. For immediate emergency help call <a className="underline" href="tel:112">112</a>.</p>
 </section>
}
