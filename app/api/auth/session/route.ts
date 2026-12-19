import {NextRequest,NextResponse} from 'next/server';
import {session,denied} from '@/lib/session';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import User from '@/models/User';
export async function GET(req:NextRequest){
 const actor=session(req);if(!actor||!['driver','user'].includes(actor.role))return denied();
 try{await connectDB();const account=actor.role==='driver'?await Driver.findById(actor.id).select('fullName email phone verified vehicleNumber vehicleType').lean():await User.findById(actor.id).select('fullName email phone').lean();if(!account)return denied();return NextResponse.json({account:{...account,type:actor.role},role:actor.role},{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Session unavailable.'},{status:503});}
}
