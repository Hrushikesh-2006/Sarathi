// Explicit live provider smoke check. One traffic-aware Routes request (may incur billing).
// Uses public landmark coordinates, never patient, crew or facility records.
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
require('@next/env').loadEnvConfig(process.cwd(),true);
const key=process.env.GOOGLE_MAPS_SERVER_KEY;
const browser=process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
const client=process.env.GOOGLE_OAUTH_CLIENT_ID;
const secret=process.env.GOOGLE_OAUTH_CLIENT_SECRET;
const app=process.env.SARATHI_APP_URL||'http://localhost:3000';
console.log('Browser Maps key:',browser?'configured (validate by opening an authorized map)':'missing');
console.log('OAuth configuration:',client&&secret?'present (interactive Google login required)':'missing');
console.log('OAuth authorized redirect URI:',new URL('/api/auth/google/callback',app).href);
if(!key){console.error('Routes API server key missing.');process.exitCode=1;}
else{
 try{
  const response=await fetch('https://routes.googleapis.com/directions/v2:computeRoutes',{
   method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':key,'X-Goog-FieldMask':'routes.duration,routes.distanceMeters'},
   body:JSON.stringify({origin:{location:{latLng:{latitude:28.6129,longitude:77.2295}}},destination:{location:{latLng:{latitude:28.6328,longitude:77.2197}}},travelMode:'DRIVE',routingPreference:'TRAFFIC_AWARE'}),
   signal:AbortSignal.timeout(15000),
  });
  if(!response.ok){console.error('Routes API rejected the request: HTTP '+response.status+'. Check enabled API, billing and key restrictions.');process.exitCode=1;}
  else{
   const route=(await response.json()).routes?.[0];
   if(!route||!/^\d+(\.\d+)?s$/.test(route.duration)||!Number.isFinite(route.distanceMeters)){console.error('Routes API returned no usable route.');process.exitCode=1;}
   else console.log('LIVE ROUTES PASS: valid road distance and traffic-aware duration returned for public test coordinates.');
  }
 }catch(e){console.error('Routes API could not be reached ('+(e?.name||'Error')+'). No credentials printed.');process.exitCode=1;}
}
if(!browser||!client||!secret)process.exitCode=1;
