'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Menu, X, LogOut } from 'lucide-react';
import { useState } from 'react';
import { AppLanguage, useI18n } from './LanguageProvider';

interface User {
  email: string;
  fullName: string;
  type: 'driver' | 'user';
}

export const Navbar = () => {
  const { language, setLanguage, t } = useI18n();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(() => {
    if (typeof window === 'undefined') return null;
    const storedUser = localStorage.getItem('currentUser');
    if (!storedUser) return null;
    try {
      return JSON.parse(storedUser) as User;
    } catch (err) {
      console.error('Error parsing user data:', err);
      return null;
    }
  });

  const handleLogout = async () => {
    await fetch("/api/auth/logout",{method:"POST"});
    localStorage.removeItem('currentUser');
    setUser(null);
    window.location.href = '/';
  };

  const languageOptions: { value: AppLanguage; label: string }[] = [
    { value: 'en', label: 'English' },
    { value: 'te', label: 'తెలుగు' },
    { value: 'hi', label: 'हिंदी' },
    { value: 'mr', label: 'मराठी' },
  ];

  return (
    <nav className="sticky top-0 z-50 bg-gradient-to-r from-gray-950 to-black border-b border-white/10 backdrop-blur-lg">
      <div className="w-full px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-14">
        <div className="flex items-center justify-between min-h-16 md:min-h-20 gap-2 sm:gap-4 py-2">
          <Link
            href="/"
            className="flex items-center gap-2 sm:gap-3 font-black text-white hover:text-orange-400 transition shrink-0 min-w-fit"
          >
            <div className="w-9 h-9 sm:w-11 sm:h-11 shrink-0 bg-white rounded-full flex items-center justify-center overflow-hidden">
              <Image src="/favicon.ico" alt="Sarathi logo" width={34} height={34} />
            </div>
            <div className="leading-none">
              <span className="block text-sm sm:text-xl font-black tracking-[0.16em] bg-gradient-to-r from-orange-300 via-red-400 to-amber-200 bg-clip-text text-transparent whitespace-nowrap">
                SARATHI
              </span>
              <span className="block mt-1 text-[9px] sm:text-[10px] font-semibold tracking-[0.24em] text-emerald-300/90 whitespace-nowrap">
                EMERGENCY
              </span>
            </div>
          </Link>

          <div className="hidden xl:flex items-center justify-center gap-3 2xl:gap-5 flex-1 min-w-0 pl-2 text-sm 2xl:text-base">
            <Link href="/" className="text-gray-300 hover:text-white transition font-semibold">{t('nav.home')}</Link>
            <Link href="/driver-login" className="text-gray-300 hover:text-white transition font-semibold">{t('nav.driver')}</Link>
            <Link href="/public-sos" className="text-gray-300 hover:text-white transition font-semibold">{t('nav.emergency')}</Link>
            <Link href="/hospital-login" className="text-gray-300 hover:text-white transition font-semibold">{t('nav.hospital')}</Link>
            <Link href="/police-login" className="text-gray-300 hover:text-white transition font-semibold">{t('nav.police')}</Link>
          </div>

          <div className="hidden xl:flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 px-2 py-2 bg-white/10 rounded-lg border border-white/20">
              <span className="hidden 2xl:block text-xs text-gray-300">{t('lang.label')}</span>
              <select
                value={language}
                onChange={(event) => setLanguage(event.target.value as AppLanguage)}
                className="bg-transparent text-white text-sm outline-none"
              >
                {languageOptions.map((option) => (
                  <option key={option.value} value={option.value} className="bg-slate-900">
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            {user ? (
              <>
                <div className="flex items-center gap-3 px-4 py-2 bg-white/10 rounded-lg border border-white/20">
                  <div className="flex flex-col">
                    <span className="text-xs text-gray-400">{t('nav.loggedIn')}</span>
                    <span className="text-white font-semibold truncate max-w-28">{user.fullName}</span>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="px-6 py-2 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white font-bold rounded-lg transition shadow-lg hover:shadow-red-500/50 flex items-center gap-2"
                >
                  <LogOut size={18} />
                  {t('nav.logout')}
                </button>
              </>
            ) : (
              <>
                <Link href="/public-sos" className="px-4 py-3 bg-red-700 hover:bg-red-800 text-white font-bold rounded-lg transition whitespace-nowrap">{t('nav.sos')}</Link>
              </>
            )}
          </div>

          <div className="xl:hidden flex items-center gap-2">
          <Link href="/public-sos" className="px-3 py-2.5 text-xs font-bold rounded-lg bg-red-700 text-white shrink-0" aria-label="Emergency SOS">SOS</Link>
          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="p-2 text-white hover:text-orange-400 transition" aria-label="Toggle menu" aria-expanded={mobileMenuOpen} aria-controls="mobile-nav">
            {mobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
          </button></div>
        </div>

        {mobileMenuOpen && (
          <div id="mobile-nav" onClick={e=>{if((e.target as HTMLElement).closest("a"))setMobileMenuOpen(false)}} className="xl:hidden max-h-[calc(100dvh-64px)] overflow-y-auto overscroll-contain pb-4 border-t border-white/10 animate-slide-down">
            <div className="px-6 py-3">
              <label className="text-xs text-gray-400">{t('lang.label')}</label>
              <select
                value={language}
                onChange={(event) => setLanguage(event.target.value as AppLanguage)}
                className="mt-2 w-full bg-slate-900 text-white rounded-lg px-3 py-2 border border-slate-700"
              >
                {languageOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <Link href="/" className="block px-6 py-3 text-gray-300 hover:text-white hover:bg-white/5 rounded-lg font-semibold transition">{t('nav.home')}</Link>
            <Link href="/driver-login" className="block px-6 py-3 text-gray-300 hover:text-white hover:bg-white/5 rounded-lg font-semibold transition">{t('nav.driver')}</Link>
            <Link href="/public-sos" className="block px-6 py-3 text-gray-300 hover:text-white hover:bg-white/5 rounded-lg font-semibold transition">{t('nav.emergency')}</Link>
            <Link href="/hospital-login" className="block px-6 py-3 text-gray-300 hover:text-white hover:bg-white/5 rounded-lg font-semibold transition">{t('nav.hospital')}</Link>
            <Link href="/police-login" className="block px-6 py-3 text-gray-300 hover:text-white hover:bg-white/5 rounded-lg font-semibold transition">{t('nav.police')}</Link>
            <div className="px-6 py-3 space-y-2 border-t border-white/10 mt-3 pt-3">
              {user ? (
                <>
                  <div className="px-6 py-3 bg-white/10 rounded-lg border border-white/20">
                    <span className="text-xs text-gray-400">{t('nav.loggedIn')}</span>
                    <p className="text-white font-semibold break-words">{user.fullName}</p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-full px-6 py-3 bg-red-600 hover:bg-red-700 rounded-lg font-bold text-white transition flex items-center justify-center gap-2"
                  >
                    <LogOut size={18} />
                    {t('nav.logout')}
                  </button>
                </>
              ) : (
                <>
                  <Link href="/driver-login" className="block px-6 py-3 bg-orange-600 hover:bg-orange-700 rounded-lg font-bold text-center text-white transition">{t('nav.driverLogin')}</Link>
                  <Link href="/public-sos" className="block px-6 py-3 bg-red-600 hover:bg-red-700 rounded-lg font-bold text-center text-white transition">{t('nav.sos')}</Link>
                  <Link href="/hospital-login" className="block px-6 py-3 bg-emerald-600 hover:bg-emerald-700 rounded-lg font-bold text-center text-white transition">{t('nav.hospitalLogin')}</Link>
                  <Link href="/police-login" className="block px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg font-bold text-center text-white transition">{t('nav.policeLogin')}</Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
