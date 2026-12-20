'use client';
import GoogleSignIn from '@/components/shared/GoogleSignIn';
import {MapComponent} from '@/components/map/MapComponent';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BellRing, Loader2, MapPin, Phone } from 'lucide-react';
import { useLocation } from '@/hooks/useLocation';
import { useI18n } from '@/components/shared/LanguageProvider';

type SosResponse = {
  success: boolean;
  tripId: string;
  status: string;
  etaMinutes: number | null;
  message?: string;
  hospital?: {
    name: string;
    distanceKm: number;
    phone: string;
    mapUrl?: string;
  } | null;
  policeStation?: {
    name: string;
    distanceKm: number;
    phone: string;
    mapUrl?: string;
  } | null;
  driver?: {
    id?: string;
    fullName: string;
    phone: string;
    vehicleNumber: string;
  } | null;
};

type TrackResponse = {
  success: boolean;
  message: string;
  trip: {
    id: string;
    status: string;
    emergencyType: string;
    estimatedTime?: number|null;
    stage?:string;
    etaKind?:string|null;
    etaUpdatedAt?:string|null;
    hospitalName?: string;
    policeStationName?: string;
    pickupMapUrl?: string;
    hospitalMapUrl?: string;
  };
  driver?: {
    fullName: string;
    phone: string;
    vehicleNumber: string;
    currentLocation?: {
      mapUrl: string;
      latitude: number;
      longitude: number;
      updatedAt: string;
    } | null;
  } | null;
};

const DEFAULT_PHONE_KEY = 'sarathi_phone';
const AUTH_KEY = 'sarathi_auth_state';

