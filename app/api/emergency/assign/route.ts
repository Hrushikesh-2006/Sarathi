import {session,denied} from '@/lib/session';
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import EmergencyTrip from '@/models/EmergencyTrip';

const EARTH_RADIUS_KM = 6371;

function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return EARTH_RADIUS_KM * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export async function POST(request: NextRequest) {
  const actor=session(request,'hospital');if(!actor)return denied();
  try {
    await connectDB();
    const body = await request.json();
    const tripId = body?.tripId as string | undefined;
    const requestedDriverId = body?.driverId as string | undefined;

    if (!tripId) {
      return NextResponse.json({ error: 'tripId is required.' }, { status: 400 });
    }

    const trip = await EmergencyTrip.findOne({_id:tripId,hospitalId:actor.id,status:"pending"});
    if(trip?.sosRequestedAt)return NextResponse.json({error:"SOS uses driver acceptance. Do not override a pending offer."},{status:409});
    if (!trip) {
      return NextResponse.json({ error: 'Trip not found.' }, { status: 404 });
    }

    let driver = requestedDriverId ? await Driver.findOne({_id:requestedDriverId,verified:true}) : null;

    if (driver && !driver.isAvailable) {
      return NextResponse.json({ error: 'Requested driver is not available.' }, { status: 409 });
    }

    if (!driver) {
      if (!trip.pickupLocation?.latitude || !trip.pickupLocation?.longitude) {
        return NextResponse.json({ error: 'Trip pickup location is missing.' }, { status: 400 });
      }

      const availableDrivers = await Driver.find({
        isAvailable: true,verified:true,presenceUpdatedAt:{$gte:new Date(Date.now()-10*60*1000)},
        'currentLocation.coordinates.0': { $exists: true },
        'currentLocation.coordinates.1': { $exists: true },
      });

      driver =
        availableDrivers
          .map((item) => ({
            driver: item,
            distanceKm: calculateDistanceKm(
              trip.pickupLocation.latitude,
              trip.pickupLocation.longitude,
              item.currentLocation.coordinates[1],
              item.currentLocation.coordinates[0]
            ),
          }))
          .sort((a, b) => a.distanceKm - b.distanceKm)[0]?.driver ?? null;

      if (!driver) {
        return NextResponse.json({ error: 'No available driver found.' }, { status: 404 });
      }
    }

    const reserved=await Driver.findOneAndUpdate({_id:driver._id,isAvailable:true,verified:true,presenceUpdatedAt:{$gte:new Date(Date.now()-10*60*1000)}},{$set:{isAvailable:false}},{new:true});
    if(!reserved)return NextResponse.json({error:'Driver no longer available.'},{status:409});
    const assigned=await EmergencyTrip.findOneAndUpdate({_id:tripId,hospitalId:actor.id,status:'pending'},{$set:{driverId:driver._id,status:'assigned',dispatchKey:String(driver._id)}},{new:true});
    if(!assigned){await Driver.updateOne({_id:driver._id},{$set:{isAvailable:true}});return NextResponse.json({error:'Trip already changed.'},{status:409});}
    trip.driverId=driver._id;trip.status='assigned';
    return NextResponse.json({
      success: true,
      message: 'Driver assigned successfully.',
      trip: {
        id: trip._id,
        status: trip.status,
        driverId: trip.driverId,
      },
    });
  } catch (error) {
    console.error('Failed to assign driver:', error);
    return NextResponse.json({ error: 'Failed to assign driver.' }, { status: 500 });
  }
}
