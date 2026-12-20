import {NextRequest,NextResponse} from 'next/server';
import {session,denied} from '@/lib/session';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import User from '@/models/User';
import Hospital from '@/models/Hospital';
export async function GET(req:NextRequest){
 const actor=session(req);if(!actor||!['driver','user','hospital'].includes(actor.role))return denied();
 try{await connectDB();const account=actor.role==='driver'?await Driver.findById(actor.id).select('fullName email phone verified vehicleNumber vehicleType').lean():actor.role==='hospital'?await Hospital.findOne({_id:actor.id,dispatchEnabled:true}).select('name address city zone phone').lean():await User.findById(actor.id).select('fullName email phone').lean();if(!account)return denied();return NextResponse.json({account:{...account,id:String(account._id),type:actor.role},role:actor.role},{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Session unavailable.'},{status:503});}
}
