import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';

export const dynamic = 'force-dynamic';
const kinds = ['hospital', 'police_station', 'blood_bank'];
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const kind = q.get('kind') || 'hospital';
  const lat = q.get('lat'), lng = q.get('lng');
  const source = q.get('source') || 'osm';
  const radius = Number(q.get('radiusKm') || '25');
  const limit = Number(q.get('limit') || '30');
  if (!kinds.includes(kind) || !['osm','government'].includes(source)
    || lat === null || lng === null || !lat.trim() || !lng.trim()
    || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))
    || Number(lat)<6 || Number(lat)>38 || Number(lng)<68 || Number(lng)>98
    || !Number.isFinite(radius) || radius<=0 || radius>100
    || !Number.isInteger(limit) || limit<1 || limit>100) {
    return NextResponse.json({error:'Invalid directory query'}, {status:400});
  }
  try {
    const mongoose = await connectDB();
    const db = mongoose.connection.db;
    if (!db) throw new Error('database unavailable');
    const collection = db.collection(source === 'osm' ? 'directory_osm' : 'directory_government');
    // Distinguish no configured data / indexes from an empty geographic search.
    if (!(await db.listCollections({name:collection.collectionName},{nameOnly:true}).hasNext())) {
      return NextResponse.json({error:'Directory source not imported'}, {status:503});
    }
    const records = await collection.aggregate([
      {$geoNear:{near:{type:'Point',coordinates:[Number(lng),Number(lat)]},key:'location',distanceField:'distanceMeters',maxDistance:radius*1000,spherical:true,query:{kind}}},
      {$limit:limit},{$project:{_id:0,directoryId:1,kind:1,name:1,location:1,coordinateMethod:1,coordinateValidation:1,state:1,district:1,city:1,address:1,phone:1,email:1,website:1,provenance:1,license:1,distanceMeters:1,availability:{$literal:'unknown'}}}
    ], {maxTimeMS:5000}).toArray();
    return NextResponse.json({source,records,count:records.length,notice:'Reference directory; location and contacts not independently verified. No live capacity, dispatch or road ETA.'}, {headers:{'Cache-Control':'no-store'}});
  } catch {
    return NextResponse.json({error:'Directory temporarily unavailable'},{status:503});
  }
}
