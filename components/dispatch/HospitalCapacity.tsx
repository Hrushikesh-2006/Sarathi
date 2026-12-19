'use client';
import {useEffect,useState} from 'react';
import {BedDouble,RefreshCw} from 'lucide-react';
type Capacity={accepting:boolean;updatedAt:string|null;totalBeds:number|null;bedsAvailable:number|null;bedCountUpdatedAt:string|null};
export default function HospitalCapacity(){
 const [data,setData]=useState<Capacity|null>(null),[total,setTotal]=useState(''),[available,setAvailable]=useState(''),[accepting,setAccepting]=useState(false),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 function apply(d:Capacity){setData(d);setTotal(d.totalBeds===null?'':String(d.totalBeds));setAvailable(d.bedsAvailable===null?'':String(d.bedsAvailable));setAccepting(d.accepting);}
 async function refresh(){setBusy(true);try{const r=await fetch('/api/hospital/capacity',{cache:'no-store'});if(!r.ok)throw Error('Unable to load capacity. Sign in again or retry.');apply(await r.json());setStatus('');}catch(e){setStatus(String(e));}finally{setBusy(false);}}
 useEffect(()=>{void refresh()},[]);
 async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setStatus('');try{const r=await fetch('/api/hospital/capacity',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({totalBeds:Number(total),bedsAvailable:Number(available),isEmergencyAvailable:accepting})});const d=await r.json();if(!r.ok)throw Error(d.error);apply(d);setStatus('Hospital-reported capacity saved.');}catch(e){setStatus(String(e));}finally{setBusy(false);}}
 return <section className="ops-panel mb-5"><div className="flex gap-3 items-center mb-4"><div className="ops-icon"><BedDouble size={24}/></div><div><h2 className="font-bold text-lg">Bed availability & receiving status</h2><p className="ops-muted text-sm">Hospital management only · refresh every 30 minutes. No automatic reservations.</p></div></div>
 <form onSubmit={save} className="grid sm:grid-cols-2 gap-4">
 <label className="ops-label">Total beds<input className="ops-input" type="number" min="0" max="100000" step="1" value={total} onChange={e=>setTotal(e.target.value)} required disabled={busy||!data}/></label>
 <label className="ops-label">Available beds<input className="ops-input" type="number" min="0" max={total||undefined} step="1" value={available} onChange={e=>setAvailable(e.target.value)} required disabled={busy||!data}/></label>
 <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={accepting} onChange={e=>setAccepting(e.target.checked)} disabled={busy||!data}/> Receiving desk accepting requests</label>
 <div className="flex flex-wrap gap-2"><button className="ops-primary" disabled={busy||!data||total===''||available===''}>Save capacity</button><button type="button" className="ops-secondary" onClick={refresh} disabled={busy}><RefreshCw size={15}/> Refresh</button></div>
 </form><p className="ops-muted text-xs mt-3">Last bed update: {data?.bedCountUpdatedAt?new Date(data.bedCountUpdatedAt).toLocaleString():'Not reported'}</p>{status&&<p className="mt-2 text-sm" role="status">{status}</p>}</section>
}
