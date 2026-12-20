import {NextRequest,NextResponse} from 'next/server';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import {issueOtp,invalidateOtp,normalizeOtpPhone} from '@/lib/driver-otp';
import {sameOrigin} from '@/lib/session';
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
 try{
  const {phone:input}=await req.json(),phone=normalizeOtpPhone(input);
  if(!phone)return NextResponse.json({error:'Valid 10-digit phone required.'},{status:400});
  const endpoint=process.env.OTP_PROVIDER_URL,token=process.env.OTP_PROVIDER_TOKEN;
  if(!endpoint||!token)return NextResponse.json({error:'OTP delivery is not configured.'},{status:503});
  await connectDB();
  const driver=await Driver.exists({phone});
  const generic=()=>NextResponse.json({success:true,message:'If registered, an OTP will be sent. Wait 60 seconds before requesting another.'});
  if(!driver)return generic();
  const challenge=await issueOtp(phone);if(!challenge)return generic();
  try{
   const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({phone,message:'Your SARATHI verification code is '+challenge.code+'. Expires in 5 minutes.'}),cache:'no-store',signal:AbortSignal.timeout(7000)});
   if(!r.ok)throw Error('Provider rejected request');
  }catch{await invalidateOtp(phone,challenge.hash);return NextResponse.json({error:'OTP provider unavailable.'},{status:502});}
  return generic();
 }catch{return NextResponse.json({error:'Unable to request OTP.'},{status:503});}
}
