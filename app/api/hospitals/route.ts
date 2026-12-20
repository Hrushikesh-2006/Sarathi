import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Hospital from '@/models/Hospital';

import {validLocation,km} from '@/lib/dispatch';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const specialization = searchParams.get('specialization');
    const latitude = searchParams.has('latitude')&&searchParams.get('latitude')?.trim()?Number(searchParams.get('latitude')):NaN;
    const longitude = searchParams.has('longitude')&&searchParams.get('longitude')?.trim()?Number(searchParams.get('longitude')):NaN;

    const query: Record<string, unknown> = { dispatchEnabled:true, ...(searchParams.get("purpose")==="login"?{}:{isEmergencyAvailable:true}) };
    if (specialization) {
      query.specialties = specialization;
    }

    const hospitals = await Hospital.find(query).lean();

    const enrichedHospitals = hospitals
      .map((hospital) => ({
        _id:hospital._id,name:hospital.name,address:hospital.address,phone:hospital.phone,city:hospital.city,zone:hospital.zone,latitude:hospital.latitude,longitude:hospital.longitude,specialties:hospital.specialties,availability:hospital.capacityUpdatedAt&&Date.now()-new Date(hospital.capacityUpdatedAt).getTime()<1800000?"hospital_reported":"unknown",bedsAvailable:hospital.bedCountUpdatedAt&&Date.now()-new Date(hospital.bedCountUpdatedAt).getTime()<1800000?hospital.bedsAvailable:null,bedCountUpdatedAt:hospital.bedCountUpdatedAt??null,
        distanceKm:
          validLocation(latitude,longitude) && validLocation(hospital.latitude,hospital.longitude)
            ? km(latitude,longitude,hospital.latitude,hospital.longitude)
            : null,
      }))
      .sort((a, b) => {
        if (a.distanceKm == null) return 0;
        if (b.distanceKm == null) return 0;
        return a.distanceKm - b.distanceKm;
      });

    return NextResponse.json({
      success: true,
      count: enrichedHospitals.length,
      hospitals: enrichedHospitals,
    },{headers:{'Cache-Control':'no-store'}});
  } catch {
    console.error('Hospital directory unavailable.');
    return NextResponse.json({ error: 'Failed to load hospitals.' }, { status: 500 });
  }
}
