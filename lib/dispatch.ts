export const EMERGENCIES = ['medical','heart_attack','stroke','accident','trauma','burn','pediatric','maternity','organ_transport'] as const;
export const PRIORITIES = ['critical','urgent','routine','unknown'] as const;
export const VEHICLES = ['BLS','ALS','Patient transport','Neonatal','Other'] as const;
export const SPECIALTIES:Record<string,string[]>={heart_attack:['cardio','cardiac'],stroke:['neuro','stroke'],accident:['trauma'],trauma:['trauma'],burn:['burn'],pediatric:['pediatric','paediatric','children'],maternity:['obstetric','maternity','labour','labor and delivery'],organ_transport:['transplant'],medical:['emergency']};
export function validLocation(lat:unknown,lng:unknown):lat is number {return typeof lat==='number'&&typeof lng==='number'&&Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=-90&&lat<=90&&lng>=-180&&lng<=180;}
export function km(a:number,b:number,c:number,d:number){const r=Math.PI/180;const h=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.min(1,h)));}
export function specialtyMatches(type:string,values:string[]){return (SPECIALTIES[type]||[]).some(k=>values.some(s=>s.toLowerCase().includes(k)));}
export function effectivePriority(kind:string, reported:string){return kind==='organ_transport'?'critical':reported;}
export function priorityRank(p:string|undefined){return p==='critical'?0:p==='urgent'?1:p==='unknown'||!p?2:3;}
export function validCapacity(total:unknown,available:unknown){return typeof total==='number'&&typeof available==='number'&&Number.isSafeInteger(total)&&Number.isSafeInteger(available)&&total>=0&&available>=0&&available<=total&&total<=100000;}
export function priorityText(p:string){return p==='critical'?'Immediate review requested':p==='urgent'?'Prompt review requested':p==='routine'?'Coordinate handover':'Priority not assessed — review requested';}
export function messages(input:{tripId:string;type:string;priority:string;vehicle:string;vehicleType:string;driver:string;destination:string;eta:number|null;lat:number;lng:number}){
 const {tripId,type,priority,vehicle,vehicleType,driver,destination,eta,lat,lng}=input;
 const common=['Case '+tripId,'Vehicle: '+vehicle+' ('+vehicleType+')','Destination: '+destination,'ETA: '+(eta===null?'Unknown — check navigation':eta+' min (traffic-aware estimate)'),'Ambulance position: https://www.google.com/maps?q='+lat+','+lng];
 return {hospital:['AMBULANCE PRE-ARRIVAL REQUEST','Request: '+(type==='organ_transport'?'Authorized organ transport':type==='maternity'?'Maternity / labour concern':type),'Coordination priority: '+priority.toUpperCase()+' — '+priorityText(priority),'Crew: '+driver,...common,'Please acknowledge and confirm ability to receive. No bed or clinical status assumed.'].join('\n'),police:['EMERGENCY VEHICLE PASSAGE REQUEST',...common,'Coordination urgency: '+priority.toUpperCase(),'Review jurisdiction and safe passage. Acknowledge only if authorized; no signal control or clearance is assumed.'].join('\n')};
}
export async function travelEstimate(origin:{lat:number;lng:number},destination:{lat:number;lng:number}):Promise<{eta:number;distanceKm:number}|null>{
 const k=process.env.GOOGLE_MAPS_SERVER_KEY;if(!k)return null;
 try{
  const response=await fetch('https://routes.googleapis.com/directions/v2:computeRoutes',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':k,'X-Goog-FieldMask':'routes.duration,routes.distanceMeters'},body:JSON.stringify({origin:{location:{latLng:{latitude:origin.lat,longitude:origin.lng}}},destination:{location:{latLng:{latitude:destination.lat,longitude:destination.lng}}},travelMode:'DRIVE',routingPreference:'TRAFFIC_AWARE'}),signal:AbortSignal.timeout(6000),cache:'no-store'});
  if(!response.ok)return null;const route=(await response.json()).routes?.[0];const seconds=Number(String(route?.duration||'').replace(/s$/,''));
  return Number.isFinite(seconds)&&seconds>0&&Number.isFinite(route?.distanceMeters)?{eta:Math.ceil(seconds/60),distanceKm:route.distanceMeters/1000}:null;
 }catch{return null;}
}

// Haversine is the straight-line distance; never treat it as road distance or ETA.
export type ReceivingFacility={latitude:number;longitude:number;specialties?:string[];dispatchEnabled?:boolean;isEmergencyAvailable?:boolean;capacityUpdatedAt?:Date|string|null;bedCountUpdatedAt?:Date|string|null;bedsAvailable?:number;totalBeds?:number};
export function freshTimestamp(value:Date|string|null|undefined,now=Date.now()){
 const t=value?new Date(value).getTime():NaN;return Number.isFinite(t)&&t<=now&&now-t<=30*60*1000;
}
export function rankFacilities<T extends ReceivingFacility>(facilities:T[],kind:string,lat:number,lng:number,now=Date.now()){
 if(!validLocation(lat,lng))return [];
 return facilities.filter(h=>h.dispatchEnabled===true&&h.isEmergencyAvailable===true&&freshTimestamp(h.capacityUpdatedAt,now)&&validLocation(h.latitude,h.longitude)&&specialtyMatches(kind,h.specialties||[])&&(kind==='organ_transport'||(freshTimestamp(h.bedCountUpdatedAt,now)&&validCapacity(h.totalBeds,h.bedsAvailable)&&(h.bedsAvailable??0)>0))).map(h=>({h,d:km(lat,lng,h.latitude,h.longitude)})).filter(x=>x.d<=100).sort((a,b)=>a.d-b.d);
}
