import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import PoliceStation from '@/models/PoliceStation';

import {validLocation,km} from '@/lib/dispatch';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const city = searchParams.get('city');
    const zone = searchParams.get('zone');
    const latitude = searchParams.has('latitude')&&searchParams.get('latitude')?.trim()?Number(searchParams.get('latitude')):NaN;
    const longitude = searchParams.has('longitude')&&searchParams.get('longitude')?.trim()?Number(searchParams.get('longitude')):NaN;

    const query: Record<string, unknown> = { dispatchEnabled:true, ...(searchParams.get("purpose")==="login"?{}:{isEmergencyAvailable:true}) };
    if (city) query.city = city;
    if (zone) query.zone = zone;

    const stations = await PoliceStation.find(query).lean();
    const enrichedStations = stations
      .map((station) => ({
        _id:station._id,name:station.name,address:station.address,phone:station.phone,city:station.city,zone:station.zone,jurisdiction:station.jurisdiction,latitude:station.latitude,longitude:station.longitude,emergencyContact:station.emergencyContact,
        distanceKm:
          validLocation(latitude,longitude) && validLocation(station.latitude,station.longitude)
            ? km(latitude,longitude,station.latitude,station.longitude)
            : null,
      }))
      .sort((a, b) => {
        if (a.distanceKm == null) return 0;
        if (b.distanceKm == null) return 0;
        return a.distanceKm - b.distanceKm;
      });

    return NextResponse.json({
      success: true,
      count: enrichedStations.length,
      policeStations: enrichedStations,
    },{headers:{'Cache-Control':'no-store'}});
  } catch {
    console.error('Police directory unavailable.');
    return NextResponse.json({ error: 'Failed to load police stations.' }, { status: 500 });
  }
}
