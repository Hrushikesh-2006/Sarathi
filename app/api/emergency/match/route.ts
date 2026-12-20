import {NextRequest,NextResponse} from 'next/server';
import {session,denied} from '@/lib/session';
import connectDB from '@/lib/mongodb';
import EmergencyTrip from '@/models/EmergencyTrip';
import {offerNext} from '@/lib/sos-matching';
export async function POST(req:NextRequest){
 const actor=session(req);if(!actor||!['guest','user'].includes(actor.role))return denied();
 try{const b=await req.json();if(typeof b.tripId!=='string'||! /^[a-f0-9]{24}$/i.test(b.tripId))return NextResponse.json({error:'Invalid trip.'},{status:400});
 if(actor.role==='guest'&&actor.id!==b.tripId)return denied();
 await connectDB();const t=await EmergencyTrip.findOne({_id:b.tripId,...(actor.role==='user'?{userId:actor.id}:{})});
 if(!t)return denied();if(t.status==='pending')await offerNext(b.tripId);return NextResponse.json({success:true});
 }catch{return NextResponse.json({error:'Matching unavailable.'},{status:503});}
}
