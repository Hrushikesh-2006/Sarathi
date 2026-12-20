// Run during a maintenance window after backup. Defaults to inspection only.
import mongoose from 'mongoose';
if(!process.env.MONGODB_URI||!process.env.MONGODB_DB_NAME)throw Error('Explicit MONGODB_URI and MONGODB_DB_NAME required');
await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME});
try{
 const c=mongoose.connection.db.collection('users');
 const indexes=await c.indexes().catch(e=>e.code===26?[]:Promise.reject(e));
 const old=indexes.find(i=>i.unique&&i.key.phone===1&&Object.keys(i.key).length===1&&!i.sparse&&!i.partialFilterExpression);
 if(!old){console.log('No legacy non-sparse unique phone index found; no migration needed.');}
 else if(!process.argv.includes('--apply'))console.log('Legacy phone index detected. Re-run --apply only after backup and pausing writes.');
 else {await c.dropIndex(old.name);await c.createIndex({phone:1},{unique:true,sparse:true});console.log('Phone uniqueness preserved for supplied numbers. Missing numbers supported.');}
}finally{await mongoose.disconnect();}
