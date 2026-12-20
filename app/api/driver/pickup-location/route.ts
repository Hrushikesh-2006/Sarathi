import {NextRequest,NextResponse} from 'next/server';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import EmergencyTrip from '@/models/EmergencyTrip';
import {session,denied} from '@/lib/session';
import {validLocation,travelEstimate} from '@/lib/dispatch';
export async function POST(req:NextRequest){
 const actor=session(req,'driver');if(!actor)return denied();
 try{const b=await req.json();if(!validLocation(b.latitude,b.longitude))return NextResponse.json({error:'Invalid location.'},{status:400});
 await connectDB();const driver=await Driver.exists({_id:actor.id,verified:true});if(!driver)return denied();
 const now=new Date();const t=await EmergencyTrip.findOneAndUpdate({_id:b.tripId,driverId:actor.id,status:'accepted',pickupAcceptedAt:{$exists:true},patientPickedUpAt:{$exists:false}},{$set:{pickupDriverLocation:{latitude:b.latitude,longitude:b.longitude,updatedAt:now}}},{new:true});
 if(!t)return NextResponse.json({error:'No accepted pickup.'},{status:409});
 await Driver.updateOne({_id:actor.id},{$set:{currentLocation:{type:'Point',coordinates:[b.longitude,b.latitude]}}});
 const claim=await EmergencyTrip.findOneAndUpdate({_id:t._id,status:'accepted',$or:[{pickupEtaAttemptedAt:{$exists:false}},{pickupEtaAttemptedAt:{$lte:new Date(now.getTime()-45000)}}]},{$set:{pickupEtaAttemptedAt:now}},{new:true});
 if(claim&&validLocation(t.pickupLocation?.latitude,t.pickupLocation?.longitude)){
  const r=await travelEstimate({lat:b.latitude,lng:b.longitude},{lat:t.pickupLocation!.latitude!,lng:t.pickupLocation!.longitude!});
  await EmergencyTrip.updateOne({_id:t._id,status:'accepted',pickupEtaAttemptedAt:now},r?{$set:{pickupEtaMinutes:r.eta,pickupEtaUpdatedAt:new Date()}}:{$unset:{pickupEtaMinutes:1,pickupEtaUpdatedAt:1}});
 }
 return NextResponse.json({success:true});
 }catch{return NextResponse.json({error:'Location sharing unavailable.'},{status:503});}
}
