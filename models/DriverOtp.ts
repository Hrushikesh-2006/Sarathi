import mongoose from 'mongoose';
const schema=new mongoose.Schema({
 _id:{type:String,required:true},
 digest:{type:String,required:true},
 requestedAt:{type:Date,required:true},
 expiresAt:{type:Date,required:true},
 attempts:{type:Number,required:true,default:0},
 consumed:{type:Boolean,required:true,default:false},
},{versionKey:false});
schema.index({expiresAt:1},{expireAfterSeconds:0});
export default mongoose.models.DriverOtp||mongoose.model('DriverOtp',schema);
