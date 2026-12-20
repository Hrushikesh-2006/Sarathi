import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import {session,withSession,denied} from '@/lib/session';
import EmergencyTrip from '@/models/EmergencyTrip';
import {offerNext,MEDICAL_SOS} from '@/lib/sos-matching';
import { validLocation } from '@/lib/dispatch';
const types=['medical','accident','fire','crime','police','heart_attack','stroke','burn','pediatric','trauma','maternity'];
export async function POST(request:NextRequest){
 try{
  // Do not create an SOS without the ability to authenticate its receipt.
  if((process.env.SARATHI_SESSION_SECRET||'').length<32)return NextResponse.json({error:'SOS service not configured. Call 112.'},{status:503});
  const origin=request.headers.get('origin');if(origin&&new URL(origin).host!==request.nextUrl.host)return denied();
  const b=await request.json(),phone=String(b.phone||'').replace(/\D/g,''),latitude=b.latitude,longitude=b.longitude,kind=b.emergencyType||'medical';
  if(!/^\d{10}$/.test(phone)||!validLocation(latitude,longitude)||!types.includes(kind))return NextResponse.json({error:'Enter valid phone and GPS location.'},{status:400});
  await connectDB();
  const actor=session(request);if(actor?.role==='guest'){const existing=await EmergencyTrip.findById(actor.id);if(existing&&['pending','assigned','accepted','in-progress'].includes(existing.status))return NextResponse.json({success:true,tripId:String(existing._id),status:existing.status,dispatchConfirmed:!!existing.pickupAcceptedAt,message:'Existing request. Call 112 if help is needed.',etaMinutes:null});}
  const medical=MEDICAL_SOS.includes(kind);
  if(!medical)return NextResponse.json({error:'For fire, crime or police emergencies call 112. This SOS requests medical transport.'},{status:400});
  if(actor?.role==='user'){const existing=await EmergencyTrip.findOne({userId:actor.id,status:{$in:['pending','assigned','accepted','in-progress']}});if(existing)return NextResponse.json({success:true,tripId:String(existing._id),status:existing.status,dispatchConfirmed:!!existing.pickupAcceptedAt,etaMinutes:null,message:'Existing request. Call 112 for immediate help.'});}
  if(await EmergencyTrip.exists({reporterPhone:phone,createdAt:{$gte:new Date(Date.now()-60000)},status:{$in:['pending','assigned','accepted','in-progress']}}))return NextResponse.json({error:'A recent request exists for this number. Use the originating session to track it or call 112.'},{status:429});
  const trip=await EmergencyTrip.create({...(actor?.role==='user'?{userId:actor.id}:{}),reporterPhone:phone,sosRequestedAt:new Date(),emergencyType:kind,priority:'unknown',pickupLocation:{latitude,longitude},status:'pending'});
  const offered=await offerNext(String(trip._id)).catch(()=>null);
  const response=NextResponse.json({success:true,tripId:String(trip._id),status:'pending',dispatchConfirmed:false,offerPending:!!offered?.offeredDriverId,driver:null,hospital:null,etaMinutes:null,message:offered?.offeredDriverId?'Pickup request offered to a nearby verified crew. Awaiting acceptance; call 112 for immediate help.':'Request recorded; no ambulance has accepted. Call 112 for immediate help.'},{status:201});return actor?.role==='user'?response:withSession(response,trip._id,'guest');
 }catch{return NextResponse.json({error:'SOS service unavailable. Call 112 for immediate help.'},{status:503});}
}
export {GET} from '../track/route';
