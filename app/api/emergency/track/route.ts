import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import EmergencyTrip from '@/models/EmergencyTrip';
import Driver from '@/models/Driver';
import {session,denied} from '@/lib/session';
import {SEARCH_MS} from '@/lib/sos-matching';
import {validLocation} from '@/lib/dispatch';
type TrackTrip={_id:unknown;status:string;driverId?:string;emergencyType:string;sosRequestedAt?:Date;offeredDriverId?:string;offerExpiresAt?:Date;pickupAcceptedAt?:Date;patientPickedUpAt?:Date;pickupEtaMinutes?:number;pickupEtaUpdatedAt?:Date;estimatedTime?:number;etaUpdatedAt?:Date;alertsQueuedAt?:Date;hospitalName?:string;pickupDriverLocation?:{latitude:number;longitude:number;updatedAt:Date}};
export async function GET(request:NextRequest){
 const actor=session(request);if(!actor||!['guest','user'].includes(actor.role))return denied();
 try{
  await connectDB();const id=request.nextUrl.searchParams.get('tripId');const query=actor.role==='guest'?{_id:actor.id}:{userId:actor.id,...(id?{_id:id}:{})};
  if(actor.role==='guest'&&id&&id!==actor.id)return denied();
  const trip=await EmergencyTrip.findOne(query).sort({createdAt:-1}).lean<TrackTrip>();
  if(!trip)return NextResponse.json({error:'No request associated with this session.'},{status:404});
  const active=['accepted','in-progress','assigned'].includes(trip.status),pickup=!!trip.pickupAcceptedAt&&!trip.patientPickedUpAt&&trip.status==='accepted';
  const driver=active&&trip.driverId?await Driver.findById(trip.driverId).select('fullName phone vehicleNumber vehicleType').lean():null;
  const loc=trip.pickupDriverLocation,locationFresh=active&&loc?.updatedAt&&Date.now()-loc.updatedAt.getTime()<=120000&&validLocation(loc.latitude,loc.longitude);
  const etaDate=pickup?trip.pickupEtaUpdatedAt:trip.etaUpdatedAt;
  const eta=active&&etaDate&&Date.now()-etaDate.getTime()<=120000?(pickup?trip.pickupEtaMinutes:trip.estimatedTime)??null:null;
  const state=trip.status==='pending'?(trip.offeredDriverId&&trip.offerExpiresAt&&trip.offerExpiresAt>new Date()?'offer_pending':trip.sosRequestedAt&&Date.now()-trip.sosRequestedAt.getTime()>SEARCH_MS?'no_driver':'searching'):pickup?'en_route_pickup':trip.status==='in-progress'?'en_route_hospital':trip.status;
  const messages:Record<string,string>={offer_pending:'Awaiting driver acceptance. No ambulance confirmed.',searching:'Searching for a nearby verified available ambulance.',no_driver:'No crew accepted within the search window. Call 112 for immediate help.',en_route_pickup:'Ambulance crew accepted; heading to your pickup location.',en_route_hospital:'Pickup confirmed; travelling to the receiving facility.',completed:'Crew reported handover complete.',cancelled:'Request cancelled; contact emergency control if help is still needed.',assigned:'Assignment recorded; acceptance not confirmed.'};
  return NextResponse.json({success:true,trip:{id:String(trip._id),status:trip.status,stage:state,emergencyType:trip.emergencyType,estimatedTime:eta,etaKind:pickup?'pickup':trip.patientPickedUpAt?'hospital':null,etaUpdatedAt:etaDate??null,hospitalName:trip.alertsQueuedAt?trip.hospitalName:null},driver:driver?{fullName:driver.fullName,phone:driver.phone,vehicleNumber:driver.vehicleNumber,vehicleType:driver.vehicleType,currentLocation:locationFresh?{latitude:loc!.latitude,longitude:loc!.longitude,mapUrl:'https://www.google.com/maps?q='+loc!.latitude+','+loc!.longitude,updatedAt:loc!.updatedAt}:null}:null,message:messages[state]||'Trip status: '+trip.status},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Tracking unavailable.'},{status:503});}
}
