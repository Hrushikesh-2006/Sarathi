import {NextRequest,NextResponse} from 'next/server';
import {oauthConfig,verifyOAuthState,googleIdentity,OAUTH_COOKIE} from '@/lib/google-oauth';
import {withSession} from '@/lib/session';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import Driver from '@/models/Driver';
export async function GET(req:NextRequest){
 const config=oauthConfig();if(!config)return NextResponse.json({error:'Google sign-in not configured.'},{status:503});
 const redirect=(path:string)=>{const r=NextResponse.redirect(new URL(path,config.origin));r.cookies.set(OAUTH_COOKIE,'',{path:'/api/auth/google',maxAge:0,httpOnly:true,sameSite:'lax',secure:config.origin.startsWith('https:')});r.headers.set('Cache-Control','no-store');r.headers.set('Referrer-Policy','no-referrer');return r;};
 const flow=verifyOAuthState(req.cookies.get(OAUTH_COOKIE)?.value,req.nextUrl.searchParams.get('state'),config.secret);
 const login=flow?.role==='driver'?'/driver-login':'/public-login';
 const error=(reason:string)=>redirect(login+'?google_error='+reason);
 const code=req.nextUrl.searchParams.get('code');
 if(!flow||!code||req.nextUrl.searchParams.has('error'))return error('cancelled_or_invalid');
 try{
  const token=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:config.clientId,client_secret:config.clientSecret,code,code_verifier:flow.verifier,redirect_uri:config.redirectUri,grant_type:'authorization_code'}),signal:AbortSignal.timeout(10000),cache:'no-store'});
  if(!token.ok)return error('unavailable');
  const {access_token}=await token.json();if(typeof access_token!=='string'||!access_token)return error('unavailable');
  // Only trust the identity response from Google's HTTPS endpoint following our code exchange.
  const userinfo=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+access_token},signal:AbortSignal.timeout(10000),cache:'no-store'});
  const identity=userinfo.ok?googleIdentity(await userinfo.json()):null;if(!identity)return error('unverified_email');
  await connectDB();
  if(flow.role==='driver'){
   const existing=await Driver.findOne({googleSub:identity.sub});
   if(flow.linkId){
    const linked=await Driver.findOne({_id:flow.linkId}).select('+googleSub');if(!linked||linked.email!==identity.email||(linked.googleSub&&linked.googleSub!==identity.sub)||(existing&&String(existing._id)!==flow.linkId))return error('account_conflict');
    await Driver.updateOne({_id:linked._id},{$set:{googleSub:identity.sub}});return withSession(redirect('/auth/google/complete'),linked._id,'driver');
   }
   if(existing)return withSession(redirect('/auth/google/complete'),existing._id,'driver');
   if(await Driver.exists({email:identity.email}))return error('link_existing');
  }
  let user=await User.findOne({googleSub:identity.sub});
  if(flow.linkId&&flow.role==='user'){
   const linked=await User.findOne({_id:flow.linkId}).select('+googleSub');if(!linked||linked.email!==identity.email||(linked.googleSub&&linked.googleSub!==identity.sub)||(user&&String(user._id)!==flow.linkId))return error('account_conflict');
   await User.updateOne({_id:linked._id},{$set:{googleSub:identity.sub}});user=linked;
  }
  if(!user){if(await User.exists({email:identity.email}))return error('link_existing');user=await User.create({fullName:identity.name,email:identity.email,googleSub:identity.sub});}
  return withSession(redirect(flow.role==='driver'?'/driver-google-profile':'/auth/google/complete'),user._id,'user');
 }catch{return error('unavailable');}
}
