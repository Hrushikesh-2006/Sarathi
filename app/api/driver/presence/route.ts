import {NextRequest,NextResponse} from 'next/server';
import {session,denied} from '@/lib/session';
import connectDB from '@/lib/mongodb';
import Driver from '@/models/Driver';
import EmergencyTrip from '@/models/EmergencyTrip';
import {validLocation} from '@/lib/dispatch';
export async function POST(req:NextRequest){
 const actor=session(req,'driver');if(!actor)return denied();
 try{const b=await req.json();if(typeof b.available!=='boolean'||(b.available&&!validLocation(b.latitude,b.longitude)))return NextResponse.json({error:'Valid GPS and availability required.'},{status:400});
 await connectDB();if(b.available&&await EmergencyTrip.exists({driverId:actor.id,status:{$in:['assigned','accepted','in-progress']}}))return NextResponse.json({error:'You have an active trip.'},{status:409});
 const update=b.available?{isAvailable:true,presenceUpdatedAt:new Date(),currentLocation:{type:'Point',coordinates:[b.longitude,b.latitude]}}:{isAvailable:false};
 const d=await Driver.findOneAndUpdate({_id:actor.id,verified:true},{$set:update},{new:true});if(!d)return denied();
 return NextResponse.json({success:true,available:d.isAvailable});
 }catch{return NextResponse.json({error:'Availability update failed.'},{status:503});}
}
