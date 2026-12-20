'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import HospitalCapacity from '@/components/dispatch/HospitalCapacity';
import {priorityRank} from '@/lib/dispatch';
import { Ambulance, Clock3, MapPinned, Phone, User, ShieldCheck } from 'lucide-react';

type HospitalCase = {
  id: string;
  emergencyType: string;
  priority?: string;
  hospitalAlertMessage?: string;
  status: string;
  hospitalCaseStatus: 'pending' | 'registered' | 'ready';
  etaMinutes: number | null;
  etaUpdatedAt?: string|null;
  user: {
    fullName: string;
    phone: string;
  } | null;
  driver: {
    fullName: string;
    phone: string;
    vehicleNumber: string;
    vehicleType?: string;
    mapUrl: string | null;
  } | null;
  pickupMapUrl: string | null;
  hospitalMapUrl: string | null;
  createdAt: string;
  completedAt?: string | null;
};

type HospitalSession = {
  id: string;
  name: string;
  phone: string;
  address?: string;
};

export default function HospitalDashboardPage() {
  const [hospital, setHospital] = useState<HospitalSession | null>(null);
  const [cases, setCases] = useState<HospitalCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingCaseId, setUpdatingCaseId] = useState('');
  const [activeCount,setActiveCount] = useState<number|null>(null);
  const [lastSync,setLastSync] = useState<Date|null>(null);
  const [sessionError,setSessionError] = useState('');

  useEffect(() => {
    let live=true;
    async function restore(){
      try {
        const r=await fetch('/api/auth/session',{cache:'no-store'});
        if(r.status===401){localStorage.removeItem('currentHospital');window.location.replace('/hospital-login');return;}
        if(!r.ok)throw Error('Unable to verify institution session.');
        const {account,role}=await r.json();
        if(role!=='hospital'){window.location.replace('/hospital-login');return;}
        if(live)setHospital(account);
      }catch(e){if(live){setSessionError(String(e));setLoading(false);}}
    }
    void restore();
    return ()=>{live=false};
  }, []);

  const fetchCases = useCallback(async () => {
    if (!hospital?.id) return;
    // Keep existing cards visible during background polling.
    try {
      const response = await fetch('/api/hospital/cases',{cache:'no-store'});
      if(response.status===401){localStorage.removeItem('currentHospital');window.location.replace('/hospital-login');return;}
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load cases.');
      }
      setCases(data.cases ?? []);
      setActiveCount(data.activeCount ?? null);
      setLastSync(new Date());
      setError('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Failed to load cases.');
    } finally {
      setLoading(false);
    }
  }, [hospital?.id]);

  useEffect(() => {
    if (!hospital?.id) return;
    fetchCases();
    const interval = setInterval(fetchCases, 7000);
    return () => clearInterval(interval);
  }, [hospital?.id, fetchCases]);

  const activeCases = useMemo(
    () => cases.filter((item) => ['assigned', 'in-progress', 'accepted'].includes(item.status)).sort((a,b)=>priorityRank(a.priority)-priorityRank(b.priority)),
    [cases]
  );

  async function updateCaseStatus(caseId: string, hospitalCaseStatus: 'registered' | 'ready') {
    setUpdatingCaseId(caseId);
    setError('');
    try {
      const response = await fetch('/api/hospital/cases', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tripId: caseId, hospitalCaseStatus }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to update case.');
      }
      await fetchCases();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Failed to update case.');
    } finally {
      setUpdatingCaseId('');
    }
  }

  async function logout() {
    await fetch('/api/auth/logout',{method:'POST'});
    localStorage.removeItem('currentHospital');
    window.location.href = '/hospital-login';
  }

  if(!hospital)return <main className="ops-shell min-h-screen p-6"><div className="ops-panel max-w-lg mx-auto"><h1 className="text-xl font-bold">Hospital Emergency Desk</h1><p role="status" className="mt-3">{sessionError || 'Verifying your institution session…'}</p>{sessionError&&<button className="ops-primary mt-4" onClick={()=>location.reload()}>Retry</button>}</div></main>;
  const history=cases.filter(c=>c.status==='completed');
  return (
    <div className="ops-shell min-h-screen p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-4xl font-black">Hospital Emergency Desk</h1>
            <p className="text-slate-300">{hospital.name}</p>
            {hospital.address&&<p className="ops-muted text-sm">{hospital.address}</p>}
          </div>
          <button onClick={logout} className="px-4 py-2 bg-red-600 hover:bg-red-700 rounded-lg font-semibold">
            Logout
          </button>
        </div>

        <HospitalCapacity/>
        {error && <div className="mb-4 bg-red-900/40 border border-red-700 rounded-lg p-3 text-red-200">{error}</div>}

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6" aria-label="Receiving desk overview">
          {[
            ['Incoming cases',activeCount??'—'],
            ['Critical cases',activeCases.filter(c=>c.priority==='critical').length],
            ['Awaiting acknowledgement',activeCases.filter(c=>c.hospitalCaseStatus==='pending').length],
            ['Team ready',activeCases.filter(c=>c.hospitalCaseStatus==='ready').length],
          ].map(([label,value])=><div key={label} className="ops-panel"><p className="ops-muted text-sm">{label}</p><p className="text-2xl font-bold mt-1">{value}</p></div>)}
        </section>
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <h2 className="text-xl font-bold">Incoming ambulances</h2>
          <p className="ops-muted text-xs" role="status">{lastSync? (error?'Last known data · ':'Updated ')+lastSync.toLocaleTimeString():'Connecting to dispatch…'}</p>
        </div>
        {activeCount!==null&&activeCount>activeCases.length&&<p className="ops-notice mb-3">Showing {activeCases.length} of {activeCount} incoming cases. Contact dispatch for the remainder.</p>}
        {loading && <p className="text-slate-300">Loading hospital cases...</p>}
        {!loading && !error && activeCases.length === 0 && (
          <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-6 text-slate-300">
            No active incoming ambulance cases for this hospital.
          </div>
        )}

        <div className="grid lg:grid-cols-2 gap-5">
          {activeCases.map((item) => (
            <div key={item.id} className="ops-panel space-y-3 min-w-0">
              <p className="ops-notice">Crew priority: {item.priority||"unknown"}</p>{item.hospitalAlertMessage&&<details><summary>Pre-arrival handover</summary><pre className="whitespace-pre-wrap text-xs mt-2">{item.hospitalAlertMessage}</pre></details>}
              <div className="grid grid-cols-1 sm:grid-cols-2 items-start gap-3">
                <div>
                  <p className="text-xs text-slate-400">Case ID</p>
                  <p className="font-semibold break-all">{item.id}</p>
                </div>
                <div className="sm:text-right">
                  <p className="text-xs text-slate-400">Emergency</p>
                  <p className="font-bold text-amber-300 uppercase">{item.emergencyType.replaceAll("_"," ")}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-slate-900/70 rounded-lg p-3">
                  <p className="text-slate-400">Trip Status</p>
                  <p className="font-semibold">{item.status}</p>
                </div>
                <div className="bg-slate-900/70 rounded-lg p-3">
                  <p className="text-slate-400">Case Prep</p>
                  <p className="font-semibold">{item.hospitalCaseStatus}</p>
                </div>
              </div>

              <div className="text-sm space-y-1">
                <p className="flex items-center gap-2"><Clock3 size={14} /> ETA: {item.etaMinutes===null?'Unknown':item.etaMinutes+' min (last estimate)'} {item.etaUpdatedAt&&<span className='ops-muted text-xs'>· {new Date(item.etaUpdatedAt).toLocaleTimeString()}</span>}</p>
                <p className="flex items-center gap-2"><User size={14} /> User: {item.user?.fullName ?? 'N/A'} ({item.user?.phone ?? 'N/A'})</p>
                <p className="flex items-center gap-2"><Ambulance size={14} /> Driver: {item.driver?.fullName ?? 'N/A'} | Vehicle: {item.driver?.vehicleNumber ?? 'N/A'} {item.driver?.vehicleType && '('+item.driver.vehicleType+')'}</p>
                <p className="flex items-center gap-2"><Phone size={14} /> Driver Contact: {item.driver?.phone ?? 'N/A'}</p>
              </div>

              <div className="flex gap-3 flex-wrap">
                {item.driver?.mapUrl && (
                  <a href={item.driver.mapUrl} target="_blank" rel="noreferrer" className="px-3 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm inline-flex items-center gap-2">
                    <MapPinned size={14} />
                    Last known ambulance position
                  </a>
                )}
                {item.pickupMapUrl && (
                  <a href={item.pickupMapUrl} target="_blank" rel="noreferrer" className="px-3 py-2 bg-cyan-700 hover:bg-cyan-800 rounded-lg text-sm">
                    Pickup Location
                  </a>
                )}
                {item.hospitalMapUrl && (
                  <a href={item.hospitalMapUrl} target="_blank" rel="noreferrer" className="px-3 py-2 bg-violet-700 hover:bg-violet-800 rounded-lg text-sm">
                    Hospital Route
                  </a>
                )}
              </div>

              <div className="flex gap-2 flex-wrap pt-2 border-t border-slate-700">
                <button
                  onClick={() => updateCaseStatus(item.id, 'registered')}
                  disabled={updatingCaseId === item.id || item.hospitalCaseStatus !== 'pending'}
                  className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-900 disabled:text-emerald-200 rounded-lg text-sm inline-flex items-center gap-2"
                >
                  <ShieldCheck size={14} />
                  Acknowledge case
                </button>
                <button
                  onClick={() => updateCaseStatus(item.id, 'ready')}
                  disabled={updatingCaseId === item.id || item.hospitalCaseStatus !== 'registered'}
                  className="px-3 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-amber-900 disabled:text-amber-200 rounded-lg text-sm"
                >
                  Mark Team Ready
                </button>
              </div>
            </div>
          ))}
        </div>
        <section className="ops-panel mt-6">
          <h2 className="text-lg font-bold mb-3">Recent completed transports</h2>
          {history.length===0?<p className="ops-muted text-sm">No completed transports reported.</p>:
           <div className="divide-y divide-slate-200">{history.map(c=><div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold capitalize">{c.emergencyType.replaceAll('_',' ')}</p><p className="ops-muted text-xs">{c.driver?.vehicleNumber??'Vehicle not recorded'} · {c.completedAt?new Date(c.completedAt).toLocaleString():'Completion time not recorded'}</p></div><span className="ops-notice">Transport completed</span></div>)}</div>}
          <p className="ops-muted text-xs mt-3">Transport completion is not a medical discharge record. Bed capacity remains management-controlled.</p>
        </section>
      </div>
    </div>
  );
}
