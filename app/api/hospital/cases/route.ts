import {session,denied} from '@/lib/session';
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import EmergencyTrip from '@/models/EmergencyTrip';
import User from '@/models/User';
import Hospital from '@/models/Hospital';
import {isValidObjectId} from 'mongoose';

export async function GET(request: NextRequest) {
  const actor=session(request,'hospital');if(!actor)return denied();
  try {
    await connectDB();
    if (!await Hospital.exists({_id:actor.id,dispatchEnabled:true})) return denied();
    const requestedId = request.nextUrl.searchParams.get('hospitalId');
    if (requestedId && requestedId !== actor.id) return denied();
    const scope = {hospitalId:actor.id,alertsQueuedAt:{$exists:true}};
    const active = {...scope,status:{$in:['assigned','in-progress','accepted']}};
    const [incoming, history, activeCount] = await Promise.all([
      EmergencyTrip.find(active).sort({createdAt:-1}).select('+reporterPhone').limit(100).lean(),
      EmergencyTrip.find({...scope,status:'completed'}).sort({completedAt:-1,createdAt:-1}).limit(20).lean(),
      EmergencyTrip.countDocuments(active),
    ]);
    const trips = [...incoming,...history];

    const userIds = trips.map((trip) => trip.userId).filter(Boolean);
    const driverIds = trips.map((trip) => trip.driverId).filter(Boolean);

    const [users, drivers] = await Promise.all([
      User.find({ _id: { $in: userIds } }).select('fullName phone').lean(),
      Driver.find({ _id: { $in: driverIds } }).select('fullName phone vehicleNumber vehicleType').lean(),
    ]);

    const usersById = new Map(users.map((user) => [String(user._id), user]));
    const driversById = new Map(drivers.map((driver) => [String(driver._id), driver]));

    const cases = trips.map((trip) => {
      const user = usersById.get(String(trip.userId));
      const driver = driversById.get(String(trip.driverId));
      const driverLat = trip.pickupDriverLocation?.latitude;
      const driverLng = trip.pickupDriverLocation?.longitude;
      const driverLocationAt = trip.pickupDriverLocation?.updatedAt;
      const pickupLat = trip.pickupLocation?.latitude;
      const pickupLng = trip.pickupLocation?.longitude;
      const dropLat = trip.dropoffLocation?.latitude;
      const dropLng = trip.dropoffLocation?.longitude;

      return {
        id: trip._id,
        emergencyType: trip.emergencyType,
        priority: trip.priority,
        hospitalAlertMessage: trip.hospitalAlertMessage,
        status: trip.status,
        hospitalCaseStatus: trip.hospitalCaseStatus ?? 'pending',
        etaMinutes: trip.etaUpdatedAt && Date.now()-new Date(trip.etaUpdatedAt).getTime()<120000 ? trip.estimatedTime ?? null : null,
        etaUpdatedAt: trip.etaUpdatedAt ?? null,
        createdAt: trip.createdAt,
        completedAt: trip.completedAt ?? null,
        user: user
          ? {
              fullName: user.fullName,
              phone: user.phone ?? trip.reporterPhone ?? null,
            }
          : trip.reporterPhone ? {fullName:'SOS caller',phone:trip.reporterPhone} : null,
        driver: driver
          ? {
              fullName: driver.fullName,
              phone: driver.phone,
              vehicleNumber: driver.vehicleNumber,
              vehicleType: driver.vehicleType,
              mapUrl:
                trip.status !== 'completed' && driverLocationAt && Date.now()-new Date(driverLocationAt).getTime()<120000 && typeof driverLat === 'number' && typeof driverLng === 'number'
                  ? `https://www.google.com/maps?q=${driverLat},${driverLng}`
                  : null,
            }
          : null,
        pickupMapUrl:
          typeof pickupLat === 'number' && typeof pickupLng === 'number'
            ? `https://www.google.com/maps?q=${pickupLat},${pickupLng}`
            : null,
        hospitalMapUrl:
          typeof dropLat === 'number' && typeof dropLng === 'number'
            ? `https://www.google.com/maps?q=${dropLat},${dropLng}`
            : null,
      };
    });

    return NextResponse.json({ success: true, cases, activeCount },{headers:{'Cache-Control':'no-store'}});
  } catch (error) {
    console.error('Failed to fetch hospital cases:', error);
    return NextResponse.json({ error: 'Failed to fetch hospital cases.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const actor=session(request,'hospital');if(!actor)return denied();
  try {
    await connectDB();
    if (!await Hospital.exists({_id:actor.id,dispatchEnabled:true})) return denied();
    const body = await request.json();
    const tripId = String(body?.tripId ?? '').trim();
    const hospitalCaseStatus = String(body?.hospitalCaseStatus ?? '').trim();
    if (!isValidObjectId(tripId) || !['registered','ready'].includes(hospitalCaseStatus)) {
      return NextResponse.json({error:'Valid tripId and registered or ready status required.'},{status:400});
    }
    const scope={_id:tripId,hospitalId:actor.id,alertsQueuedAt:{$exists:true},status:{$in:['assigned','accepted','in-progress']}};
    // Atomic forward-only acknowledgement. Duplicate requests are idempotent.
    const previous=hospitalCaseStatus==='registered'?{$in:['pending',null]}:'registered';
    const update=hospitalCaseStatus==='registered'?{hospitalCaseStatus,hospitalCaseRegisteredAt:new Date()}:{hospitalCaseStatus};
    let trip=await EmergencyTrip.findOneAndUpdate({...scope,hospitalCaseStatus:previous},{$set:update},{new:true});
    if(!trip){
      trip=await EmergencyTrip.findOne(scope);
      if(!trip)return NextResponse.json({error:'Active trip not found.'},{status:404});
      if(trip.hospitalCaseStatus!==hospitalCaseStatus)return NextResponse.json({error:'Acknowledge the case before marking the team ready; status cannot be reversed.'},{status:409});
    }

    return NextResponse.json({
      success: true,
      trip: {
        id: trip._id,
        hospitalCaseStatus: trip.hospitalCaseStatus,
      },
    });
  } catch (error) {
    console.error('Failed to update hospital case status:', error);
    return NextResponse.json({ error: 'Failed to update case status.' }, { status: 500 });
  }
}
