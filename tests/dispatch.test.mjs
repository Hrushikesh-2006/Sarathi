import test from 'node:test';
import assert from 'node:assert/strict';
import { validLocation,km,specialtyMatches,messages,travelEstimate } from '../lib/dispatch.ts';
test('validate GPS and distance',()=>{assert.equal(validLocation(17.4,78.4),true);assert.equal(validLocation(100,78),false);assert.equal(validLocation('17',78),false);assert.equal(km(17,78,17,78),0)});
test('no specialty fallback',()=>{assert.equal(specialtyMatches('stroke',['Cardiology']),false);assert.equal(specialtyMatches('stroke',['Neurology']),true)});
test('queue privacy and unknown route ETA',()=>{const m=messages({tripId:'test',type:'stroke',priority:'critical',vehicle:'TEST',vehicleType:'BLS',driver:'Example Crew',destination:'Receiving facility',eta:null,lat:17,lng:78});assert.match(m.hospital,/stroke/);assert.match(m.hospital,/Unknown/);assert.doesNotMatch(m.police,/stroke|Example Crew|Patient Contact/);assert.match(m.police,/no signal control/);});
test('no route key means no fabricated estimate',async()=>{const old=process.env.GOOGLE_MAPS_SERVER_KEY;delete process.env.GOOGLE_MAPS_SERVER_KEY;try{assert.equal(await travelEstimate({lat:17,lng:78},{lat:18,lng:79}),null)}finally{if(old)process.env.GOOGLE_MAPS_SERVER_KEY=old}});
