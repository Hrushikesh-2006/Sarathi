import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import { createOtp } from '@/lib/otp-store';

const normalizePhone = (value: unknown) => String(value ?? '').replace(/\D/g, '').slice(-10);
export async function POST(req: NextRequest) {
  try {
    const { phone: input } = await req.json();
    const phone = normalizePhone(input);
    if (!/^\d{10}$/.test(phone)) return NextResponse.json({ error: 'Valid 10-digit phone required' }, { status: 400 });
    await connectDB();
    const driver = await Driver.findOne({ phone }).select('_id').lean();
    // Generic response prevents account enumeration.
    if (!driver) return NextResponse.json({ success: true, message: 'If registered, an OTP will be sent.' });
    // Fail closed unless the deployment has a real provider configured.
    const endpoint = process.env.OTP_PROVIDER_URL;
    const token = process.env.OTP_PROVIDER_TOKEN;
    if (!endpoint || !token) return NextResponse.json({ error: 'OTP delivery is not configured' }, { status: 503 });
    const otp = createOtp(phone);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ phone, message: `Your SARATHI verification code is ${otp}. Expires in 5 minutes.` }),
      cache: 'no-store',
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return NextResponse.json({ error: 'OTP provider unavailable' }, { status: 502 });
    return NextResponse.json({ success: true, message: 'If registered, an OTP will be sent.' });
  } catch {
    return NextResponse.json({ error: 'Unable to request OTP' }, { status: 500 });
  }
}
