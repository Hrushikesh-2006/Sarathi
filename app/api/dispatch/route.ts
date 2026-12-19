import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import {session,denied} from '@/lib/session';
import Driver from '@/models/Driver';
import Hospital from '@/models/Hospital';
import PoliceStation from '@/models/PoliceStation';
import EmergencyTrip from '@/models/EmergencyTrip';
import { EMERGENCIES,PRIORITIES,validLocation,km,specialtyMatches,messages,travelEstimate } from '@/lib/dispatch';
const active=['assigned','accepted','in-progress'];
function fail(error:string,status=400){return NextResponse.json({error},{status});}
export async function POST(req:NextRequest){
 const actor=session(req,'driver');if(!actor)return denied();
 try{
  const b=await req.json(),lat=b.latitude,lng=b.longitude,kind=String(b.emergencyType||''),priority=String(b.priority||'unknown');
  if(!validLocation(lat,lng)||!EMERGENCIES.some(x=>x===kind)||!PRIORITIES.some(x=>x===priority))return fail('Select a crew-reported emergency, priority and valid GPS location.');
  await connectDB();const driver=await Driver.findOne({_id:actor.id,verified:true});if(!driver)return fail('Driver and vehicle need operator verification.',403);
  const current=await EmergencyTrip.findOne({driverId:actor.id,status:{$in:active}}).sort({createdAt:-1});
  if(current?.patientPickedUpAt && current.alertsQueuedAt && (current.emergencyType!==kind||current.priority!==priority))return fail('Active dispatch already exists. Coordinate changes with receiving facility.',409);
  const hospitals=await Hospital.find({dispatchEnabled:true,isEmergencyAvailable:true,capacityUpdatedAt:{$gte:new Date(Date.now()-30*60*1000)}}).lean();
  const candidates=hospitals.filter(h=>validLocation(h.latitude,h.longitude)&&specialtyMatches(kind,h.specialties||[])).map(h=>({h,d:km(lat,lng,h.latitude,h.longitude)})).filter(x=>x.d<=100).sort((a,b)=>a.d-b.d);
  if(!b.hospitalId)return NextResponse.json({candidates:candidates.slice(0,10).map(({h,d})=>({id:String(h._id),name:h.name,address:h.address,distanceKm:Math.round(d*10)/10,phone:h.phone})),notice:'Straight-line suggestions only. Crew must confirm suitability; contact emergency control if no match.'});
  const chosen=candidates.find(x=>String(x.h._id)===b.hospitalId);if(!chosen)return fail('Selected facility is not a currently participating specialty match. Call emergency control.',409);
  if(b.confirmPickup!==true)return fail('Confirm patient pickup and receiving facility selection.');
  const h=chosen.h;const stations=await PoliceStation.find({dispatchEnabled:true,isEmergencyAvailable:true}).lean();
  const station=stations.filter(p=>validLocation(p.latitude,p.longitude)).map(p=>({p,d:km(lat,lng,p.latitude,p.longitude)})).filter(x=>x.d<=50).sort((a,b)=>a.d-b.d)[0]?.p;
  const route=await travelEstimate({lat,lng},{lat:h.latitude,lng:h.longitude});
  const trip=current??new EmergencyTrip({driverId:actor.id,emergencyType:kind,pickupLocation:{latitude:lat,longitude:lng},status:'in-progress'});
  if(current?.alertsQueuedAt && String(current.hospitalId)!==String(h._id))return fail('Receiving facility already requested. Contact dispatch before changing destination.',409);
  trip.emergencyType=kind;trip.priority=priority;trip.status='in-progress';trip.patientPickedUpAt=trip.patientPickedUpAt??new Date();
  trip.hospitalId=String(h._id);trip.hospitalName=h.name;trip.dropoffLocation={latitude:h.latitude,longitude:h.longitude,address:h.address};
  trip.estimatedTime=route?.eta;trip.distance=route?.distanceKm;
  trip.policeStationId=station?String(station._id):undefined;trip.policeStationName=station?.name;
  trip.notifiedPoliceStationIds=station?[String(station._id)]:[];
  const msg=messages({tripId:String(trip._id),type:kind,priority,vehicle:driver.vehicleNumber,vehicleType:driver.vehicleType||'Other',driver:driver.fullName,destination:h.name,eta:route?.eta??null,lat,lng});
  trip.hospitalAlertMessage=msg.hospital;trip.policeAlertMessage=station?msg.police:undefined;trip.alertsQueuedAt=trip.alertsQueuedAt??new Date();
  driver.currentLocation={type:'Point',coordinates:[lng,lat]};driver.isAvailable=false;
  await trip.save();await driver.save();
  return NextResponse.json({success:true,tripId:String(trip._id),hospital:{name:h.name,phone:h.phone,message:msg.hospital,status:'awaiting_acknowledgement'},traffic:{station:station?.name??null,message:station?msg.police:null,status:station?'awaiting_acknowledgement':'no_participating_station'},etaMinutes:route?.eta??null,navigationUrl:'https://www.google.com/maps/dir/?api=1&destination='+h.latitude+','+h.longitude+'&travelmode=driving',notice:'Requests stored in participating dashboards. No external SMS, ambulance dispatch, signal control or clearance is confirmed.'});
 }catch{return fail('Dispatch unavailable. Contact emergency control directly.',503);}
}
