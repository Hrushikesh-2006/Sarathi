import {createHmac,randomInt} from 'node:crypto';
import DriverOtp from '@/models/DriverOtp';
export function normalizeOtpPhone(input:unknown){
 const phone=String(input??'').replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'');
 return /^\d{10}$/.test(phone)?phone:null;
}
function digest(phone:string,code:string){
 const secret=process.env.SARATHI_SESSION_SECRET;
 if(!secret||secret.length<32)throw Error('OTP session configuration unavailable');
 return createHmac('sha256',secret).update('driver-otp:'+phone+':'+code).digest('hex');
}
// One active challenge per phone, a 60s send cooldown, 5 min expiry and no plaintext stored.
export async function issueOtp(phone:string){
 const now=new Date(),code=String(randomInt(100000,1000000)),hash=digest(phone,code);
 try{
  await DriverOtp.findOneAndUpdate({_id:phone,requestedAt:{$lte:new Date(now.getTime()-60000)}},{$set:{digest:hash,requestedAt:now,expiresAt:new Date(now.getTime()+300000),attempts:0,consumed:false}},{upsert:true,new:true});
  return {code,hash};
 }catch(e){if((e as {code?:number}).code===11000)return null;throw e;}
}
export async function invalidateOtp(phone:string,hash:string){
 await DriverOtp.updateOne({_id:phone,digest:hash},{$set:{consumed:true}});
}
export async function consumeOtp(phone:string,code:string){
 const scope={_id:phone,expiresAt:{$gt:new Date()},attempts:{$lt:5},consumed:false};
 const challenge=await DriverOtp.findOneAndUpdate({...scope,digest:digest(phone,code)},{$set:{consumed:true}},{new:true});
 if(challenge)return true;
 await DriverOtp.updateOne(scope,{$inc:{attempts:1}});
 return false;
}
