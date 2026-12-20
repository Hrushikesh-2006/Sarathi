import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import EmergencyTrip from '@/models/EmergencyTrip';
import PoliceStation from '@/models/PoliceStation';
import {session,denied} from '@/lib/session';
import {validLocation,messages,travelEstimate} from '@/lib/dispatch';
export async function POST(request:NextRequest){
 const actor=session(request,'driver');if(!actor)return denied();
 try{
  const b=await request.json();const lat=b.location?.latitude,lng=b.location?.longitude;
  if(!validLocation(lat,lng))return NextResponse.json({error:'Valid GPS required.'},{status:400});
  await connectDB();const driver=await Driver.findOne({_id:actor.id,verified:true});
  const trip=await EmergencyTrip.findOne({_id:b.tripId,driverId:actor.id,status:'in-progress',alertsQueuedAt:{$exists:true}});
  if(!driver||!trip)return NextResponse.json({error:'First confirm pickup and receiving facility in Dispatch.'},{status:409});
  driver.currentLocation={type:'Point',coordinates:[lng,lat]};await driver.save();
  const now=new Date();
  const claim=await EmergencyTrip.findOneAndUpdate({_id:trip._id,status:'in-progress',$or:[{etaAttemptedAt:{$exists:false}},{etaAttemptedAt:{$lte:new Date(now.getTime()-45000)}}]},{$set:{etaAttemptedAt:now}},{new:true});
  const drop=trip.dropoffLocation;
  if(claim){
   const route=validLocation(drop?.latitude,drop?.longitude)?await travelEstimate({lat,lng},{lat:drop.latitude,lng:drop.longitude}):null;
   trip.estimatedTime=route?.eta;trip.etaUpdatedAt=route?new Date():undefined;trip.distance=route?.distanceKm;
  }
  const eta=trip.etaUpdatedAt&&Date.now()-trip.etaUpdatedAt.getTime()<=120000?trip.estimatedTime??null:null;
  trip.pickupDriverLocation={latitude:lat,longitude:lng,updatedAt:now}; const msg=messages({tripId:String(trip._id),type:trip.emergencyType,priority:trip.priority||'unknown',vehicle:driver.vehicleNumber,vehicleType:driver.vehicleType,driver:driver.fullName,destination:trip.hospitalName||'Receiving facility',eta,lat,lng});
  trip.hospitalAlertMessage=msg.hospital;trip.policeAlertMessage=trip.notifiedPoliceStationIds.length?msg.police:undefined;await trip.save();
  const stations=await PoliceStation.find({_id:{$in:trip.notifiedPoliceStationIds},dispatchEnabled:true}).select('name phone jurisdiction').lean();
  return NextResponse.json({success:true,hospital:{message:msg.hospital,name:trip.hospitalName},police:{stations:stations.map(s=>({id:String(s._id),name:s.name,phone:s.phone,jurisdiction:s.jurisdiction})),message:stations.length?msg.police:'No participating station selected.'},live:{etaMinutes:eta},notice:'In-app request updated; not external delivery.'});
 }catch{return NextResponse.json({error:'Update unavailable.'},{status:503});}
}
