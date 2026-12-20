import {session,denied} from '@/lib/session';
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import EmergencyTrip from '@/models/EmergencyTrip';
import {offerNext} from '@/lib/sos-matching';
import {validLocation} from '@/lib/dispatch';

const ALLOWED_STATUS = new Set(['accepted', 'in-progress', 'completed', 'cancelled']);
const ALLOWED_STAGE = new Set(['reached_pickup', 'reached_hospital', 'completed']);

export async function POST(request: NextRequest) {
  const actor=session(request,'driver'); if(!actor)return denied();
  try {
    await connectDB();
    const body = await request.json();

    const tripId = body?.tripId as string | undefined;
    const status = body?.status as string | undefined;
    const stage = body?.stage as string | undefined;
    const driverEmail = body?.driverEmail as string | undefined;
    const driverLocation = body?.driverLocation as { latitude: number; longitude: number } | undefined;

    if (!tripId || !driverEmail) {
      return NextResponse.json(
        { error: 'tripId and driverEmail are required.' },
        { status: 400 }
      );
    }

    if (!status && !stage) {
      return NextResponse.json({ error: 'status or stage is required.' }, { status: 400 });
    }

    if (status && !ALLOWED_STATUS.has(status)) {
      return NextResponse.json({ error: 'Invalid status update.' }, { status: 400 });
    }

    if (stage && !ALLOWED_STAGE.has(stage)) {
      return NextResponse.json({ error: 'Invalid stage update.' }, { status: 400 });
    }

    const driver = await Driver.findOne({ _id: actor.id, email: driverEmail.toLowerCase(), verified:true });
    if (!driver) {
      return NextResponse.json({ error: 'Driver not found.' }, { status: 404 });
    }

    const trip = await EmergencyTrip.findOne({_id:tripId,driverId:actor.id,status:{$in:['assigned','accepted','in-progress']}});
    if (!trip) {
      return NextResponse.json({ error: 'Trip not found.' }, { status: 404 });
    }

    let nextStatus = status;
    if (stage === 'reached_pickup') nextStatus = 'in-progress';
    if (stage === 'reached_hospital') nextStatus = 'accepted';
    if (stage === 'completed') nextStatus = 'completed';

    if(trip.sosRequestedAt&&!trip.patientPickedUpAt){
      if(nextStatus!=='cancelled')return NextResponse.json({error:'Confirm pickup and receiving facility in Dispatch first.'},{status:409});
      const released=await EmergencyTrip.findOneAndUpdate({_id:trip._id,driverId:actor.id,status:'accepted',patientPickedUpAt:{$exists:false}},{$set:{status:'pending'},$addToSet:{declinedDriverIds:actor.id},$unset:{driverId:1,dispatchKey:1,pickupAcceptedAt:1,pickupEtaMinutes:1,pickupEtaUpdatedAt:1,pickupEtaAttemptedAt:1,pickupDriverLocation:1}},{new:true});
      if(!released)return NextResponse.json({error:'Assignment changed.'},{status:409});
      await Driver.updateOne({_id:actor.id},{$set:{isAvailable:false}});await offerNext(String(trip._id));
      return NextResponse.json({success:true,trip:{id:trip._id,status:'pending'},notice:'Pickup relinquished; searching another participating crew.'});
    }
    if (nextStatus && nextStatus!=='cancelled' && !({assigned:['in-progress','accepted'],accepted:['in-progress','completed'], 'in-progress':['accepted','completed']} as Record<string,string[]>)[trip.status]?.includes(nextStatus)) return NextResponse.json({error:'Invalid trip transition'},{status:409});
    if (nextStatus) {
      trip.status = nextStatus;
    }

    if (nextStatus === 'completed' || nextStatus === 'cancelled') {
      const now = new Date();
      trip.completedAt = now;
      trip.dispatchKey = undefined;
      driver.isAvailable = false;


    }

    if (
      driverLocation &&
      validLocation(driverLocation.latitude,driverLocation.longitude)
    ) {
      trip.pickupDriverLocation = {latitude:driverLocation.latitude,longitude:driverLocation.longitude,updatedAt:new Date()};
      driver.currentLocation = {
        type: 'Point',
        coordinates: [driverLocation.longitude, driverLocation.latitude],
      };
    }

    await Promise.all([trip.save(), driver.save()]);

    return NextResponse.json({
      success: true,
      trip: {
        id: trip._id,
        status: trip.status,
        stage:
          trip.status === 'accepted'
            ? 'reached_hospital'
            : trip.status === 'in-progress'
              ? 'reached_pickup'
              : trip.status === 'completed'
                ? 'completed'
                : 'assigned',
      },
    });
  } catch (error) {
    console.error('Failed to update trip status:', error);
    return NextResponse.json({ error: 'Failed to update trip status.' }, { status: 500 });
  }
}
