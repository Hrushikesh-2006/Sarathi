import { NextRequest, NextResponse } from 'next/server';

// Never claim traffic-light priority or police dispatch without a confirmed integration.
export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    if (!payload?.location || !payload?.emergencyType) {
      return NextResponse.json({ error: 'Location and emergency type required' }, { status: 400 });
    }
    return NextResponse.json({
      success: false,
      status: 'integration_required',
      greenCorridorActivated: false,
      policeNotified: false,
      trafficSignalsControlled: false,
      message: 'Green corridor request recorded in UI only. No external authority has been notified.',
    }, { status: 202 });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function GET() {
  return NextResponse.json({
    success: true,
    source: 'unconfigured',
    live: false,
    trafficZones: [],
    message: 'Connect a licensed traffic data source to display live congestion.',
  });
}
