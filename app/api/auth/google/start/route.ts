import {NextRequest,NextResponse} from 'next/server';
import {createOAuthState,oauthConfig,OAUTH_COOKIE} from '@/lib/google-oauth';
import {session} from '@/lib/session';
export async function GET(req:NextRequest){
 const role=req.nextUrl.searchParams.get('role')==='driver'?'driver':'user';
 const config=oauthConfig();if(!config){const url=req.nextUrl.clone();url.pathname=role==='driver'?'/driver-login':'/public-login';url.search='?google_error=not_configured';return NextResponse.redirect(url);}
 const linking=req.nextUrl.searchParams.get('link')==='1';
 const actor=linking?session(req,role):null;
 if(linking&&!actor)return NextResponse.json({error:'Sign in with existing credentials before linking Google.'},{status:401});
 const flow=createOAuthState(role,config.secret,actor?.id);
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 for(const [k,v] of Object.entries({client_id:config.clientId,redirect_uri:config.redirectUri,response_type:'code',scope:'openid email profile',state:flow.data.state,code_challenge:flow.challenge,code_challenge_method:'S256',prompt:'select_account'}))url.searchParams.set(k,v);
 const response=NextResponse.redirect(url);response.cookies.set(OAUTH_COOKIE,flow.cookie,{httpOnly:true,secure:config.origin.startsWith('https:'),sameSite:'lax',path:'/api/auth/google',maxAge:600});response.headers.set('Cache-Control','no-store');return response;
}
