'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, AlertCircle, Search } from 'lucide-react';
import { useI18n } from '@/components/shared/LanguageProvider';

type HospitalOption = {
  _id: string;
  name: string;
  phone: string;
  address: string;
  city?: string;
  zone?: string;
};

export default function HospitalLoginPage() {
  const { t } = useI18n();
  const [hospitals, setHospitals] = useState<HospitalOption[]>([]);
  const [hospitalId, setHospitalId] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingHospitals, setLoadingHospitals] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadHospitals() {
      setLoadingHospitals(true);
      try {
        const response = await fetch('/api/hospitals?purpose=login');
        const data = await response.json();
        if (response.ok && data?.hospitals) {
          setHospitals(data.hospitals);

        } else {
          setError('Hospital directory unavailable. Please retry.');
        }
      } catch {
        setError('Failed to load hospitals.');
      } finally {
        setLoadingHospitals(false);
      }
    }
    loadHospitals();
  }, []);

  const selectedHospital = hospitals.find((item) => item._id === hospitalId);
  const filteredHospitals = hospitals.filter((item) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      String(item.address ?? '').toLowerCase().includes(q) ||
      String(item.phone).toLowerCase().includes(q) ||
      String(item.city ?? '').toLowerCase().includes(q) ||
      String(item.zone ?? '').toLowerCase().includes(q)
    );
  });

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    if (!hospitalId || !password) { setError('Select your institution and enter its access password.'); return; }
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/auth/hospital-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hospitalId, password }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Hospital login failed.');
      }

      localStorage.setItem(
        'currentHospital',
        JSON.stringify({
          ...data.hospital,
          type: 'hospital',
        })
      );
      window.location.href = '/hospital/dashboard';
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Hospital login failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ops-shell min-h-screen flex items-center justify-center p-4">
      <div className="ops-panel w-full max-w-lg">
        <div className="text-center mb-8">
          <div className="inline-flex w-14 h-14 rounded-full bg-emerald-600 items-center justify-center mb-3">
            <Building2 color="white" />
          </div>
          <h1 className="text-3xl font-black text-white">{t('hospitalLogin.title')}</h1>
          <p className="ops-muted">{t('hospitalLogin.subtitle')}</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-500/20 border border-red-500 rounded-lg flex gap-2">
            <AlertCircle size={18} className="text-red-300 mt-0.5" />
            <p className="text-red-200 text-sm">{error}</p>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-white text-sm font-semibold mb-2">{t('hospitalLogin.hospital')}</label>
            <div className="relative mb-2">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder={t('hospitalLogin.search')}
                className="ops-input" style={{paddingLeft:40}}
              />
            </div>
            <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg bg-white">
              {loadingHospitals && <p className="p-3 text-slate-300 text-sm">Loading hospitals...</p>}
              {!loadingHospitals && filteredHospitals.length === 0 && (
                <p className="p-3 text-slate-400 text-sm">{hospitals.length ? "No hospitals match your search." : "No verified institutions have been enabled. Contact SARATHI administration."}</p>
              )}
              {!loadingHospitals &&
                filteredHospitals.map((hospital) => (
                  <button
                    key={hospital._id}
                    type="button"
                    aria-pressed={hospitalId === hospital._id}
                    onClick={() => {
                      setHospitalId(hospital._id);

                    }}
                    className={`w-full text-left px-3 py-2 border-b border-slate-100 last:border-b-0 hover:bg-teal-50 ${
                      hospitalId === hospital._id ? 'bg-teal-100' : ''
                    }`}
                  >
                    <p className="text-white text-sm font-semibold">{hospital.name}</p>
                    <p className="text-slate-400 text-xs">{hospital.address}</p>
                  </button>
                ))}
            </div>
          </div>

          {selectedHospital && (
            <div className="text-xs text-slate-700 bg-teal-50 border border-teal-200 rounded-lg p-3">
              <p>{selectedHospital.address}</p>
              <p>Public contact: {selectedHospital.phone}</p>
            </div>
          )}

          <div>
            <label htmlFor="hospital-password" className="block text-white text-sm font-semibold mb-2">Institution access password</label>
            <input
              id="hospital-password" type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Institution password"
              className="ops-input"
              autoComplete="current-password" required
            />
          </div>

          <button
            type="submit"
            disabled={loading || loadingHospitals || !hospitalId || !password}
            className="ops-primary w-full"
          >
            {loading ? 'Signing in...' : t('hospitalLogin.login')}
          </button>
        </form>

        <div className="text-center mt-6">
          <Link href="/" className="text-emerald-300 hover:ops-muted text-sm">
            {t('common.backHome')}
          </Link>
        </div>
      </div>
    </div>
  );
}
