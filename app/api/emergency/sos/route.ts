import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import {session,withSession,denied} from '@/lib/session';
import EmergencyTrip from '@/models/EmergencyTrip';
import Hospital from '@/models/Hospital';
import { validLocation,km,specialtyMatches } from '@/lib/dispatch';
const types=['medical','accident','fire','crime','police','heart_attack','stroke','burn','pediatric','trauma','maternity'];
export async function POST(request:NextRequest){
 try{
  // Do not create an SOS without the ability to authenticate its receipt.
  if((process.env.SARATHI_SESSION_SECRET||'').length<32)return NextResponse.json({error:'SOS service not configured. Call 112.'},{status:503});
  const origin=request.headers.get('origin');if(origin&&new URL(origin).host!==request.nextUrl.host)return denied();
  const b=await request.json(),phone=String(b.phone||'').replace(/\D/g,''),latitude=b.latitude,longitude=b.longitude,kind=b.emergencyType||'medical';
  if(!/^\d{10}$/.test(phone)||!validLocation(latitude,longitude)||!types.includes(kind))return NextResponse.json({error:'Enter valid phone and GPS location.'},{status:400});
  await connectDB();
  const actor=session(request);if(actor?.role==='guest'){const existing=await EmergencyTrip.findById(actor.id);if(existing&&['pending','assigned','accepted','in-progress'].includes(existing.status))return NextResponse.json({success:true,tripId:String(existing._id),status:existing.status,dispatchConfirmed:false,message:'Existing request. Call 112 if help is needed.',etaMinutes:null});}
  const medical=!['fire','crime','police'].includes(kind);
  const hospitals=medical?await Hospital.find({dispatchEnabled:true,isEmergencyAvailable:true,capacityUpdatedAt:{$gte:new Date(Date.now()-30*60*1000)}}).lean():[];
  const closest=hospitals.filter(h=>validLocation(h.latitude,h.longitude)&&specialtyMatches(kind,h.specialties||[])).map(h=>({h,d:km(latitude,longitude,h.latitude,h.longitude)})).filter(x=>x.d<100).sort((x,y)=>x.d-y.d)[0];
  const trip=await EmergencyTrip.create({...(actor?.role==='user'?{userId:actor.id}:{}),reporterPhone:phone,emergencyType:kind,priority:'unknown',pickupLocation:{latitude,longitude},hospitalId:closest?String(closest.h._id):undefined,hospitalName:closest?.h.name,status:'pending'});
  return withSession(NextResponse.json({success:true,tripId:String(trip._id),status:'pending',dispatchConfirmed:false,driver:null,hospital:closest?{name:closest.h.name,phone:closest.h.phone,distanceKm:Math.round(closest.d*10)/10}:null,etaMinutes:null,message:'Request recorded. No ambulance has been confirmed. Call 112 for immediate help.'},{status:201}),trip._id,'guest');
 }catch{return NextResponse.json({error:'SOS service unavailable. Call 112 for immediate help.'},{status:503});}
}
export {GET} from '../track/route';
