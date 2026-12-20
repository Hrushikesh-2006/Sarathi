import {session,denied} from '@/lib/session';
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import EmergencyTrip from '@/models/EmergencyTrip';
import User from '@/models/User';
import mongoose from 'mongoose';

export async function GET(request: NextRequest) {
  const actor=session(request,'police');if(!actor)return denied();
  try {
    await connectDB();
    const stationId = String(new URL(request.url).searchParams.get('stationId') ?? '').trim();

    if (!stationId || stationId!==actor.id) {
      return NextResponse.json({ error: 'stationId is required.' }, { status: 400 });
    }

    const stationIdQuery: Record<string, unknown>[] = [{ notifiedPoliceStationIds: stationId }];
    if (mongoose.Types.ObjectId.isValid(stationId)) {
      stationIdQuery.push({ notifiedPoliceStationIds: new mongoose.Types.ObjectId(stationId) });
    }

    const trips = await EmergencyTrip.find({
      $or: stationIdQuery,
    })
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    const driverIds=trips.map(t=>t.driverId).filter(Boolean);
    const drivers=await Driver.find({_id:{$in:driverIds}}).select('fullName vehicleNumber vehicleType currentLocation').lean();
    const driversById=new Map(drivers.map(d=>[String(d._id),d]));
    const alerts = trips.map((trip) => {
      const driver = driversById.get(String(trip.driverId));
      const driverLat = trip.pickupDriverLocation?.latitude;
      const driverLng = trip.pickupDriverLocation?.longitude;
      const locationAt=trip.pickupDriverLocation?.updatedAt;

      return {
        id: String(trip._id),
        status: trip.status,
        emergencyType: "Emergency vehicle",
        priority: trip.priority,
        acknowledged: (trip.trafficAcks??[]).includes(actor.id),
        etaMinutes: trip.etaUpdatedAt && Date.now()-new Date(trip.etaUpdatedAt).getTime()<120000 ? trip.estimatedTime ?? null : null,
        etaUpdatedAt: trip.etaUpdatedAt ?? null,
        policeAlertMessage: trip.alertsQueuedAt ? trip.policeAlertMessage ?? null : null,
        policeAlertMeta: null,
        createdAt: trip.createdAt,
        hospitalName: trip.hospitalName ?? null,
        user: null,
        driver: driver
          ? {
              fullName: driver.fullName,
              phone: null,
              vehicleNumber: driver.vehicleNumber,
              vehicleType: driver.vehicleType,
              liveMapUrl:
                trip.status==='in-progress' && locationAt && Date.now()-new Date(locationAt).getTime()<120000 && typeof driverLat === 'number' && typeof driverLng === 'number'
                  ? `https://www.google.com/maps?q=${driverLat},${driverLng}`
                  : null,
            }
          : null,
      };
    });

    return NextResponse.json({ success: true, alerts });
  } catch (error) {
    console.error('Failed to fetch police alerts:', error);
    return NextResponse.json({ error: 'Failed to fetch police alerts.' }, { status: 500 });
  }
}

export async function PATCH(request:NextRequest){
 const actor=session(request,'police');if(!actor)return denied();
 try{const b=await request.json();await connectDB();
  const trip=await EmergencyTrip.findOneAndUpdate({_id:b.tripId,notifiedPoliceStationIds:actor.id,status:{$in:['assigned','accepted','in-progress']}},{$addToSet:{trafficAcks:actor.id},$set:{trafficAcknowledgedAt:new Date(),trafficAcknowledgedBy:actor.id}},{new:true});
  if(!trip)return NextResponse.json({error:'Active request not found for your station.'},{status:404});
  return NextResponse.json({success:true,notice:'Acknowledged only; no signal control or safe passage guaranteed.'});
 }catch{return NextResponse.json({error:'Acknowledgement unavailable.'},{status:503});}
}