export default function PublicSosPage() {
  const { t } = useI18n();
  const { location, error: locationError, isLoading: locationLoading } = useLocation();
  const [phone, setPhone] = useState('');
  const [concern,setConcern]=useState('medical');
  const [canLinkGoogle,setCanLinkGoogle]=useState(false);
  useEffect(()=>{fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>setCanLinkGoogle(d?.role==='user')).catch(()=>{});},[]);
  const [loading, setLoading] = useState(false);
  const [trackLoading, setTrackLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [result, setResult] = useState<SosResponse | null>(null);
  const [trackPhone, setTrackPhone] = useState('');
  const [trackResult, setTrackResult] = useState<TrackResponse | null>(null);
  const [quickActionEnabled, setQuickActionEnabled] = useState(false);
  const [quickActionError, setQuickActionError] = useState<string | null>(null);

  useEffect(() => {
    const savedPhone = localStorage.getItem(DEFAULT_PHONE_KEY);
    if (savedPhone) {
      setPhone(savedPhone);
      setTrackPhone(savedPhone);
    }
  }, []);

  useEffect(() => {
    const activeTripId = result?.tripId ?? trackResult?.trip.id;
    if (!activeTripId) return;

    const interval = setInterval(async () => {
      try {
        await fetch("/api/emergency/match",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tripId:activeTripId})});
        const response = await fetch(`/api/emergency/track?tripId=${activeTripId}`,{cache:"no-store"});
        const data = (await response.json()) as TrackResponse | { error?: string };
        if (response.ok && 'success' in data && data.success) {
          setTrackResult(data);
          setTrackError(null);
        } else { setTrackError('Tracking unavailable. Last displayed information may be stale.'); }
      } catch {
        setTrackError("Tracking connection lost. Last displayed info may be stale. Call 112 for immediate help.");
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [result?.tripId, trackResult?.trip.id]);

  const canSend = useMemo(
    () => /^\d{10}$/.test(phone.replace(/\D/g,"").replace(/^91(?=\d{10}$)/,"")) && Boolean(location) && !loading,
    [phone, location, loading]
  );

  async function enableQuickSosAction() {
    setQuickActionError(null);

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setQuickActionError('Notifications are not supported on this browser.');
      return;
    }

    if (!('serviceWorker' in navigator)) {
      setQuickActionError('Service worker is not available on this browser.');
      return;
    }

    try {
      const permission =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();

      if (permission !== 'granted') {
        setQuickActionError('Notification permission is required for quick SOS actions.');
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification('SARATHI Quick SOS', {
        body: 'Tap this notification to open SOS. It does not automatically dispatch help.',
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        requireInteraction: true,
        data: { url: '/public-sos?quick=1' },
        actions: [
          { action: 'open-sos', title: 'Open SOS' },
          { action: 'call-help', title: 'Open Call Help' },
        ],
      } as NotificationOptions);

      setQuickActionEnabled(true);
    } catch {
      setQuickActionError('Failed to enable quick SOS action.');
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setResult(null);

    if (!location) {
      setError('Location is required. Please enable GPS.');
      return;
    }

    const normalizedPhone = phone.replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'');
    if (!/^\d{10}$/.test(normalizedPhone)) {
      setError('Enter a valid phone number.');
      return;
    }

    setLoading(true);
    localStorage.setItem(DEFAULT_PHONE_KEY, normalizedPhone);

    try {
      const response = await fetch('/api/emergency/sos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: normalizedPhone,
          latitude: location.latitude,
          longitude: location.longitude,
          emergencyType: concern,
        }),
      });

      const data = (await response.json()) as SosResponse | { error?: string };
      if (!response.ok || !('success' in data && data.success)) {
        const message = 'error' in data && data.error ? data.error : 'Failed to send SOS.';
        throw new Error(message);
      }

      localStorage.setItem(
        AUTH_KEY,
        JSON.stringify({
          phone: normalizedPhone,
          isLoggedIn: true,
          lastTripId: data.tripId,
          loggedInAt: Date.now(),
        })
      );

      setResult(data);
      setTrackResult(null);
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'Failed to send SOS.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function handleTrackExistingSos(event: FormEvent) {
    event.preventDefault();
    setTrackError(null);
    setTrackLoading(true);
    try {
      
      // Tracking is authorized by the signed session, not phone number.

      const response = await fetch('/api/emergency/track');
      const data = (await response.json()) as TrackResponse | { error?: string };
      if (!response.ok || !('success' in data && data.success)) {
        const message = 'error' in data && data.error ? data.error : 'Failed to track SOS.';
        throw new Error(message);
      }

      setTrackResult(data);
    } catch (trackingError) {
      const message = trackingError instanceof Error ? trackingError.message : 'Failed to track SOS.';
      setTrackError(message);
    } finally {
      setTrackLoading(false);
    }
  }

  return (
    <div className="ops-shell min-h-screen px-4 py-10">
      <div className="max-w-xl mx-auto">
        <div className="rounded-2xl border border-red-500/30 bg-slate-900/70 p-6 md:p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-12 w-12 rounded-xl bg-red-600 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-black">{t('sos.title')}</h1>
              <p className="text-sm text-slate-300">{t('sos.subtitle')}</p>
            </div>
          </div>

          {canLinkGoogle&&<GoogleSignIn role="user" link/>}
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block">
              <span className="text-sm text-slate-300">{t('sos.phone')}</span>
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-3">
                <Phone className="h-4 w-4 text-slate-400" />
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className="w-full bg-transparent outline-none text-base"
                />
              </div>
            </label>

            <label className="block text-sm">Reported emergency<select className="ops-input" value={concern} onChange={e=>setConcern(e.target.value)}><option value="medical">General medical</option><option value="maternity">Maternity / labour pains</option><option value="heart_attack">Cardiac concern</option><option value="stroke">Stroke concern</option><option value="trauma">Trauma / accident</option><option value="burn">Burn injury</option><option value="pediatric">Pediatric emergency</option></select></label>
            <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-300 flex items-center gap-2">
              <MapPin className="h-4 w-4" />
              {locationLoading && 'Detecting live location...'}
              {!locationLoading && location && `Live location active (${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)})`}
              {!locationLoading && !location && 'Location unavailable'}
            </div>

            <button
              type="submit"
              disabled={!canSend}
              className="w-full rounded-xl bg-red-600 hover:bg-red-500 disabled:bg-slate-700 disabled:text-slate-300 transition-colors py-4 text-lg font-bold"
            >
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  {t('sos.sending')}
                </span>
              ) : (
                t('sos.send')
              )}
            </button>
          </form>

          <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-900/10 p-3">
            <button
              type="button"
              onClick={enableQuickSosAction}
              className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2.5 transition-colors inline-flex items-center justify-center gap-2"
            >
              <BellRing className="h-4 w-4" />
              {quickActionEnabled ? 'SOS notification created' : 'Enable Notification SOS shortcut'}
            </button>
            <p className="mt-2 text-xs text-amber-900">
              Best support is on Android Chrome after installing as app (PWA).
            </p>
            {quickActionError && (
              <p className="mt-2 text-xs text-red-200">{quickActionError}</p>
            )}
          </div>

          {(error || locationError) && (
            <div className="mt-4 rounded-lg border border-red-600/50 bg-red-950/30 px-3 py-2 text-sm text-red-200">
              {error ?? locationError}
            </div>
          )}

          {result && !trackResult && (
            <div className="mt-4 rounded-lg border border-emerald-600/50 bg-emerald-950/20 p-4 text-sm space-y-2">
              <p className="font-semibold text-emerald-300">Request recorded — dispatch is not confirmed. For a real emergency call 112.</p>
              <p>Trip ID: {result.tripId}</p>
              <p>Status: {result.status}</p>
              <p>ETA: {result.etaMinutes===null?"Not available":result.etaMinutes+" min"}</p>
              {result.driver && <p>Driver: {result.driver.fullName} ({result.driver.phone})</p>}
              {result.hospital && <p>Hospital: {result.hospital.name}</p>}
              {result.policeStation && <p>Police: {result.policeStation.name}</p>}
              {result.hospital?.mapUrl && (
                <a href={result.hospital.mapUrl} target="_blank" rel="noreferrer" className="inline-block text-emerald-300 underline">
                  Open Hospital Location
                </a>
              )}
            </div>
          )}

          <div className="mt-6 border-t border-slate-700 pt-6">
            <h2 className="text-lg font-bold mb-2">{t('sos.trackTitle')}</h2>
            <form onSubmit={handleTrackExistingSos} className="space-y-3">
              
              <button
                type="submit"
                disabled={trackLoading}
                className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 transition-colors py-3 text-base font-bold"
              >
                {trackLoading ? t('sos.tracking') : t('sos.track')}
              </button>
            </form>

            {trackError && (
              <div className="mt-3 rounded-lg border border-red-600/50 bg-red-950/30 px-3 py-2 text-sm text-red-200">
                {trackError}
              </div>
            )}

            {trackResult && (
              <div className="mt-3 rounded-lg border border-blue-600/50 bg-blue-950/20 p-4 text-sm space-y-2">
                <p className="font-semibold text-blue-300">Track this browser’s SOS</p>
                <p>Status: {(trackResult.trip.stage||trackResult.trip.status).replaceAll("_"," ")}</p>
                <p>Update: {trackResult.message}</p>
                <p className="text-lg font-bold">{trackResult.trip.etaKind==='pickup'?'Ambulance arrival ETA':'Estimated arrival'}: {trackResult.trip.estimatedTime==null?'Not available':trackResult.trip.estimatedTime+' min'}</p>
                <p className="ops-muted text-xs">{trackResult.trip.etaUpdatedAt?'Last ETA update: '+new Date(trackResult.trip.etaUpdatedAt).toLocaleTimeString():'Awaiting a verified road estimate'}</p>
                {trackResult.driver && <p>Driver: {trackResult.driver.fullName} · {trackResult.driver.vehicleNumber} · <a href={"tel:"+trackResult.driver.phone}>Call crew</a></p>}
                {trackResult.trip.hospitalName && <p>Hospital: {trackResult.trip.hospitalName}</p>}
                {trackResult.trip.pickupMapUrl && (
                  <a
                    href={trackResult.trip.pickupMapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-blue-300 underline"
                  >
                    Open Pickup Location Map
                  </a>
                )}
                {trackResult.trip.hospitalMapUrl && (
                  <a
                    href={trackResult.trip.hospitalMapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-blue-300 underline ml-4"
                  >
                    Open Hospital Location
                  </a>
                )}
                {trackResult.driver?.currentLocation && <MapComponent center={{lat:trackResult.driver.currentLocation.latitude,lng:trackResult.driver.currentLocation.longitude}} updatedAt={trackResult.driver.currentLocation.updatedAt} />}
                {trackResult.driver?.currentLocation?.mapUrl && (
                  <a
                    href={trackResult.driver.currentLocation.mapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-blue-300 underline ml-4"
                  >
                    Open latest ambulance location
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
