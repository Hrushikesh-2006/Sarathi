// Isolated test process only. Intercepts exactly the Google endpoints used by SARATHI.
// Never set real credentials for this fixture or enable it on a real database.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
assert.equal(process.env.TEST_GOOGLE_FIXTURE,'1');
assert.match(process.env.MONGODB_DB_NAME||'',/^sarathi_test_/);
assert.match(process.env.SARATHI_APP_URL||'',/^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(process.env.GOOGLE_OAUTH_CLIENT_ID,'fixture-only-oauth-client');
assert.equal(process.env.GOOGLE_OAUTH_CLIENT_SECRET,'fixture-only-not-a-real-secret');
assert.equal(process.env.GOOGLE_MAPS_SERVER_KEY,'fixture-only-routes-key');
const original=globalThis.fetch;
globalThis.fetch=async (input,options={})=>{
 const url=typeof input==='string'?input:input instanceof URL?input.href:input.url;
 if(url==='https://oauth2.googleapis.com/token'){
  const p=new URLSearchParams(options.body);
  assert.equal(p.get('client_id'),process.env.GOOGLE_OAUTH_CLIENT_ID);
  assert.equal(p.get('client_secret'),process.env.GOOGLE_OAUTH_CLIENT_SECRET);
  assert.equal(p.get('grant_type'),'authorization_code');
  assert.equal(p.get('redirect_uri'),process.env.SARATHI_APP_URL+'/api/auth/google/callback');
  const [identity,challenge]=p.get('code').split('.');
  assert.equal(createHash('sha256').update(p.get('code_verifier')).digest('base64url'),challenge);
  if(identity==='rejected')return Response.json({error:'invalid_grant'},{status:400});
  return Response.json({access_token:'fixture-token-'+identity});
 }
 if(url==='https://openidconnect.googleapis.com/v1/userinfo'){
  const token=new Headers(options.headers).get('authorization');
  assert.match(token,/^Bearer fixture-token-(driver|user|unverified)$/);
  const role=token.split('-').at(-1);
  return Response.json({sub:'synthetic-google-'+role,email:role==='driver'?'oauth-fixture@example.invalid':role+'-google@example.invalid',email_verified:role!=='unverified',name:'TEST ONLY Google '+role});
 }
 if(url==='https://routes.googleapis.com/directions/v2:computeRoutes'){
  const headers=new Headers(options.headers),body=JSON.parse(options.body);
  assert.equal(headers.get('x-goog-api-key'),process.env.GOOGLE_MAPS_SERVER_KEY);
  assert.equal(headers.get('x-goog-fieldmask'),'routes.duration,routes.distanceMeters');
  assert.equal(body.travelMode,'DRIVE');assert.equal(body.routingPreference,'TRAFFIC_AWARE');
  for(const p of [body.origin,body.destination]){assert.equal(typeof p.location.latLng.latitude,'number');assert.equal(typeof p.location.latLng.longitude,'number');}
  return Response.json({routes:[{duration:'420s',distanceMeters:3000}]});
 }
 return original(input,options);
};
