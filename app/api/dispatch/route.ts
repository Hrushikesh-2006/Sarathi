import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import {session,denied} from '@/lib/session';
import Driver from '@/models/Driver';
import Hospital from '@/models/Hospital';
import PoliceStation from '@/models/PoliceStation';
import EmergencyTrip from '@/models/EmergencyTrip';
import { EMERGENCIES,PRIORITIES,validLocation,km,specialtyMatches,messages,travelEstimate,effectivePriority,rankFacilities,freshTimestamp } from '@/lib/dispatch';
const active=['assigned','accepted','in-progress'];
function fail(error:string,status=400){return NextResponse.json({error},{status});}
export async function POST(req:NextRequest){
 const actor=session(req,'driver');if(!actor)return denied();
 try{
  const b=await req.json(),lat=b.latitude,lng=b.longitude,kind=String(b.emergencyType||''),reportedPriority=String(b.priority||'unknown'),priority=effectivePriority(kind,reportedPriority);
  if(!validLocation(lat,lng)||!EMERGENCIES.some(x=>x===kind)||!PRIORITIES.some(x=>x===reportedPriority))return fail('Select a crew-reported emergency, priority and valid GPS location.');
  await connectDB();const driver=await Driver.findOne({_id:actor.id,verified:true});if(!driver)return fail('Driver and vehicle need operator verification.',403);
  const current=await EmergencyTrip.findOne({driverId:actor.id,status:{$in:active}}).sort({createdAt:-1});
  if(current?.sosRequestedAt&&!current.patientPickedUpAt&&current.status!=='accepted')return fail('Accept the SOS pickup before confirming patient handover.',409);
  if(current?.patientPickedUpAt && current.alertsQueuedAt && (current.emergencyType!==kind||current.priority!==priority))return fail('Active dispatch already exists. Coordinate changes with receiving facility.',409);
  const hospitals=await Hospital.find({dispatchEnabled:true,isEmergencyAvailable:true,capacityUpdatedAt:{$gte:new Date(Date.now()-30*60*1000)}}).lean();
  const candidates=rankFacilities(hospitals,kind,lat,lng);
  if(!b.hospitalId)return NextResponse.json({candidates:candidates.slice(0,10).map(({h,d})=>({id:String(h._id),name:h.name,address:h.address,distanceKm:Math.round(d*10)/10,phone:h.phone,bedsAvailable:freshTimestamp(h.bedCountUpdatedAt)?h.bedsAvailable:null,bedCountUpdatedAt:h.bedCountUpdatedAt??null})),recommendedId:kind==='organ_transport'?null:candidates[0]?String(candidates[0].h._id):null,notice:kind==='organ_transport'?'Only select the receiving transplant centre designated by the authorized transplant coordinator. Not an automatic nearest-hospital allocation.':'Nearest eligible hospital first by Haversine distance, with a fresh positive hospital-reported bed count. Confirm specialty and receiving readiness; this is not a bed reservation or road ETA.'});
  const chosen=candidates.find(x=>String(x.h._id)===b.hospitalId);if(!chosen)return fail('Selected facility no longer meets specialty, receiving availability or fresh positive bed-count requirements. Refresh suggestions or contact emergency control.',409);
  if(kind==='organ_transport'&&b.organDestinationConfirmed!==true)return fail('Confirm the designated transplant receiving centre with the authorized coordinator.');
  if(b.confirmPickup!==true)return fail('Confirm patient pickup and receiving facility selection.');
  const h=chosen.h;const stations=await PoliceStation.find({dispatchEnabled:true,isEmergencyAvailable:true}).lean();
  const station=stations.filter(p=>validLocation(p.latitude,p.longitude)).map(p=>({p,d:km(lat,lng,p.latitude,p.longitude)})).filter(x=>x.d<=50).sort((a,b)=>a.d-b.d)[0]?.p;
  const route=await travelEstimate({lat,lng},{lat:h.latitude,lng:h.longitude});
  const trip=current??new EmergencyTrip({driverId:actor.id,emergencyType:kind,pickupLocation:{latitude:lat,longitude:lng},status:'in-progress'});
  if(current?.alertsQueuedAt && String(current.hospitalId)!==String(h._id))return fail('Receiving facility already requested. Contact dispatch before changing destination.',409);
  trip.dispatchKey=actor.id;trip.emergencyType=kind;trip.priority=priority;trip.status='in-progress';trip.patientPickedUpAt=trip.patientPickedUpAt??new Date();trip.pickupDriverLocation={latitude:lat,longitude:lng,updatedAt:new Date()};
  trip.hospitalId=String(h._id);trip.hospitalName=h.name;trip.dropoffLocation={latitude:h.latitude,longitude:h.longitude,address:h.address};
  trip.estimatedTime=route?.eta;trip.etaUpdatedAt=route?new Date():undefined;trip.etaAttemptedAt=new Date();trip.organDestinationConfirmed=kind==='organ_transport'?true:undefined;trip.distance=route?.distanceKm;
  trip.policeStationId=station?String(station._id):undefined;trip.policeStationName=station?.name;
  trip.notifiedPoliceStationIds=station?[String(station._id)]:[];
  const msg=messages({tripId:String(trip._id),type:kind,priority,vehicle:driver.vehicleNumber,vehicleType:driver.vehicleType||'Other',driver:driver.fullName,destination:h.name,eta:route?.eta??null,lat,lng});
  trip.hospitalAlertMessage=msg.hospital;trip.policeAlertMessage=station?msg.police:undefined;trip.alertsQueuedAt=trip.alertsQueuedAt??new Date();
  driver.currentLocation={type:'Point',coordinates:[lng,lat]};driver.isAvailable=false;
  await trip.save();await driver.save();
  return NextResponse.json({success:true,tripId:String(trip._id),hospital:{name:h.name,phone:h.phone,message:msg.hospital,status:'awaiting_acknowledgement'},traffic:{station:station?.name??null,message:station?msg.police:null,status:station?'awaiting_acknowledgement':'no_participating_station'},etaMinutes:route?.eta??null,navigationUrl:'https://www.google.com/maps/dir/?api=1&destination='+h.latitude+','+h.longitude+'&travelmode=driving',notice:'Requests stored in participating dashboards. No external SMS, ambulance dispatch, signal control or clearance is confirmed.'});
 }catch(error){if((error as {code?:number})?.code===11000)return fail('An active dispatch already exists. Refresh your dashboard.',409);return fail('Dispatch unavailable. Contact emergency control directly.',503);}
}
