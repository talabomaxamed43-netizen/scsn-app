import React, { useEffect, useState } from 'react';
import { Camera, Globe, QrCode, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatBytes, formatMoney } from '../lib/api.ts';
import { CustomerGalleryView } from './CustomerGalleryView.tsx';

interface PublicPlan {
  id: number;
  code: string;
  name: string;
  nameSo: string;
  billingModel: 'monthly' | 'per_event';
  priceCents: number;
  currency: string;
  storageLimitBytes: number;
  maxEvents: number | null;
  maxPhotosPerEvent: number | null;
  eventDurationDays: number | null;
  gracePeriodDays: number;
  description: string;
  descriptionSo: string;
}

interface LandingViewProps {
  initialQrToken?: string;
  initialEventCode?: string;
  forceGallery?: boolean;
}

export const LandingView: React.FC<LandingViewProps> = ({
  initialQrToken = '',
  initialEventCode = '',
  forceGallery = false,
}) => {
  const { t, lang, setLang, loginWithGoogle, authError } = useAuth();
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [billingTab, setBillingTab] = useState<'monthly' | 'per_event'>('monthly');
  const [showGalleryOnly, setShowGalleryOnly] = useState(forceGallery || Boolean(initialQrToken));
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    fetch('/api/plans/public')
      .then((r) => r.json())
      .then((d) => setPlans(d.plans || []))
      .catch(() => {});
  }, []);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await loginWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const filteredPlans = plans.filter((p) => p.billingModel === billingTab);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setShowGalleryOnly(false);
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {t('brandName')}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#overview"
              onClick={() => setShowGalleryOnly(false)}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'so' ? 'Guudmar' : 'Overview'}
            </a>
            <a
              href="#plans"
              onClick={() => setShowGalleryOnly(false)}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'so' ? 'Qorshayaasha' : 'Plans'}
            </a>
            <a
              href="#gallery"
              onClick={(e) => {
                e.preventDefault();
                setShowGalleryOnly(true);
              }}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'so' ? 'Albamka Martida' : 'Guest Gallery'}
            </a>
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'so' : 'en')}
              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'Somali (SO)' : 'English (EN)'}</span>
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleLogin}
              disabled={signingIn}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {signingIn ? t('signingIn') : t('signInGoogle')}
            </button>
          </div>
        </div>
      </header>

      {authError && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {authError}
          </div>
        </div>
      )}

      {showGalleryOnly ? (
        <CustomerGalleryView
          initialQrToken={initialQrToken}
          initialEventCode={initialEventCode}
          onBack={() => setShowGalleryOnly(false)}
        />
      ) : (
        <main>
          {/* Hero Section */}
          <section id="overview" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8">
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-3">
                    <span>snp-photo</span>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span>{t('brandSubtitle')}</span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 tracking-tight leading-[1.12] [text-wrap:balance]">
                    {t('heroTitle')}
                  </h1>
                  <p className="text-base text-slate-600 mt-4 leading-relaxed max-w-xl">
                    {t('heroDesc')}
                  </p>
                </div>

                <div className="mt-8 pt-6 border-t border-slate-100 space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleLogin}
                      disabled={signingIn}
                      className="px-5 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
                    >
                      {signingIn ? t('signingIn') : t('signInGoogle')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowGalleryOnly(true)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>{t('openGallery')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-4 pt-2 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{lang === 'so' ? 'Amni Gaar ah' : 'Tenant Isolated'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-slate-700 shrink-0" />
                      <span>{lang === 'so' ? 'Koodka Sawirka' : 'Manual Photo Codes'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-slate-700 shrink-0" />
                      <span>English & Somali</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-200 min-h-[340px]">
                <img
                  src="/src/assets/images/event_wedding_hero_1796393891273.jpg"
                  alt="SnapQR Event Photography Showcase"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-6">
                  <div className="text-white">
                    <div className="text-xs text-slate-200 font-mono">
                      WED-2026-014 · 342 QR Scans
                    </div>
                    <div className="text-lg font-semibold mt-1">
                      {lang === 'so'
                        ? 'Sawirrada munaasabadaha oo si degdeg ah loogu diro martida'
                        : 'Instant QR gallery delivery from studio upload to guest phone'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Pricing Section */}
          <section id="plans" className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">{t('pricingHeading')}</h2>
                <p className="text-sm text-slate-600 mt-1">
                  {lang === 'so'
                    ? 'Dooro kiro bille ah ama hal munaasabad oo leh EVC Plus, Zaad, Bank, ama Stripe.'
                    : 'Choose monthly studio rental or single-event passes with manual or webhook-verified billing.'}
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setBillingTab('monthly')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    billingTab === 'monthly'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('monthlyPlansLabel')}
                </button>
                <button
                  type="button"
                  onClick={() => setBillingTab('per_event')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    billingTab === 'per_event'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('perEventPlansLabel')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {filteredPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-semibold text-slate-900">
                        {lang === 'so' ? plan.nameSo : plan.name}
                      </h3>
                      <span className="font-mono text-xs text-slate-500">{plan.code}</span>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-3xl font-bold font-mono text-slate-900">
                        {formatMoney(plan.priceCents, plan.currency)}
                      </span>
                      <span className="text-xs text-slate-500">
                        {plan.billingModel === 'monthly'
                          ? lang === 'so'
                            ? '/ bishii'
                            : '/ month'
                          : lang === 'so'
                          ? `/ ${plan.eventDurationDays || 30} maalmood`
                          : `/ ${plan.eventDurationDays || 30} days`}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                      {lang === 'so' ? plan.descriptionSo : plan.description}
                    </p>

                    <dl className="mt-5 pt-4 border-t border-slate-100 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-slate-500">{lang === 'so' ? 'Kaydka' : 'Storage Quota'}</dt>
                        <dd className="font-mono font-medium text-slate-900">
                          {formatBytes(plan.storageLimitBytes)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">{lang === 'so' ? 'Munaasabadaha' : 'Event Limit'}</dt>
                        <dd className="font-mono font-medium text-slate-900">
                          {plan.maxEvents ? plan.maxEvents : lang === 'so' ? 'Aan xadidnayn' : 'Unlimited'}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">{lang === 'so' ? 'Muddada Naxariista' : 'Grace Period'}</dt>
                        <dd className="font-mono font-medium text-slate-900">
                          {plan.gracePeriodDays} {lang === 'so' ? 'maalmood' : 'days'}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <button
                    type="button"
                    onClick={handleLogin}
                    className="mt-6 w-full py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
                  >
                    {lang === 'so' ? 'Ku bilow Google' : 'Sign in to Subscribe'}
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Guest Private Gallery Lookup */}
          <section id="gallery" className="py-8 border-t border-slate-200 bg-white">
            <CustomerGalleryView initialQrToken={initialQrToken} initialEventCode={initialEventCode} />
          </section>
        </main>
      )}
    </div>
  );
};
