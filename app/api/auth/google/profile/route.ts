import {NextRequest,NextResponse} from 'next/server';
import {session,denied,withSession} from '@/lib/session';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import Driver from '@/models/Driver';
import {VEHICLES} from '@/lib/dispatch';
export async function POST(req:NextRequest){
 const actor=session(req,'user');if(!actor)return denied();
 try{await connectDB();const user=await User.findById(actor.id).select('+googleSub');if(!user?.googleSub)return denied();
 const existing=await Driver.findOne({googleSub:user.googleSub});if(existing)return withSession(NextResponse.json({success:true}),existing._id,'driver');
 const b=await req.json();const phone=String(b.phone||'').trim(),license=String(b.licenseNumber||'').trim().toUpperCase(),vehicle=String(b.vehicleNumber||'').toUpperCase().replace(/[ -]/g,''),vehicleType=String(b.vehicleType||'');
 if(!/^\d{10}$/.test(phone)||!license||license.length>40||!/^([A-Z]{2}\d{2}[A-Z]{1,2}\d{4})$/.test(vehicle)||!VEHICLES.some(x=>x===vehicleType))return NextResponse.json({error:'Enter valid driver license, phone, vehicle registration and vehicle type.'},{status:400});
 if(await Driver.exists({$or:[{email:user.email},{phone},{licenseNumber:license},{vehicleNumber:vehicle}]}))return NextResponse.json({error:'A matching driver account exists. Link Google from its existing verified sign-in.'},{status:409});
 const d=await Driver.create({fullName:user.fullName,email:user.email,phone,licenseNumber:license,vehicleNumber:vehicle,vehicleType,googleSub:user.googleSub,verified:false,isAvailable:false});
 return withSession(NextResponse.json({success:true}),d._id,'driver');
 }catch{return NextResponse.json({error:'Could not register driver. Check existing registration or retry.'},{status:409});}
}
