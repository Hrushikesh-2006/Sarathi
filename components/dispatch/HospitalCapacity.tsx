'use client';
import {useEffect,useState} from 'react';
import {BedDouble,RefreshCw} from 'lucide-react';
type Capacity={accepting:boolean;updatedAt:string|null;totalBeds:number|null;bedsAvailable:number|null;bedCountUpdatedAt:string|null};
export default function HospitalCapacity(){
 const [data,setData]=useState<Capacity|null>(null),[total,setTotal]=useState(''),[available,setAvailable]=useState(''),[accepting,setAccepting]=useState(false),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const [now,setNow]=useState(Date.now());
 function apply(d:Capacity){setData(d);setTotal(d.totalBeds===null?'':String(d.totalBeds));setAvailable(d.bedsAvailable===null?'':String(d.bedsAvailable));setAccepting(d.accepting);setNow(Date.now());}
 async function refresh(){setBusy(true);try{const r=await fetch('/api/hospital/capacity',{cache:'no-store'});if(!r.ok)throw Error('Unable to load capacity. Sign in again or retry.');apply(await r.json());setStatus('');}catch(e){setStatus(String(e));}finally{setBusy(false);}}
 useEffect(()=>{void refresh();const t=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(t)},[]);
 const valid=/^\d+$/.test(total)&&/^\d+$/.test(available)&&Number(total)<=100000&&Number(available)<=Number(total);
 const fresh=!!data?.bedCountUpdatedAt&&now-new Date(data.bedCountUpdatedAt).getTime()<30*60000;
 async function save(e:React.FormEvent){e.preventDefault();if(!valid||!data)return;setBusy(true);setStatus('');try{const r=await fetch('/api/hospital/capacity',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({totalBeds:Number(total),bedsAvailable:Number(available),isEmergencyAvailable:accepting})});const d=await r.json();if(!r.ok)throw Error(d.error);apply(d);setStatus('Hospital-reported capacity saved.');}catch(e){setStatus(String(e));}finally{setBusy(false);}}
 return <section className="ops-panel mb-5"><div className="flex gap-3 items-center mb-4"><div className="ops-icon"><BedDouble size={24}/></div><div><h2 className="font-bold text-lg">Bed availability & receiving status</h2><p className="ops-muted text-sm">Hospital management only · Confirm capacity every 30 minutes.</p></div></div>
 <div className="grid sm:grid-cols-2 gap-3 mb-4">
 <div className="rounded-xl bg-teal-50 p-3"><p className="ops-muted text-sm">Last reported available beds</p><p className="font-bold text-2xl">{data?.bedsAvailable??'—'} <span className="text-sm font-normal">/ {data?.totalBeds??'—'}</span></p></div>
 <div className="rounded-xl bg-slate-100 p-3"><p className="ops-muted text-sm">Dispatch availability</p><p className="font-semibold">{!data?.bedCountUpdatedAt?'Not reported':!fresh?'Stale · update required':data.accepting&&Number(data.bedsAvailable)>0?'Receiving requests':'Not receiving requests'}</p></div>
 </div>
 <form onSubmit={save} className="grid sm:grid-cols-2 gap-4">
 <label className="ops-label">Total beds<input className="ops-input" type="number" min="0" max="100000" step="1" value={total} onChange={e=>setTotal(e.target.value)} required disabled={busy||!data}/></label>
 <label className="ops-label">Available beds<input className="ops-input" type="number" min="0" max={total||undefined} step="1" value={available} onChange={e=>setAvailable(e.target.value)} required disabled={busy||!data}/></label>
 <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={accepting} onChange={e=>setAccepting(e.target.checked)} disabled={busy||!data}/> Receiving desk accepting requests</label>
 <div className="flex flex-wrap gap-2"><button className="ops-primary" disabled={busy||!data||!valid}>Save capacity</button><button type="button" className="ops-secondary" onClick={refresh} disabled={busy}><RefreshCw size={15}/> Refresh</button></div>
 </form>{total!==''&&available!==''&&!valid&&<p role="alert" className="text-sm text-red-700 mt-2">Enter whole bed counts, with available beds between zero and total.</p>}
 <p className="ops-muted text-xs mt-3">Last bed update: {data?.bedCountUpdatedAt?new Date(data.bedCountUpdatedAt).toLocaleString():'Not reported'}. No automatic reservations.</p>{status&&<p className="mt-2 text-sm" role="status">{status}</p>}</section>
}
