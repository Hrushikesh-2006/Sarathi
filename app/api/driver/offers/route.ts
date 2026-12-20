import {NextRequest,NextResponse} from 'next/server';
import {session,denied} from '@/lib/session';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import EmergencyTrip from '@/models/EmergencyTrip';
import {offerNext,PRESENCE_MS} from '@/lib/sos-matching';
import {km,validLocation,travelEstimate} from '@/lib/dispatch';
export async function GET(req:NextRequest){
 const actor=session(req,'driver');if(!actor)return denied();
 try{await connectDB();const d=await Driver.findOne({_id:actor.id,verified:true}).lean();if(!d)return denied();
 const now=new Date();const expired=await EmergencyTrip.find({status:'pending',offeredDriverId:actor.id,offerExpiresAt:{$lte:now}}).select('_id').limit(3).lean();
 for(const t of expired)await offerNext(String(t._id));
 const t=await EmergencyTrip.findOne({status:'pending',offeredDriverId:actor.id,offerExpiresAt:{$gt:now}}).lean<{_id:unknown;emergencyType:string;offerExpiresAt:Date;pickupLocation?:{latitude:number;longitude:number}}>();
 if(!t||!d.isAvailable||!d.presenceUpdatedAt||Date.now()-d.presenceUpdatedAt.getTime()>PRESENCE_MS)return NextResponse.json({offer:null},{headers:{'Cache-Control':'no-store'}});
 const lat=t.pickupLocation?.latitude,lng=t.pickupLocation?.longitude,[x,y]=d.currentLocation?.coordinates||[];
 if(!validLocation(lat,lng))return NextResponse.json({offer:null});
 return NextResponse.json({offer:{id:String(t._id),emergencyType:t.emergencyType,expiresAt:t.offerExpiresAt,pickupLocation:{latitude:lat,longitude:lng},distanceKm:validLocation(y,x)?Math.round(km(y,x,lat,lng!)*10)/10:null}},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Offer service unavailable.'},{status:503});}
}
export async function POST(req:NextRequest){
 const actor=session(req,'driver');if(!actor)return denied();
 try{const b=await req.json();if(!['accept','decline'].includes(b.action)||typeof b.tripId!=='string'||! /^[a-f0-9]{24}$/i.test(b.tripId))return NextResponse.json({error:'Invalid offer action.'},{status:400});
 await connectDB();const now=new Date();const filter={_id:b.tripId,status:'pending',offeredDriverId:actor.id,offerExpiresAt:{$gt:now},dispatchKey:actor.id};
 if(b.action==='decline'){
  const trip=await EmergencyTrip.findOneAndUpdate(filter,{$addToSet:{declinedDriverIds:actor.id},$unset:{offeredDriverId:1,offerExpiresAt:1,dispatchKey:1}},{new:true});if(!trip)return NextResponse.json({error:'Offer expired.'},{status:409});
  await offerNext(b.tripId);return NextResponse.json({success:true});
 }
 if(!await EmergencyTrip.exists(filter))return NextResponse.json({error:'Offer expired or not assigned to you.'},{status:409});
 const driver=await Driver.findOneAndUpdate({_id:actor.id,verified:true,isAvailable:true,presenceUpdatedAt:{$gte:new Date(now.getTime()-PRESENCE_MS)}},{$set:{isAvailable:false}},{new:true});
 if(!driver)return NextResponse.json({error:'Refresh your availability or this offer is no longer valid.'},{status:409});
 const [lng,lat]=driver.currentLocation?.coordinates||[];
 const t=await EmergencyTrip.findOneAndUpdate(filter,{$set:{driverId:driver._id,status:'accepted',pickupAcceptedAt:now,...(validLocation(lat,lng)?{pickupDriverLocation:{latitude:lat,longitude:lng,updatedAt:now}}:{})},$unset:{offeredDriverId:1,offerExpiresAt:1}},{new:true});
 if(!t)return NextResponse.json({error:'Offer expired or already accepted. Refresh availability.'},{status:409});
 const pl=t.pickupLocation;
 const route=validLocation(lat,lng)&&validLocation(pl?.latitude,pl?.longitude)?await travelEstimate({lat,lng},{lat:pl!.latitude!,lng:pl!.longitude!}):null;
 await EmergencyTrip.updateOne({_id:t._id,driverId:actor.id,status:'accepted'},{$set:{pickupEtaAttemptedAt:new Date(),...(route?{pickupEtaMinutes:route.eta,pickupEtaUpdatedAt:new Date()}:{})}});
 return NextResponse.json({success:true,tripId:String(t._id),pickupEtaMinutes:route?.eta??null,pickupNavigationUrl:'https://www.google.com/maps/dir/?api=1&destination='+pl?.latitude+','+pl?.longitude+'&travelmode=driving'});
 }catch{return NextResponse.json({error:'Unable to respond to offer. Refresh assignment status.'},{status:503});}
}
