import {NextRequest,NextResponse} from 'next/server';
import connectDB from '@/lib/mongodb';
import Hospital from '@/models/Hospital';
import {session,denied} from '@/lib/session';
export async function PATCH(req:NextRequest){
 const actor=session(req,'hospital');if(!actor)return denied();
 try{const b=await req.json();if(typeof b.isEmergencyAvailable!=='boolean')return NextResponse.json({error:'Confirm accepting status.'},{status:400});
 await connectDB();const h=await Hospital.findOneAndUpdate({_id:actor.id,dispatchEnabled:true},{$set:{isEmergencyAvailable:b.isEmergencyAvailable,capacityUpdatedAt:new Date()}},{new:true});
 if(!h)return denied();return NextResponse.json({success:true,accepting:h.isEmergencyAvailable,updatedAt:h.capacityUpdatedAt});
 }catch{return NextResponse.json({error:'Status update unavailable.'},{status:503});}
}
