import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
export type Role = 'driver' | 'hospital' | 'police' | 'user' | 'guest';
type Session = { id: string; role: Role; exp: number };
const COOKIE='sarathi_session';
function key() { const k=process.env.SARATHI_SESSION_SECRET; if(!k || k.length<32) throw new Error('Session service not configured'); return k; }
function sign(p:string) { return createHmac('sha256',key()).update(p).digest('base64url'); }
export function sameOrigin(request:NextRequest):boolean {
 try {
  if(['GET','HEAD','OPTIONS'].includes(request.method))return true;
  if(request.headers.get('sec-fetch-site')==='cross-site')return false;
  const origin=request.headers.get('origin');if(!origin)return true;
  const from=new URL(origin),host=request.headers.get('host')||request.nextUrl.host;
  return ['http:','https:'].includes(from.protocol)&&from.host.toLowerCase()===host.toLowerCase();
 }catch{return false;}
}
export function session(request:NextRequest,role?:Role):Session|null {
  try {
    if(!sameOrigin(request))return null;
    const token=request.cookies.get(COOKIE)?.value;
    if(!token) return null;
    const [p,s,extra]=token.split('.');
    if(!p||!s||extra) return null;
    const actual=Buffer.from(s),expected=Buffer.from(sign(p));
    if(actual.length!==expected.length||!timingSafeEqual(actual,expected)) return null;
    const v=JSON.parse(Buffer.from(p,'base64url').toString()) as Session;
    if(!/^[a-f0-9]{24}$/i.test(v.id)||!['driver','hospital','police','user','guest'].includes(v.role)||v.exp<=Date.now()||(role&&role!==v.role))return null;
    return v;
  }catch{return null;}
}
export function withSession(res:NextResponse,id:unknown,role:Role) {
  const p=Buffer.from(JSON.stringify({id:String(id),role,exp:Date.now()+8*60*60*1000})).toString('base64url');
  res.cookies.set(COOKIE,p+'.'+sign(p),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:8*60*60});
  return res;
}
export function denied(){return NextResponse.json({error:'Sign in with the authorized account to continue.'},{status:401});}
export function clearSession(res:NextResponse){res.cookies.set(COOKIE,'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:0});return res;}
