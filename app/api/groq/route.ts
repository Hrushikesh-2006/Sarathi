import { NextResponse } from 'next/server';
export async function POST() {
  return NextResponse.json({ success: false, message: 'Verified route analysis is not configured. Use navigation provider directions and dispatcher guidance.' }, { status: 503 });
}
