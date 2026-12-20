export const dynamic = 'force-dynamic';
export { GET } from '../hospitals/route';
import { NextResponse } from 'next/server';
export async function POST(){return NextResponse.json({error:'Use an authorized dispatch or hospital case endpoint.'},{status:405});}
