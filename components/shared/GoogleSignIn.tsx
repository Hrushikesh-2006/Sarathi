'use client';
import {useEffect,useState} from 'react';
export default function GoogleSignIn({role,link=false}:{role:'driver'|'user';link?:boolean}){
 const [enabled,setEnabled]=useState<boolean|null>(null);
 useEffect(()=>{fetch('/api/config',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>setEnabled(d?.google===true)).catch(()=>setEnabled(false))},[]);
 if(enabled)return <a href={'/api/auth/google/start?role='+role+(link?'&link=1':'')} className="flex items-center justify-center gap-3 rounded-xl bg-white border border-slate-200 text-slate-900 font-semibold px-4 py-3 mb-4 hover:bg-slate-100"><span className="font-black text-blue-600 text-xl" aria-hidden="true">G</span>{link?'Link Google account':'Continue with Google'}</a>;
 if(link)return null;
 return <div className="mb-4 rounded-xl border border-slate-400/40 p-3 text-sm text-center" role="status">{enabled===null?'Checking Google sign-in…':'Google sign-in is not configured on this server. Use email and password.'}</div>;
}
