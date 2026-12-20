import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import connectDB from '@/lib/mongodb';
import PoliceStation from '@/models/PoliceStation';
import {withSession} from '@/lib/session';
export async function POST(req:NextRequest){
 try{
  const body=await req.json(); const id=String(body.policeStationId||'');const password=String(body.password||'');
  if(!/^[a-f0-9]{24}$/i.test(id)||password.length<12||password.length>128) return NextResponse.json({error:'Institution ID and access password required.'},{status:400});
  await connectDB();
  const item=await PoliceStation.findOne({_id:id,dispatchEnabled:true}).select('+accessPasswordHash').lean();
  if(!item?.accessPasswordHash||!await bcrypt.compare(password,item.accessPasswordHash))return NextResponse.json({error:'Invalid credentials or institution not enabled.'},{status:401});
  return withSession(NextResponse.json({success:true,station:{id:String(item._id),name:item.name,phone:item.phone,city:item.city,zone:item.zone,jurisdiction:item.jurisdiction}}),item._id,'police');
 }catch{return NextResponse.json({error:'Institution sign-in unavailable.'},{status:503});}
}
