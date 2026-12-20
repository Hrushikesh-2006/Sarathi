import Driver from '@/models/Driver';
import EmergencyTrip from '@/models/EmergencyTrip';
import {km,validLocation} from '@/lib/dispatch';
export const OFFER_MS=60000;
export const PRESENCE_MS=120000;
export const SEARCH_MS=5*60000;
export const PICKUP_RADIUS_KM=30;
export const MEDICAL_SOS=['medical','accident','heart_attack','stroke','burn','pediatric','trauma','maternity'];
// A unique sparse dispatchKey reserves an eligible driver across all active trips and offers.
export async function offerNext(tripId:string){
 await EmergencyTrip.init();
 const now=new Date();
 let trip=await EmergencyTrip.findOne({_id:tripId,status:'pending',sosRequestedAt:{$exists:true}});
 if(!trip||!MEDICAL_SOS.includes(trip.emergencyType))return null;
 if(trip.offeredDriverId&&trip.offerExpiresAt&&trip.offerExpiresAt>now)return trip;
 if(trip.offeredDriverId){
  await EmergencyTrip.updateOne({_id:trip._id,status:'pending',offeredDriverId:trip.offeredDriverId,offerExpiresAt:{$lte:now}},{$addToSet:{declinedDriverIds:trip.offeredDriverId},$unset:{offeredDriverId:1,offerExpiresAt:1,dispatchKey:1}});
  trip=await EmergencyTrip.findOne({_id:tripId,status:'pending'});
  if(!trip||trip.offeredDriverId)return trip;
 }
 if(!trip.sosRequestedAt||now.getTime()-trip.sosRequestedAt.getTime()>SEARCH_MS)return trip;
 const lat=trip.pickupLocation?.latitude,lng=trip.pickupLocation?.longitude;
 if(!validLocation(lat,lng))return trip;
 const reserved=await EmergencyTrip.distinct('dispatchKey',{dispatchKey:{$exists:true}});
 const drivers=await Driver.find({verified:true,isAvailable:true,presenceUpdatedAt:{$gte:new Date(now.getTime()-PRESENCE_MS),$lte:now},_id:{$nin:[...reserved,...(trip.declinedDriverIds||[])]}}).select('_id currentLocation').lean();
 const candidates=drivers.flatMap(d=>{const [x,y]=d.currentLocation?.coordinates||[];return validLocation(y,x)?[{id:String(d._id),distance:km(lat,lng!,y,x)}]:[]}).filter(d=>d.distance<=PICKUP_RADIUS_KM).sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));
 for(const d of candidates){
  try{
   const offered=await EmergencyTrip.findOneAndUpdate({_id:trip._id,status:'pending',offeredDriverId:{$exists:false}},{$set:{offeredDriverId:d.id,offerExpiresAt:new Date(Date.now()+OFFER_MS),dispatchKey:d.id}},{new:true});
   if(offered)return offered;
   return await EmergencyTrip.findById(tripId);
  }catch(e){if((e as {code?:number}).code!==11000)throw e;}
 }
 return trip;
}
