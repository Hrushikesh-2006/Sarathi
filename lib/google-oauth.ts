import {createHmac,createHash,randomBytes,timingSafeEqual} from 'node:crypto';
export type OAuthRole='user'|'driver';
export type OAuthState={state:string;verifier:string;role:OAuthRole;linkId?:string;exp:number};
export function oauthConfig(){
 const clientId=process.env.GOOGLE_OAUTH_CLIENT_ID,clientSecret=process.env.GOOGLE_OAUTH_CLIENT_SECRET,appUrl=process.env.SARATHI_APP_URL,secret=process.env.SARATHI_SESSION_SECRET;
 if(!clientId||!clientSecret||!appUrl||!secret||secret.length<32)return null;
 try{const u=new URL(appUrl);if(u.username||u.password||u.pathname!=='/'||u.search||u.hash||!(u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))))return null;return {clientId,clientSecret,origin:u.origin,secret,redirectUri:u.origin+'/api/auth/google/callback'};}catch{return null}
}
function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function signature(payload:string,secret:string){return createHmac('sha256',secret).update('google-oauth:'+payload).digest('base64url');}
export function createOAuthState(role:OAuthRole,secret:string,linkId?:string){
 const data:OAuthState={state:randomBytes(32).toString('base64url'),verifier:randomBytes(48).toString('base64url'),role,linkId,exp:Date.now()+600000};
 const payload=Buffer.from(JSON.stringify(data)).toString('base64url');
 return {data,cookie:payload+'.'+signature(payload,secret),challenge:createHash('sha256').update(data.verifier).digest('base64url')};
}
export function verifyOAuthState(token:string|undefined,state:string|null,secret:string):OAuthState|null{
 try{if(!token||!state)return null;const [p,s,extra]=token.split('.');if(!p||!s||extra||!equal(s,signature(p,secret)))return null;const d=JSON.parse(Buffer.from(p,'base64url').toString()) as OAuthState;if(!['user','driver'].includes(d.role)||d.exp<=Date.now()||!equal(d.state,state)||!d.verifier)return null;return d;}catch{return null;}
}
export function googleIdentity(info:unknown){
 if(!info||typeof info!=='object')return null;
 const v=info as Record<string,unknown>;
 if(typeof v.sub!=='string'||!v.sub||v.sub.length>255||v.email_verified!==true||typeof v.email!=='string'||!/^\S+@\S+\.\S+$/.test(v.email)||v.email.length>254)return null;
 return {sub:v.sub,email:v.email.trim().toLowerCase(),name:typeof v.name==='string'&&v.name.trim()?v.name.trim().slice(0,120):'Google user'};
}
export const OAUTH_COOKIE='sarathi_google_oauth';
