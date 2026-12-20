import {NextResponse} from 'next/server';
import {oauthConfig} from '@/lib/google-oauth';
export const dynamic='force-dynamic';
export async function GET(){
 return NextResponse.json({google:!!oauthConfig(),otp:!!(process.env.OTP_PROVIDER_URL&&process.env.OTP_PROVIDER_TOKEN),sos:!!process.env.MONGODB_URI&&(process.env.SARATHI_SESSION_SECRET||'').length>=32},{headers:{'Cache-Control':'no-store'}});
}
