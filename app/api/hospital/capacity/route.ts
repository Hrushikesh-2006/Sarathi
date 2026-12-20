import {NextRequest,NextResponse} from 'next/server';
import connectDB from '@/lib/mongodb';
import Hospital from '@/models/Hospital';
import {session,denied} from '@/lib/session';
import {validCapacity} from '@/lib/dispatch';
function view(h:{bedsAvailable:number;totalBeds:number;bedCountUpdatedAt?:Date;capacityUpdatedAt?:Date;isEmergencyAvailable:boolean}){
 return {accepting:h.isEmergencyAvailable,updatedAt:h.capacityUpdatedAt??null,totalBeds:h.bedCountUpdatedAt?h.totalBeds:null,bedsAvailable:h.bedCountUpdatedAt?h.bedsAvailable:null,bedCountUpdatedAt:h.bedCountUpdatedAt??null};
}
export async function GET(req:NextRequest){
 const actor=session(req,'hospital');if(!actor)return denied();
 try{await connectDB();const h=await Hospital.findOne({_id:actor.id,dispatchEnabled:true});if(!h)return denied();return NextResponse.json(view(h));}
 catch{return NextResponse.json({error:'Capacity unavailable.'},{status:503});}
}
export async function PATCH(req:NextRequest){
 const actor=session(req,'hospital');if(!actor)return denied();
 try{
  const b=await req.json();
  if(typeof b.isEmergencyAvailable!=='boolean'||!validCapacity(b.totalBeds,b.bedsAvailable))return NextResponse.json({error:'Enter whole bed counts: available must be between zero and total beds, and choose receiving status.'},{status:400});
  await connectDB();
  const now=new Date();
  const h=await Hospital.findOneAndUpdate({_id:actor.id,dispatchEnabled:true},{$set:{isEmergencyAvailable:b.isEmergencyAvailable,capacityUpdatedAt:now,totalBeds:b.totalBeds,bedsAvailable:b.bedsAvailable,bedCountUpdatedAt:now}},{new:true,runValidators:true});
  if(!h)return denied();return NextResponse.json({success:true,...view(h)});
 }catch{return NextResponse.json({error:'Status update unavailable.'},{status:503});}
}
