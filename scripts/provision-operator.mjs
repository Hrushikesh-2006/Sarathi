import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
const [role,id]=process.argv.slice(2);
if(!['driver','hospital','police'].includes(role)||!mongoose.isValidObjectId(id)||!process.env.MONGODB_URI)throw Error('Usage: node --env-file=.env.local scripts/provision-operator.mjs ROLE OBJECT_ID; operator authorization required');
const password=process.env.INSTITUTION_ACCESS_PASSWORD;
if(role!=='driver'&&(!password||password.length<12||password.length>72))throw Error('Set INSTITUTION_ACCESS_PASSWORD in protected environment.');
try{
await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME||'sarathi-emergency'});
const collection=mongoose.connection.db.collection({driver:'drivers',hospital:'hospitals',police:'policestations'}[role]);
const patch=role==='driver'?{verified:true,isAvailable:false}:{dispatchEnabled:true,accessPasswordHash:await bcrypt.hash(password,12)};
const result=await collection.updateOne({_id:new mongoose.Types.ObjectId(id)},{$set:patch});
if(result.matchedCount!==1)throw Error('Record not found');console.log('Operator provisioned; confirm institution identity and vehicle documentation outside the app.');
}finally{await mongoose.disconnect();}
