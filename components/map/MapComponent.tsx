'use client';
import {useState,useEffect,useRef} from 'react';
import {GoogleMap,MarkerF,TrafficLayer,useJsApiLoader} from '@react-google-maps/api';
import {MapPin} from 'lucide-react';
type Point={lat:number;lng:number};
function MapView({center,apiKey}:{center:Point;apiKey:string}){
 const {isLoaded,loadError}=useJsApiLoader({id:'sarathi-google-maps',googleMapsApiKey:apiKey});
 const [authError,setAuthError]=useState(false);
 const map=useRef<google.maps.Map|null>(null);
 useEffect(()=>{
  const w=window as Window & {gm_authFailure?:()=>void};
  const previous=w.gm_authFailure;
  w.gm_authFailure=()=>{setAuthError(true);previous?.();};
  return ()=>{w.gm_authFailure=previous;};
 },[]);
 useEffect(()=>{map.current?.panTo(center)},[center.lat,center.lng]); // GPS updates, not a fabricated route
 if(loadError||authError)return <p role="alert" className="ops-muted text-sm">Google map unavailable. Use the location link instead.</p>;
 if(!isLoaded)return <p role="status" className="ops-muted text-sm">Loading Google Maps…</p>;
 return <GoogleMap mapContainerStyle={{width:'100%',height:'260px',borderRadius:'12px'}} center={center} zoom={15} options={{streetViewControl:false,mapTypeControl:false,fullscreenControl:false}} onLoad={m=>{map.current=m}} onUnmount={()=>{map.current=null}}><MarkerF position={center} title="Latest ambulance GPS"/><TrafficLayer/></GoogleMap>;
}
export function MapComponent({center,updatedAt}:{center:Point;updatedAt:string}){
 const [show,setShow]=useState(false);
 const apiKey=process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
 if(!apiKey||!Number.isFinite(center.lat)||!Number.isFinite(center.lng)||Math.abs(center.lat)>90||Math.abs(center.lng)>180)return null;
 return <div className="rounded-xl border border-slate-300 p-3 space-y-2">
 <button type="button" className="ops-secondary" aria-expanded={show} onClick={()=>setShow(v=>!v)}><MapPin size={16}/>{show?'Hide map':'Show latest ambulance on Google Maps'}</button>
 <p className="ops-muted text-xs">Last reported GPS: {new Date(updatedAt).toLocaleTimeString()}. Opening the map shares this position with Google.</p>
 {show&&<MapView center={center} apiKey={apiKey}/>}
 </div>;
}
