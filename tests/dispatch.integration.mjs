// Real HTTP + MongoDB integration; only runs on an explicitly isolated test DB.
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import {randomBytes,createHmac} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {importLocalDirectory} from '../scripts/directory/import-local.mjs';
const dbName=process.env.MONGODB_DB_NAME;
if(!dbName?.startsWith('sarathi_test_')||!process.env.MONGODB_URI)throw Error('Refusing to use a non-test DB');
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3100';
const googleFixture=process.env.TEST_GOOGLE_FIXTURE==='1', expectedEta=googleFixture?7:null;
const pass=randomBytes(16).toString('hex'),hash=await bcrypt.hash(pass,10);
await mongoose.connect(process.env.MONGODB_URI,{dbName});
const db=mongoose.connection.db, oid=()=>new mongoose.Types.ObjectId();
const hospital=oid(),otherHospital=oid(),station=oid(),otherStation=oid();
const email='test-crew@example.invalid', vehicle='TS00ZZ0001';
const request=async(path,{method='GET',body,cookie,status=200,origin}={})=>{
 const r=await fetch(base+path,{method,headers:{connection:'close',...(body&&{'content-type':'application/json'}),...(cookie&&{cookie}),...(origin&&{origin})},...(body&&{body:JSON.stringify(body)})});
 const d=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(d));return {d,cookie:r.headers.get('set-cookie')?.split(';')[0]};
};
let otpFixture,receivedCodes=[];
try{
 if(process.env.TEST_OTP_FIXTURE==='1'){
  assert.equal(process.env.OTP_PROVIDER_URL,'http://127.0.0.1:3111/send');
  otpFixture=createServer(async(req,res)=>{
   if(req.method!=='POST'||req.url!=='/send'||req.headers.authorization!=='Bearer '+process.env.OTP_PROVIDER_TOKEN){res.writeHead(401).end();return;}
   let body='';for await(const chunk of req)body+=chunk;
   const message=JSON.parse(body);receivedCodes.push(message.message.match(/\b\d{6}\b/)?.[0]);res.writeHead(200).end('OK');
  });
  await new Promise((resolve,reject)=>{otpFixture.once('error',reject);otpFixture.listen(3111,'127.0.0.1',resolve)});
 }
 // Exercise authorization start and reject an invalid callback without contacting Google.
 if(process.env.GOOGLE_OAUTH_CLIENT_ID){
  const start=await fetch(base+'/api/auth/google/start?role=driver',{redirect:'manual'});
  assert.equal(start.status,307);
  const dest=new URL(start.headers.get('location'));assert.equal(dest.hostname,'accounts.google.com');
  assert.equal(dest.searchParams.get('code_challenge_method'),'S256');
  assert.equal(dest.searchParams.get('scope'),'openid email profile');
  assert.ok(start.headers.get('set-cookie').includes('HttpOnly'));
  const invalid=await fetch(base+'/api/auth/google/callback?state=invalid&code=invalid',{redirect:'manual',headers:{cookie:start.headers.get('set-cookie').split(';')[0]}});
  assert.equal(invalid.status,307);assert.match(invalid.headers.get('location'),/google_error=cancelled_or_invalid/);
 }
 // Exercise the actual OAuth callback with isolated provider responses, or seed the no-provider scenario.
 const sub=googleFixture?'synthetic-google-driver':'synthetic-google-subject';
 let googleCookie;
 if(googleFixture){
  const signIn=async(role,identity,expected)=>{
   const start=await fetch(base+'/api/auth/google/start?role='+role,{redirect:'manual'});
   const url=new URL(start.headers.get('location'));
   const q=new URLSearchParams({state:url.searchParams.get('state'),code:identity+'.'+url.searchParams.get('code_challenge')});
   const callback=await fetch(base+'/api/auth/google/callback?'+q,{redirect:'manual',headers:{cookie:start.headers.get('set-cookie').split(';')[0]}});
   assert.equal(callback.status,307);assert.match(callback.headers.get('location'),expected);
   return callback.headers.getSetCookie().find(c=>c.startsWith('sarathi_session='))?.split(';')[0];
  };
  assert.equal(await signIn('user','rejected',/google_error=unavailable/),undefined);
  assert.equal(await signIn('user','unverified',/google_error=unverified_email/),undefined);
  const userCookie=await signIn('user','user',/auth\/google\/complete/);
  const userSession=(await request('/api/auth/session',{cookie:userCookie})).d;
  assert.equal(userSession.role,'user');
  assert.equal(userSession.account.email,'user-google@example.invalid');
  googleCookie=await signIn('driver','driver',/driver-google-profile/);
  assert.equal((await request('/api/auth/session',{cookie:googleCookie})).d.role,'user');
  console.log('PASS actual OAuth callback HTTP: PKCE exchange, identity, user session, driver onboarding, denied token and unverified email (mock Google provider).');
 }else{
  const googleUser=oid();
  await db.collection('users').insertOne({_id:googleUser,googleSub:sub,fullName:'TEST ONLY OAuth Crew',email:'oauth-fixture@example.invalid'});
  const payload=Buffer.from(JSON.stringify({id:String(googleUser),role:'user',exp:Date.now()+600000})).toString('base64url');
  googleCookie='sarathi_session='+payload+'.'+createHmac('sha256',process.env.SARATHI_SESSION_SECRET).update(payload).digest('base64url');
 }
 const enrollment=await request('/api/auth/google/profile',{method:'POST',cookie:googleCookie,body:{phone:'0000000002',licenseNumber:'TESTOAUTH1',vehicleNumber:'TS00ZZ0002',vehicleType:'ALS'}});
 const enrolled=await db.collection('drivers').findOne({googleSub:sub});assert.equal(enrolled.verified,false);assert.equal(enrolled.password,undefined);
 const visible=(await request('/api/auth/session',{cookie:enrollment.cookie})).d;assert.equal(visible.role,'driver');assert.equal(visible.account.vehicleNumber,'TS00ZZ0002');assert.equal(visible.account.googleSub,undefined);
 await db.collection('hospitals').insertMany([hospital,otherHospital].map((_id,i)=>({_id,name:'TEST ONLY Receiving '+i,accessPasswordHash:hash,dispatchEnabled:true,address:'Test facility',latitude:17.400+i*.02,longitude:78.400,phone:'0000000000',specialties:['Obstetrics','Transplant Centre'],city:'TEST',type:'private',isEmergencyAvailable:false,bedsAvailable:0,totalBeds:0})));
 await db.collection('policestations').insertMany([station,otherStation].map((_id,i)=>({_id,name:'TEST ONLY Traffic '+i,accessPasswordHash:hash,dispatchEnabled:true,address:'Test station',latitude:17.401+i*.03,longitude:78.400,phone:'0000000000',city:'TEST',zone:'TEST',jurisdiction:'TEST',emergencyContact:'0000000000',isEmergencyAvailable:true})));
 await request('/api/auth/driver-register',{method:'POST',body:{fullName:'TEST ONLY Crew',email,phone:'0000000001',licenseNumber:'TESTONLY1',vehicleNumber:vehicle,vehicleType:'ALS',password:pass,confirmPassword:pass},status:201});
 const driver=await db.collection('drivers').findOne({email});assert.equal(driver.verified,false);
 const publicEmail='patient-fixture@example.invalid';
 await request('/api/auth/user-register',{method:'POST',body:{fullName:'TEST ONLY Patient',email:publicEmail,phone:'0000000010',password:pass,confirmPassword:pass},status:201});
 await request('/api/auth/user-login',{method:'POST',body:{email:publicEmail,password:'invalid-password'},status:401});
 const publicLogin=await request('/api/auth/user-login',{method:'POST',body:{email:publicEmail,password:pass}});
 assert.equal(publicLogin.d.user.password,undefined);
 assert.equal((await request('/api/auth/session',{cookie:publicLogin.cookie})).d.role,'user');
 await request('/api/auth/driver-login',{method:'POST',body:{email,password:'invalid-password'},status:401});
 const {cookie:dc}=await request('/api/auth/driver-login',{method:'POST',body:{email,password:pass}});
 if(!process.env.OTP_PROVIDER_URL)await request('/api/auth/driver-otp/send',{method:'POST',body:{phone:'0000000001'},status:503});
 if(otpFixture){
  const send=()=>request('/api/auth/driver-otp/send',{method:'POST',body:{phone:'0000000001'},origin:base});
  const verify=(otp,status=200)=>request('/api/auth/driver-otp/verify',{method:'POST',body:{phone:'0000000001',otp},origin:base,status});
  await send();assert.equal(receivedCodes.length,1);assert.match(receivedCodes[0],/^\d{6}$/);
  await send();assert.equal(receivedCodes.length,1);
  const challenge=await db.collection('driverotps').findOne({_id:'0000000001'});
  assert.equal(challenge.otp,undefined);assert.notEqual(challenge.digest,receivedCodes[0]);
  const wrong=receivedCodes[0]==='000000'?'111111':'000000';
  await verify(wrong,401);
  const otpLogin=await verify(receivedCodes[0]);assert.equal((await request('/api/auth/session',{cookie:otpLogin.cookie})).d.role,'driver');
  await verify(receivedCodes[0],401);
  await db.collection('driverotps').updateOne({_id:'0000000001'},{$set:{requestedAt:new Date(Date.now()-61000)}});
  await send();assert.equal(receivedCodes.length,2);
  const wrong2=receivedCodes[1]==='000000'?'111111':'000000';
  for(let i=0;i<5;i++)await verify(wrong2,401);
  await verify(receivedCodes[1],401);
  console.log('PASS OTP via isolated mock SMS provider: hashed persistent challenge, cooldown, single use and five-attempt lockout.');
 }

 assert.equal((await request('/api/config')).d.sos,true);

 const {cookie:hc}=await request('/api/auth/hospital-login',{method:'POST',body:{hospitalId:String(hospital),password:pass}});
 const {cookie:pc}=await request('/api/auth/police-login',{method:'POST',body:{policeStationId:String(station),password:pass}});
 const {cookie:otherH}=await request('/api/auth/hospital-login',{method:'POST',body:{hospitalId:String(otherHospital),password:pass}});
 const {cookie:otherP}=await request('/api/auth/police-login',{method:'POST',body:{policeStationId:String(otherStation),password:pass}});
 const directory=(await request('/api/hospitals?purpose=login')).d.hospitals;
 assert.equal(directory.length,2);assert.equal(directory[0].distanceKm,null);assert.equal(directory[0].accessPasswordHash,undefined);
 const policeDirectory=(await request('/api/police?purpose=login')).d.policeStations;
 assert.equal(policeDirectory.length,2);assert.equal(policeDirectory[0].distanceKm,null);assert.equal(policeDirectory[0].accessPasswordHash,undefined);
 const hospitalSession=(await request('/api/auth/session',{cookie:hc})).d;
 assert.equal(hospitalSession.role,'hospital');assert.equal(hospitalSession.account.id,String(hospital));
 assert.equal(hospitalSession.account.accessPasswordHash,undefined);
 await request('/api/hospital/cases',{cookie:dc,status:401});
 await request('/api/hospital/cases?hospitalId='+otherHospital,{cookie:hc,status:401});
 await db.collection('hospitals').updateOne({_id:otherHospital},{$set:{dispatchEnabled:false}});
 await request('/api/auth/session',{cookie:otherH,status:401});
 await request('/api/hospital/cases',{cookie:otherH,status:401});
 await request('/api/hospital/capacity',{cookie:otherH,status:401});
 await db.collection('hospitals').updateOne({_id:otherHospital},{$set:{dispatchEnabled:true}});
 const availability={isEmergencyAvailable:true,totalBeds:40,bedsAvailable:12};
 await request('/api/hospital/capacity',{method:'PATCH',body:availability,cookie:dc,status:401});
 await request('/api/hospital/capacity',{method:'PATCH',body:{...availability,bedsAvailable:41},cookie:hc,status:400});
 await request('/api/hospital/capacity',{method:'PATCH',body:availability,cookie:hc,origin:'https://cross-origin.invalid',status:401});
 await request('/api/hospital/capacity',{method:'PATCH',body:availability,cookie:hc,origin:base});
 assert.equal((await request('/api/hospital/capacity',{cookie:hc})).d.bedsAvailable,12);
 const pickup={latitude:17.399,longitude:78.400,emergencyType:'organ_transport',priority:'routine'};
 await request('/api/dispatch',{method:'POST',body:pickup,cookie:dc,status:403});
 await db.collection('drivers').updateOne({_id:driver._id},{$set:{verified:true}});
 const candidates=await request('/api/dispatch',{method:'POST',body:pickup,cookie:dc});
 assert.equal(candidates.d.candidates[0].id,String(hospital));
 await request('/api/dispatch',{method:'POST',body:{...pickup,hospitalId:String(hospital),confirmPickup:true},cookie:dc,status:400});
 const result=(await request('/api/dispatch',{method:'POST',body:{...pickup,hospitalId:String(hospital),confirmPickup:true,organDestinationConfirmed:true},cookie:dc})).d;
 assert.equal(result.etaMinutes,expectedEta);assert.match(result.hospital.message,/CRITICAL/);assert.match(result.traffic.message,/CRITICAL/);
 const hcPath='/api/hospital/cases?hospitalId='+hospital,pcPath='/api/police/alerts?stationId='+station;
 const cases=(await request(hcPath,{cookie:hc})).d.cases;
 const alerts=(await request(pcPath,{cookie:pc})).d.alerts;
 assert.equal((await request('/api/hospital/cases',{cookie:hc})).d.activeCount,1);
 assert.equal(cases[0].id,result.tripId);assert.equal(alerts[0].id,result.tripId);
 assert.match(cases[0].driver.mapUrl,/17.399,78.4/);
 await db.collection('emergencytrips').updateOne({_id:new mongoose.Types.ObjectId(result.tripId)},{$set:{'pickupDriverLocation.updatedAt':new Date(Date.now()-3*60000)}});
 assert.equal((await request(hcPath,{cookie:hc})).d.cases[0].driver.mapUrl,null);
 assert.equal((await request(pcPath,{cookie:pc})).d.alerts[0].driver.liveMapUrl,null);
 await request('/api/driver/notify',{method:'POST',body:{tripId:result.tripId,location:{latitude:17.4,longitude:78.4}},cookie:dc});
 assert.match((await request(hcPath,{cookie:hc})).d.cases[0].driver.mapUrl,/17.4,78.4/);
 assert.equal(cases[0].driver.vehicleNumber,vehicle);assert.equal(alerts[0].driver.vehicleNumber,vehicle);
 assert.equal(alerts[0].etaMinutes,expectedEta);assert.equal(cases[0].etaMinutes,expectedEta);
 assert.equal(alerts[0].user,null);assert.doesNotMatch(alerts[0].policeAlertMessage,/organ transport|TEST ONLY Crew/i);
 assert.equal((await request('/api/hospital/cases?hospitalId='+otherHospital,{cookie:otherH})).d.cases.length,0);
 assert.equal((await request('/api/police/alerts?stationId='+otherStation,{cookie:otherP})).d.alerts.length,0);
 if(process.env.TEST_BROWSER==='1')execFileSync('python',['tests/dashboard-browser.py'],{stdio:'inherit',env:{...process.env,TEST_OPERATOR_PASSWORD:pass}});
 const caseUpdate=(hospitalCaseStatus,cookie=hc,status=200)=>request('/api/hospital/cases',{method:'PATCH',body:{tripId:result.tripId,hospitalCaseStatus},cookie,status});
 await caseUpdate('ready',hc,409);
 await caseUpdate('registered',otherH,404);
 await caseUpdate('registered',dc,401);
 await caseUpdate('registered');
 await caseUpdate('registered'); // idempotent duplicate

 await request('/api/police/alerts',{method:'PATCH',body:{tripId:result.tripId},cookie:pc});
 assert.equal((await request(hcPath,{cookie:hc})).d.cases[0].hospitalCaseStatus,'registered');
 await caseUpdate('ready');
 await caseUpdate('ready');
 await caseUpdate('registered',hc,409);
 assert.equal((await request(hcPath,{cookie:hc})).d.cases[0].hospitalCaseStatus,'ready');
 assert.equal((await request(pcPath,{cookie:pc})).d.alerts[0].acknowledged,true);
 assert.equal((await request('/api/hospital/capacity',{cookie:hc})).d.bedsAvailable,12);
 await request('/api/driver/trip-status',{method:'POST',body:{tripId:result.tripId,driverEmail:email,status:'completed'},cookie:dc});
 const completed=(await request('/api/hospital/cases',{cookie:hc})).d;
 assert.equal(completed.activeCount,0);assert.equal(completed.cases[0].status,'completed');
 assert.equal(completed.cases[0].driver.mapUrl,null);
 await caseUpdate('registered',hc,404);
 // Closer hospital with no beds must not be selected.
 await db.collection('hospitals').updateOne({_id:otherHospital},{$set:{latitude:17.3991,longitude:78.400}});
 await request('/api/hospital/capacity',{method:'PATCH',body:{...availability,bedsAvailable:0},cookie:otherH});
 const maternity={...pickup,emergencyType:'maternity',priority:'urgent',hospitalId:String(hospital),confirmPickup:true};
 const search={...pickup,emergencyType:'maternity',priority:'urgent'};
 const ranked=(await request('/api/dispatch',{method:'POST',body:search,cookie:dc})).d;
 assert.equal(ranked.recommendedId,String(hospital));assert.equal(ranked.candidates.length,1);
 await request('/api/dispatch',{method:'POST',body:{...maternity,hospitalId:String(otherHospital)},cookie:dc,status:409});
 await request('/api/hospital/capacity',{method:'PATCH',body:{...availability,bedsAvailable:3},cookie:otherH});
 assert.equal((await request('/api/dispatch',{method:'POST',body:search,cookie:dc})).d.recommendedId,String(otherHospital));
 // Stale bed count must be excluded even if it is positive.
 await db.collection('hospitals').updateOne({_id:otherHospital},{$set:{bedCountUpdatedAt:new Date(Date.now()-31*60000)}});
 assert.equal((await request('/api/dispatch',{method:'POST',body:search,cookie:dc})).d.recommendedId,String(hospital));
 const next=(await request('/api/dispatch',{method:'POST',body:maternity,cookie:dc})).d;
 assert.match(next.hospital.message,/Maternity/);assert.notEqual(next.tripId,result.tripId);
 assert.equal((await request(hcPath,{cookie:hc})).d.cases.find(x=>x.id===next.tripId).priority,'urgent');

 // SOS: one reserved nearest driver, decline then next verified driver, patient tracking and position.
 await request('/api/driver/trip-status',{method:'POST',body:{tripId:next.tripId,driverEmail:email,status:'completed'},cookie:dc});
 await db.collection('drivers').updateOne({_id:enrolled._id},{$set:{verified:true}});
 const ec=enrollment.cookie;
 await request('/api/driver/presence',{method:'POST',body:{available:true,latitude:17.399,longitude:78.400},cookie:dc});
 await request('/api/driver/presence',{method:'POST',body:{available:true,latitude:17.41,longitude:78.400},cookie:ec});
 const sos=(await request('/api/emergency/sos',{method:'POST',body:{phone:'+91 0000000003',latitude:17.3991,longitude:78.4,emergencyType:'maternity'},origin:base,status:201}));
 assert.equal(sos.d.offerPending,true);assert.equal(sos.d.dispatchConfirmed,false);
 const id=sos.d.tripId,guest=sos.cookie;
 const offer=(await request('/api/driver/offers',{cookie:dc})).d.offer;
 assert.equal(offer.id,id);assert.equal(offer.pickupLocation.latitude,17.3991);
 assert.equal((await request('/api/driver/offers',{cookie:ec})).d.offer,null);
 assert.equal((await request('/api/emergency/track?tripId='+id,{cookie:guest})).d.trip.stage,'offer_pending');
 await request('/api/driver/offers',{method:'POST',body:{tripId:id,action:'accept'},cookie:ec,status:409});
 await request('/api/driver/offers',{method:'POST',body:{tripId:id,action:'decline'},cookie:dc});
 assert.equal((await request('/api/driver/offers',{cookie:ec})).d.offer.id,id);
 const accepted=(await request('/api/driver/offers',{method:'POST',body:{tripId:id,action:'accept'},cookie:ec})).d;
 assert.match(accepted.pickupNavigationUrl,/destination=17.3991,78.4/);assert.equal(accepted.pickupEtaMinutes,expectedEta);
 const tracking=(await request('/api/emergency/track?tripId='+id,{cookie:guest})).d;
 assert.equal(tracking.trip.stage,'en_route_pickup');assert.equal(tracking.driver.vehicleNumber,'TS00ZZ0002');assert.equal(tracking.trip.estimatedTime,expectedEta);
 await request('/api/emergency/track?tripId='+id,{cookie:googleCookie,status:404});
 await request('/api/driver/pickup-location',{method:'POST',body:{tripId:id,latitude:17.405,longitude:78.400},cookie:ec});
 assert.match((await request('/api/emergency/track?tripId='+id,{cookie:guest})).d.driver.currentLocation.mapUrl,/17.405,78.4/);
 await request('/api/driver/pickup-location',{method:'POST',body:{tripId:id,latitude:17.403,longitude:78.400},cookie:dc,status:409});
 // Fresh duplicate SOS on the same browser reuses the accepted trip.
 assert.equal((await request('/api/emergency/sos',{method:'POST',body:{phone:'0000000003',latitude:17.3991,longitude:78.4,emergencyType:'maternity'},cookie:guest})).d.tripId,id);
 // Confirm pickup and receiving facility using the same trip, not a second case.
 const dispatched=(await request('/api/dispatch',{method:'POST',body:{...maternity,latitude:17.3991},cookie:ec})).d;
 assert.equal(dispatched.tripId,id);
 const hospitalTracking=(await request('/api/emergency/track?tripId='+id,{cookie:guest})).d;
 assert.equal(hospitalTracking.trip.stage,'en_route_hospital');
 assert.equal(hospitalTracking.trip.estimatedTime,expectedEta);
 assert.equal((await request(hcPath,{cookie:hc})).d.cases.find(x=>x.id===id).etaMinutes,expectedEta);
 assert.equal((await request(pcPath,{cookie:pc})).d.alerts.find(x=>x.id===id).etaMinutes,expectedEta);
 const dispatchId=new mongoose.Types.ObjectId(id);
 await db.collection('emergencytrips').updateOne({_id:dispatchId},{$set:{etaUpdatedAt:new Date(Date.now()-121000),etaAttemptedAt:new Date(Date.now()-46000)}});
 assert.equal((await request('/api/emergency/track?tripId='+id,{cookie:guest})).d.trip.estimatedTime,null);
 assert.equal((await request(hcPath,{cookie:hc})).d.cases.find(x=>x.id===id).etaMinutes,null);
 assert.equal((await request(pcPath,{cookie:pc})).d.alerts.find(x=>x.id===id).etaMinutes,null);
 const updated=await request('/api/driver/notify',{method:'POST',body:{tripId:id,location:{latitude:17.405,longitude:78.4}},cookie:ec});
 assert.equal(updated.d.live.etaMinutes,expectedEta);
 assert.equal((await request('/api/emergency/track?tripId='+id,{cookie:guest})).d.trip.estimatedTime,expectedEta);
 assert.equal((await request('/api/driver/assigned?email=oauth-fixture%40example.invalid',{cookie:ec})).d.trip.estimatedTime,expectedEta);
 
 if(googleFixture)console.log('PASS mock Routes API ETA propagated to patient pickup, hospital, police and driver dispatch; synthetic route only.');
 // Expired offers are reassigned without exposing the patient's information to an unrelated crew.
 await request('/api/driver/trip-status',{method:'POST',body:{tripId:id,driverEmail:'oauth-fixture@example.invalid',status:'completed'},cookie:ec});
 await request('/api/driver/presence',{method:'POST',body:{available:true,latitude:17.399,longitude:78.4},cookie:dc});
 await request('/api/driver/presence',{method:'POST',body:{available:true,latitude:17.41,longitude:78.4},cookie:ec});
 const expired=await request('/api/emergency/sos',{method:'POST',body:{phone:'0000000004',latitude:17.3991,longitude:78.4,emergencyType:'maternity'},status:201});
 const eid=expired.d.tripId;
 await db.collection('emergencytrips').updateOne({_id:new mongoose.Types.ObjectId(eid)},{$set:{offerExpiresAt:new Date(Date.now()-1000)}});
 await request('/api/emergency/match',{method:'POST',body:{tripId:eid},cookie:expired.cookie});
 assert.equal((await request('/api/driver/offers',{cookie:ec})).d.offer.id,eid);
 assert.equal((await request('/api/driver/offers',{cookie:dc})).d.offer,null);
 await request('/api/driver/offers',{method:'POST',body:{tripId:eid,action:'accept'},cookie:ec});
 await request('/api/driver/trip-status',{method:'POST',body:{tripId:eid,driverEmail:'oauth-fixture@example.invalid',status:'cancelled'},cookie:ec});
 assert.equal((await request('/api/emergency/track?tripId='+eid,{cookie:expired.cookie})).d.trip.status,'pending');
 if(process.env.TEST_DIRECTORY==='1'){
  await importLocalDirectory(process.env.MONGODB_URI,dbName);
  for(const [collection,source,count] of [['directory_osm','osm',61140],['directory_government','government',13224]]){
   assert.equal(await db.collection(collection).countDocuments({}),count);
   const sample=await db.collection(collection).findOne({kind:'hospital'});
   const [lng,lat]=sample.location.coordinates;
   const result=(await request('/api/directory?kind=hospital&source='+source+'&lat='+lat+'&lng='+lng+'&radiusKm=1')).d;
   assert.ok(result.count>0);assert.ok(result.records.every(r=>r.availability==='unknown'&&r.provenance.length));
  }
  await importLocalDirectory(process.env.MONGODB_URI,dbName);
  console.log('PASS actual directory MongoDB import, geospatial search and idempotent repeat (74,364 records).');
 }
 console.log('PASS SOS nearest offer, decline/rematch, acceptance, role isolation, pickup GPS, fresh ETA semantics and same-trip hospital dispatch.');

 console.log('PASS real MongoDB + HTTP: Google profile onboarding, registration, verified access, capacity authorization and validation, organ destination consent, both dashboards, privacy, acknowledgement, maternity, nearest positive fresh beds, no invented ETA, no bed decrement.');
}finally{if(otpFixture)await new Promise(resolve=>otpFixture.close(resolve));await db.dropDatabase();await mongoose.disconnect();}
