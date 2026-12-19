import { withSession } from '@/lib/session';
import { NextRequest, NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';

export async function POST(req: NextRequest) {
  try {
    await connectDB();

    const { email, password } = await req.json();

    // Validation
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return NextResponse.json(
        { error: 'Please provide email and password' },
        { status: 400 }
      );
    }

    const driver = await Driver.findOne({ email: email.trim().toLowerCase() }).select('+password');

    if (!driver) {
      return NextResponse.json(
        { error: 'Invalid credentials' },
        { status: 401 }
      );
    }

    // Check password
    const isPasswordMatch = await driver.matchPassword(password);

    if (!isPasswordMatch) {
      return NextResponse.json(
        { error: 'Invalid credentials' },
        { status: 401 }
      );
    }

    // Remove password from response
    const driverResponse = driver.toObject();
    delete driverResponse.password;

    return withSession(NextResponse.json(
      {
        success: true,
        message: 'Login successful',
        driver: driverResponse,
      },
      { status: 200 }
    ), driver._id, 'driver');
  } catch (error: unknown) {
    console.error('Driver login error:', error);
    const message = error instanceof Error ? error.message : 'Failed to login';
    return NextResponse.json(
      { error: "Sign-in unavailable." },
      { status: 500 }
    );
  }
}
