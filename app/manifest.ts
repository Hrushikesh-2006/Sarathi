import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {name:"SARATHI — Guiding Heroes. Saving Lives.",short_name:"SARATHI",description:"Emergency coordination for ambulance crews, hospitals, traffic teams and the public.",id:"/",start_url:"/",scope:"/",display:"standalone",background_color:"#f3f7f7",theme_color:"#087f83",icons:[{src:"/sarathi-192.png",sizes:"192x192",type:"image/png",purpose:"any"},{src:"/sarathi-512.png",sizes:"512x512",type:"image/png",purpose:"maskable"}],shortcuts:[{name:"Emergency SOS",short_name:"SOS",url:"/public-sos?quick=1",icons:[{src:"/sarathi-192.png",sizes:"192x192",type:"image/png"}]},{name:"Driver dashboard",short_name:"Driver",url:"/driver/dashboard"}]};
}
