import {NextRequest,NextResponse} from 'next/server';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import {consumeOtp,normalizeOtpPhone} from '@/lib/driver-otp';
import {sameOrigin,withSession} from '@/lib/session';
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
 try{
  const b=await req.json(),phone=normalizeOtpPhone(b.phone),otp=String(b.otp??'').trim();
  if(!phone||!/^\d{6}$/.test(otp))return NextResponse.json({error:'Phone and valid six-digit OTP required.'},{status:400});
  await connectDB();
  if(!await consumeOtp(phone,otp))return NextResponse.json({error:'Invalid, expired or already used OTP. Request a new code after cooldown.'},{status:401});
  const driver=await Driver.findOne({phone}).select('fullName email phone vehicleNumber vehicleType licenseNumber verified').lean();
  if(!driver)return NextResponse.json({error:'Invalid OTP.'},{status:401});
  return withSession(NextResponse.json({success:true,message:'OTP verified.',driver}),driver._id,'driver');
 }catch{return NextResponse.json({error:'OTP verification unavailable.'},{status:503});}
}
