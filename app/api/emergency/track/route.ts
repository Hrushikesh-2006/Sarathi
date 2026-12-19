import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import EmergencyTrip from '@/models/EmergencyTrip';
import Driver from '@/models/Driver';
import {session,denied} from '@/lib/session';
export async function GET(request:NextRequest){
 const actor=session(request);if(!actor||!['guest','user'].includes(actor.role))return denied();
 try{
  await connectDB();const id=request.nextUrl.searchParams.get('tripId');
  const query=actor.role==='guest'?{_id:actor.id}:{userId:actor.id,...(id?{_id:id}:{})};
  if(actor.role==='guest'&&id&&id!==actor.id)return denied();
  const trip=await EmergencyTrip.findOne(query).sort({createdAt:-1}).lean<{_id:unknown;driverId?:string;status:string;emergencyType:string;estimatedTime?:number;hospitalName?:string}>();
  if(!trip)return NextResponse.json({error:'No request associated with this session.'},{status:404});
  const driver=trip.driverId?await Driver.findById(trip.driverId).select('fullName vehicleNumber').lean():null;
  return NextResponse.json({success:true,trip:{id:String(trip._id),status:trip.status,emergencyType:trip.emergencyType,estimatedTime:trip.estimatedTime??null,hospitalName:trip.hospitalName},driver:driver?{fullName:driver.fullName,vehicleNumber:driver.vehicleNumber}:null,message:trip.status==='pending'?'Request recorded. Dispatch not confirmed — call 112 if urgent.':'Trip status: '+trip.status});
 }catch{return NextResponse.json({error:'Tracking unavailable.'},{status:503});}
}
