import Link from 'next/link';
import {Ambulance,Building2,Shield,MapPin,Phone,ArrowRight,Activity,HeartPulse,Radio} from 'lucide-react';
const roles=[{name:'Ambulance crew',text:'Confirm pickup, select a reported concern, coordinate a receiving facility and open navigation.',icon:Ambulance,href:'/driver-login',action:'Driver sign in'},{name:'Hospital receiving desk',text:'Review incoming requests, update receiving status and acknowledge handover.',icon:Building2,href:'/hospital-login',action:'Hospital sign in'},{name:'Traffic coordination',text:'Review authorized passage requests and acknowledge coordination.',icon:Shield,href:'/police-login',action:'Traffic sign in'}];
export default function Home(){return <main className="sarathi-home">
 <div className="home-inner">
  <section className="home-hero">
   <div><div className="home-kicker"><HeartPulse size={18}/> EMERGENCY COORDINATION</div><h1>Guiding heroes.<br/>Saving lives.</h1><p className="home-lead">Connect ambulance crews, receiving hospitals and traffic teams with a unified emergency coordination workspace.</p><div className="home-actions"><Link className="home-danger" href="/public-sos"><Activity size={20}/> Emergency SOS <ArrowRight size={18}/></Link><Link className="home-secondary" href="/directory"><MapPin size={18}/> Find facilities</Link></div><p className="home-footnote">In an emergency, call <a href="tel:112">112</a>. An online request is not a confirmed ambulance dispatch.</p></div>
   <div className="home-visual">
    <div className="home-visual-header"><span><Radio size={18}/> Response workflow</span><span className="home-chip">Coordination</span></div>
    <div className="home-step"><i><Activity size={21}/></i><div><strong>Emergency request</strong><p>Location and reported concern</p></div></div>
    <div className="home-connector"/>
    <div className="home-step"><i><Ambulance size={21}/></i><div><strong>Ambulance crew</strong><p>Pickup and receiving facility selection</p></div></div>
    <div className="home-connector"/>
    <div className="home-step"><i><Building2 size={21}/></i><div><strong>Hospital desk</strong><p>Pre-arrival request and acknowledgement</p></div></div>
    <div className="home-connector"/>
    <div className="home-step"><i><Shield size={21}/></i><div><strong>Traffic team</strong><p>Authorized passage coordination</p></div></div>
   </div>
  </section>
  <section className="home-workspaces"><h2>Choose your workspace</h2><div className="home-role-grid">{roles.map(r=><article className="home-role" key={r.name}><span className="home-role-icon"><r.icon size={27}/></span><h3>{r.name}</h3><p>{r.text}</p><Link href={r.href}>{r.action}<ArrowRight size={18}/></Link></article>)}</div></section>
  <section className="home-help"><div><h2>Need emergency help?</h2><p>Open SOS with your location or call the national emergency number directly.</p></div><a href="tel:112" className="home-secondary"><Phone size={18}/> Call 112</a></section>
 </div>
 </main>}
