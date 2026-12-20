// Local-only launcher. Production still requires explicit configuration.
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import {importLocalDirectory} from './directory/import-local.mjs';
const require=createRequire(import.meta.url);
const {loadEnvConfig}=require('@next/env');
const demo=process.argv.includes('--demo');
if(!demo)loadEnvConfig(process.cwd(),true);
const env={...process.env,NODE_ENV:'development'};
const root=resolve('.sarathi-local');
mkdirSync(root,{recursive:true,mode:0o700});
let mongo, child, demoDir, stopped=false;
async function stop(){
 if(stopped)return;stopped=true;
 if(child&&!child.killed)child.kill();
 if(mongo)await mongo.stop().catch(()=>{});
 if(demoDir)rmSync(demoDir,{recursive:true,force:true});
}
async function seed(uri){
 const connection=await mongoose.createConnection(uri,{dbName:env.MONGODB_DB_NAME}).asPromise();
 const password=randomBytes(16).toString('hex'),hash=await bcrypt.hash(password,10);
 const coords={latitude:17.4,longitude:78.4};
 try{
  await connection.db.collection('hospitals').insertOne({name:'DEMO ONLY Hospital',address:'Synthetic test facility',city:'TEST',phone:'0000000000',...coords,specialties:['Emergency','Obstetrics','Transplant Centre','Cardiac','Trauma','Stroke','Pediatric','Burn'],type:'private',accessPasswordHash:hash,dispatchEnabled:true,isEmergencyAvailable:true,totalBeds:40,bedsAvailable:12,capacityUpdatedAt:new Date(),bedCountUpdatedAt:new Date()});
  await connection.db.collection('policestations').insertOne({name:'DEMO ONLY Traffic Desk',address:'Synthetic test facility',city:'TEST',zone:'TEST',jurisdiction:'TEST',phone:'0000000000',emergencyContact:'0000000000',...coords,accessPasswordHash:hash,dispatchEnabled:true,isEmergencyAvailable:true});
  await connection.db.collection('drivers').insertOne({fullName:'DEMO ONLY Crew',email:'driver@example.invalid',phone:'0000000001',licenseNumber:'DEMO12345',vehicleNumber:'TS00ZZ0001',vehicleType:'ALS',verified:true,isAvailable:false,password:hash});
  await connection.db.collection('users').insertOne({fullName:'DEMO ONLY Public User',email:'patient@example.invalid',phone:'0000000002',password:hash});
 }finally{await connection.close()}
 console.log('\nLOCAL DEMO ONLY — synthetic data, no real emergency dispatch.\nDriver: driver@example.invalid\nPublic: patient@example.invalid\nHospital: DEMO ONLY Hospital\nPolice: DEMO ONLY Traffic Desk\nTemporary password for all four demo accounts: '+password+'\n');
}
try{
 if(demo){
  // Never connect a demo to a real database or external provider.
  for(const k of ['MONGODB_URI','GOOGLE_OAUTH_CLIENT_ID','GOOGLE_OAUTH_CLIENT_SECRET','NEXT_PUBLIC_GOOGLE_MAPS_KEY','GOOGLE_MAPS_SERVER_KEY','OTP_PROVIDER_URL','OTP_PROVIDER_TOKEN','GROQ_API_KEY'])env[k]='';
  env.NEXT_PUBLIC_SARATHI_DEMO='1';env.MONGODB_DB_NAME='sarathi_test_local_demo';
  env.SARATHI_SESSION_SECRET=randomBytes(32).toString('hex');
 }else{
  env.NEXT_PUBLIC_SARATHI_DEMO='0';
  if(!env.SARATHI_SESSION_SECRET){
   const file=resolve(root,'session.key');
   try{env.SARATHI_SESSION_SECRET=readFileSync(file,'utf8').trim()}catch(e){if(e.code!=='ENOENT')throw e;const secret=randomBytes(32).toString('hex');writeFileSync(file,secret,{mode:0o600,flag:'wx'});env.SARATHI_SESSION_SECRET=secret;}
  }
  if(env.SARATHI_SESSION_SECRET.length<32)throw Error('SARATHI_SESSION_SECRET must contain at least 32 characters.');
 }
 if(!env.MONGODB_URI){
  const dbPath=demo?(demoDir=mkdtempSync(resolve(root,'demo-'))):resolve(root,'db');
  mkdirSync(dbPath,{recursive:true});
  console.log('Starting local MongoDB (first launch may download MongoDB for your operating system)...');
  mongo=await MongoMemoryServer.create({instance:{dbPath,storageEngine:'wiredTiger',ip:'127.0.0.1',args:['--nounixsocket']},binary:{version:'7.0.14'}});
  env.MONGODB_URI=mongo.getUri();
  env.MONGODB_DB_NAME=demo?'sarathi_test_local_demo':'sarathi_local';
  if(demo)await seed(env.MONGODB_URI);
  console.log('Loading licensed reference directory (first launch only; no operational availability inferred)...');
  await importLocalDirectory(env.MONGODB_URI,env.MONGODB_DB_NAME);
 }
 env.SARATHI_APP_URL=demo?'http://localhost:3000':(env.SARATHI_APP_URL||'http://localhost:3000');
 console.log('SARATHI local development: http://localhost:3000');
 child=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port','3000'],{env,stdio:'inherit'});
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void stop().then(()=>process.exit(0))});
 const code=await new Promise((res,rej)=>{child.on('exit',c=>res(c??0));child.on('error',rej)});
 await stop();process.exitCode=code;
}catch(e){console.error('Local startup failed. Check MongoDB download/network access, port 3000, or configure MONGODB_URI in .env.local. Error type:',e?.name||'Error');await stop();process.exitCode=1;}
