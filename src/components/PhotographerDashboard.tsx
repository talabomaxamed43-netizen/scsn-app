import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Plus,
  QrCode,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch, formatBytes, formatDate, formatMoney } from '../lib/api.ts';
import { StatusBadge } from './StatusBadge.tsx';
import { CustomerGalleryView } from './CustomerGalleryView.tsx';

export type PhotographerSection =
  | 'dashboard'
  | 'billing'
  | 'events'
  | 'participants'
  | 'photos'
  | 'galleries'
  | 'support';

interface PhotographerDashboardProps {
  section: PhotographerSection;
  onNavigateSection: (sec: PhotographerSection) => void;
}

export const PhotographerDashboard: React.FC<PhotographerDashboardProps> = ({
  section,
  onNavigateSection,
}) => {
  const { selectedTenantId, t, lang, refreshProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);
  const [billing, setBilling] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [participants, setParticipants] = useState<any[]>([]);
  const [photos, setPhotos] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);

  // Event & QR modal
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const [eventForm, setEventForm] = useState({
    title: '',
    eventType: 'wedding',
    location: '',
    eventDate: new Date().toISOString().slice(0, 10),
    accessDays: '30',
  });
  const [qrModal, setQrModal] = useState<{
    title: string;
    code: string;
    url: string;
    qrDataUrl: string;
  } | null>(null);

  // Participant form
  const [showAddParticipant, setShowAddParticipant] = useState(false);
  const [participantForm, setParticipantForm] = useState({
    eventId: '',
    fullName: '',
    email: '',
    phone: '',
    photoCode: '',
    galleryPin: '',
  });

  // Photo upload & manual photo code state
  const [uploadEventId, setUploadEventId] = useState('');
  const [uploadManualCode, setUploadManualCode] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [codeDraftMap, setCodeDraftMap] = useState<Record<number, string>>({});

  // Manual payment form
  const [manualPayForm, setManualPayForm] = useState({
    planId: '',
    eventId: '',
    provider: 'evc_plus',
    transactionRef: '',
    proofNote: '',
  });

  // Gallery preview token
  const [previewQrToken, setPreviewQrToken] = useState<string | null>(null);

  // Support ticket form
  const [ticketForm, setTicketForm] = useState({
    subject: '',
    category: 'technical',
    priority: 'medium',
    description: '',
  });

  const [busy, setBusy] = useState(false);

  const loadSection = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const opts = { tenantId: selectedTenantId };
      if (section === 'dashboard') {
        const d = await apiFetch('/api/photographer/dashboard', opts);
        setDashboard(d);
      } else if (section === 'billing') {
        const [b, e] = await Promise.all([
          apiFetch('/api/photographer/billing', opts),
          apiFetch('/api/photographer/events', opts),
        ]);
        setBilling(b);
        setEvents(e.events || []);
        if (!manualPayForm.planId && b.plans?.[0]?.id) {
          setManualPayForm((prev) => ({ ...prev, planId: String(b.plans[0].id) }));
        }
      } else if (section === 'events') {
        const e = await apiFetch('/api/photographer/events', opts);
        setEvents(e.events || []);
      } else if (section === 'participants') {
        const [p, e] = await Promise.all([
          apiFetch('/api/photographer/participants', opts),
          apiFetch('/api/photographer/events', opts),
        ]);
        setParticipants(p.participants || []);
        setEvents(e.events || []);
      } else if (section === 'photos') {
        const [ph, e, p] = await Promise.all([
          apiFetch('/api/photographer/photos', opts),
          apiFetch('/api/photographer/events', opts),
          apiFetch('/api/photographer/participants', opts),
        ]);
        setPhotos(ph.photos || []);
        setEvents(e.events || []);
        setParticipants(p.participants || []);
        if (!uploadEventId && e.events?.[0]?.id) {
          setUploadEventId(String(e.events[0].id));
        }
      } else if (section === 'galleries') {
        const [p, e] = await Promise.all([
          apiFetch('/api/photographer/participants', opts),
          apiFetch('/api/photographer/events', opts),
        ]);
        setParticipants(p.participants || []);
        setEvents(e.events || []);
      } else if (section === 'support') {
        const tk = await apiFetch('/api/support/tickets', opts);
        setTickets(tk.tickets || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load workspace.');
    } finally {
      setLoading(false);
    }
  }, [section, selectedTenantId]);

  useEffect(() => {
    setPreviewQrToken(null);
    loadSection();
  }, [loadSection]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/photographer/events', {
        method: 'POST',
        tenantId: selectedTenantId,
        body: JSON.stringify(eventForm),
      });
      setShowCreateEvent(false);
      setEventForm({
        title: '',
        eventType: 'wedding',
        location: '',
        eventDate: new Date().toISOString().slice(0, 10),
        accessDays: '30',
      });
      await loadSection();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenEventQr = async (ev: any) => {
    setBusy(true);
    try {
      const data = await apiFetch(`/api/photographer/events/${ev.id}/qr`, {
        tenantId: selectedTenantId,
      });
      setQrModal({
        title: ev.title,
        code: ev.eventCode,
        url: data.galleryUrl,
        qrDataUrl: data.qrDataUrl,
      });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/photographer/participants', {
        method: 'POST',
        tenantId: selectedTenantId,
        body: JSON.stringify(participantForm),
      });
      setShowAddParticipant(false);
      setParticipantForm({
        eventId: '',
        fullName: '',
        email: '',
        phone: '',
        photoCode: '',
        galleryPin: '',
      });
      await loadSection();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || !uploadEventId) {
      setError('Select an event and an image file.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('eventId', uploadEventId);
      if (uploadManualCode.trim()) fd.append('manualPhotoCode', uploadManualCode.trim().toUpperCase());
      fd.append('photo', uploadFile);
      await apiFetch('/api/photographer/photos/upload', {
        method: 'POST',
        tenantId: selectedTenantId,
        body: fd,
      });
      setUploadFile(null);
      setUploadManualCode('');
      setNotice(lang === 'so' ? 'Sawirka waa la soo geliyay' : 'Photo uploaded and indexed.');
      await loadSection();
      await refreshProfile();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAssignPhotoCode = async (photoId: number) => {
    const code = codeDraftMap[photoId];
    if (!code?.trim()) return;
    setBusy(true);
    try {
      await apiFetch(`/api/photographer/photos/${photoId}/code`, {
        method: 'PATCH',
        tenantId: selectedTenantId,
        body: JSON.stringify({ manualPhotoCode: code.trim().toUpperCase() }),
      });
      setNotice(`Assigned code ${code.trim().toUpperCase()} and linked matching participants.`);
      await loadSection();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePhoto = async (photoId: number) => {
    setBusy(true);
    try {
      await apiFetch(`/api/photographer/photos/${photoId}`, {
        method: 'DELETE',
        tenantId: selectedTenantId,
      });
      await loadSection();
      await refreshProfile();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleManualPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/photographer/payments/manual', {
        method: 'POST',
        tenantId: selectedTenantId,
        body: JSON.stringify({
          planId: Number(manualPayForm.planId),
          eventId: manualPayForm.eventId ? Number(manualPayForm.eventId) : null,
          provider: manualPayForm.provider,
          transactionRef: manualPayForm.transactionRef,
          proofNote: manualPayForm.proofNote,
        }),
      });
      setManualPayForm((prev) => ({ ...prev, transactionRef: '', proofNote: '' }));
      setNotice(
        lang === 'so'
          ? 'Caddaynta lacagta waa la diray. Waxay sugaysaa xaqiijinta Maamulka Guud.'
          : 'Manual payment submitted as Pending. Subscription activates upon Super Admin approval.'
      );
      await loadSection();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleOnlineStripeCheckout = async () => {
    if (!manualPayForm.planId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch('/api/payments/online/checkout', {
        method: 'POST',
        tenantId: selectedTenantId,
        body: JSON.stringify({
          planId: Number(manualPayForm.planId),
          eventId: manualPayForm.eventId ? Number(manualPayForm.eventId) : null,
        }),
      });
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/support/tickets', {
        method: 'POST',
        tenantId: selectedTenantId,
        body: JSON.stringify(ticketForm),
      });
      setTicketForm({ subject: '', category: 'technical', priority: 'medium', description: '' });
      setNotice('Support request submitted.');
      await loadSection();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-3 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-3 text-sm text-emerald-800">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. STUDIO DASHBOARD */}
      {section === 'dashboard' && dashboard && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500">
                {dashboard.tenant.city || 'Studio'} · {dashboard.tenant.slug}
              </div>
              <h2 className="text-2xl font-bold text-slate-900 mt-0.5">
                {dashboard.tenant.studioName}
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <StatusBadge status={dashboard.tenant.accountStatus} />
              <button
                onClick={() => onNavigateSection('billing')}
                className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                {t('phBilling')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">{t('kpiEvents')}</div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
                {dashboard.stats.eventsCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">{t('kpiCustomers')}</div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
                {dashboard.stats.participantsCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">QR Scans & Downloads</div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
                {dashboard.stats.totalScans} / {dashboard.stats.totalDownloads}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">{t('kpiStorage')}</div>
              <div className="text-lg font-bold font-mono text-slate-900 mt-1.5">
                {formatBytes(dashboard.stats.storageUsedBytes)}
              </div>
              <div className="text-xs font-mono text-slate-500">
                of {formatBytes(dashboard.stats.storageLimitBytes)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-slate-900">
                  {lang === 'so' ? 'Munaasabadahaaga' : 'Recent Events'}
                </h3>
                <button
                  onClick={() => onNavigateSection('events')}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  {lang === 'so' ? 'Maamul dhammaan' : 'Manage all'}
                </button>
              </div>
              {dashboard.recentEvents.length === 0 ? (
                <p className="text-sm text-slate-500">{t('noData')}</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {dashboard.recentEvents.map((ev: any) => (
                    <div key={ev.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-medium text-slate-900">{ev.title}</div>
                        <div className="text-xs font-mono text-slate-500">
                          {ev.eventCode} · {ev.eventDate} · {ev.scanCount} scans
                        </div>
                      </div>
                      <StatusBadge status={ev.subscriptionStatus} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-4">
                {lang === 'so' ? 'Rukhsadda Firfircoon' : 'Active Subscriptions'}
              </h3>
              {dashboard.subscriptions.length === 0 ? (
                <p className="text-sm text-slate-500">{t('noData')}</p>
              ) : (
                <div className="space-y-3">
                  {dashboard.subscriptions.map((sub: any) => (
                    <div key={sub.id} className="p-3.5 border border-slate-200 rounded-lg">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {lang === 'so' ? sub.planNameSo : sub.planName}
                        </span>
                        <StatusBadge status={sub.status} />
                      </div>
                      <div className="text-xs font-mono text-slate-500 mt-1.5">
                        {sub.billingModel} · expires {formatDate(sub.expiresAt)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. SUBSCRIPTION & BILLING */}
      {section === 'billing' && billing && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleManualPaymentSubmit}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <h3 className="text-base font-semibold text-slate-900">{t('submitManualPayment')}</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('selectPlan')}
                  </label>
                  <select
                    value={manualPayForm.planId}
                    onChange={(e) => setManualPayForm({ ...manualPayForm, planId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {billing.plans.map((pl: any) => (
                      <option key={pl.id} value={pl.id}>
                        {lang === 'so' ? pl.nameSo : pl.name} ({pl.billingModel}) —{' '}
                        {formatMoney(pl.priceCents)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('paymentProvider')}
                  </label>
                  <select
                    value={manualPayForm.provider}
                    onChange={(e) =>
                      setManualPayForm({ ...manualPayForm, provider: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="evc_plus">EVC Plus</option>
                    <option value="zaad">Zaad Service</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="manual_other">Other Manual Method</option>
                  </select>
                </div>
              </div>

              {billing.plans.find((p: any) => String(p.id) === manualPayForm.planId)?.billingModel ===
                'per_event' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Event (for Per-Event Pass)
                  </label>
                  <select
                    value={manualPayForm.eventId}
                    onChange={(e) =>
                      setManualPayForm({ ...manualPayForm, eventId: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">General / Next Event</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} ({ev.eventCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('transactionRef')}
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. EVC-20261204-9012"
                  value={manualPayForm.transactionRef}
                  onChange={(e) =>
                    setManualPayForm({ ...manualPayForm, transactionRef: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t('proofNote')}
                </label>
                <textarea
                  rows={2}
                  placeholder="Sender phone number, receipt time, or bank transfer reference"
                  value={manualPayForm.proofNote}
                  onChange={(e) =>
                    setManualPayForm({ ...manualPayForm, proofNote: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
                >
                  {t('submitManualPayment')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleOnlineStripeCheckout}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>{t('payOnlineStripe')}</span>
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-base font-semibold text-slate-900">{t('paymentInstructions')}</h3>
              <div className="space-y-3 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-semibold text-slate-800">EVC Plus</div>
                  <div className="font-mono text-slate-600 mt-1">
                    {billing.paymentInstructions.evcPlus}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-semibold text-slate-800">Zaad Service</div>
                  <div className="font-mono text-slate-600 mt-1">
                    {billing.paymentInstructions.zaad}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-semibold text-slate-800">Bank Transfer</div>
                  <div className="text-slate-600 mt-1">
                    {billing.paymentInstructions.bankTransfer}
                  </div>
                </div>
                <div className="text-slate-500 pt-1">
                  Stripe Online Gateway:{' '}
                  <span className="font-mono font-medium text-slate-800">
                    {billing.paymentInstructions.stripeConfigured
                      ? 'Configured (Webhook Verified)'
                      : 'Awaiting STRIPE_SECRET_KEY & STRIPE_WEBHOOK_SECRET'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                {lang === 'so' ? 'Taariikhda Lacag-bixinta' : 'Payment History'}
              </h3>
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Provider</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {billing.payments.map((p: any) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">
                      {formatDate(p.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-900">{p.planName}</td>
                    <td className="py-3 px-4 font-mono text-xs uppercase text-slate-600">
                      {p.provider.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-800">
                      {p.transactionRef}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold">
                      {formatMoney(p.amountCents, p.currency)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. EVENTS & QR CODES */}
      {section === 'events' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">{t('phEvents')}</h3>
            <button
              onClick={() => setShowCreateEvent(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'so' ? 'Munaasabad Cusub' : 'New Event'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[16/9] bg-slate-100 relative overflow-hidden">
                    {ev.coverImageUrl ? (
                      <img
                        src={ev.coverImageUrl}
                        alt={ev.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Camera className="w-8 h-8" />
                      </div>
                    )}
                  </div>
                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-xs text-slate-500">{ev.eventCode}</span>
                      <StatusBadge status={ev.subscriptionStatus} />
                    </div>
                    <h4 className="text-base font-semibold text-slate-900">{ev.title}</h4>
                    <div className="text-xs text-slate-500 mt-1">
                      {ev.location} · {ev.eventDate}
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-mono text-slate-600">
                      <span>{ev.photoCount} photos</span>
                      <span>{ev.participantCount} guests</span>
                      <span>{ev.scanCount} scans</span>
                    </div>
                  </div>
                </div>
                <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-2 bg-slate-50/50">
                  <button
                    onClick={() => handleOpenEventQr(ev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Generate QR</span>
                  </button>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/photographer/events/${ev.id}`, {
                        method: 'DELETE',
                        tenantId: selectedTenantId,
                      });
                      await loadSection();
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                    title="Delete event"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {showCreateEvent && (
            <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
              <form
                onSubmit={handleCreateEvent}
                className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-md space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">Create Event</h3>
                  <button type="button" onClick={() => setShowCreateEvent(false)}>
                    <X className="w-5 h-5 text-slate-400" />
                  </button>
                </div>
                <input
                  required
                  placeholder="Event Title"
                  value={eventForm.title}
                  onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <select
                  value={eventForm.eventType}
                  onChange={(e) => setEventForm({ ...eventForm, eventType: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="wedding">Wedding</option>
                  <option value="conference">Conference / Gala</option>
                  <option value="graduation">Graduation</option>
                  <option value="corporate">Corporate</option>
                  <option value="portrait">Portrait Session</option>
                </select>
                <input
                  required
                  placeholder="Location / Venue"
                  value={eventForm.location}
                  onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    required
                    type="date"
                    value={eventForm.eventDate}
                    onChange={(e) => setEventForm({ ...eventForm, eventDate: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    min="1"
                    placeholder="Access Days"
                    value={eventForm.accessDays}
                    onChange={(e) => setEventForm({ ...eventForm, accessDays: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateEvent(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
                  >
                    {t('create')}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 4. PARTICIPANTS & PHOTO CODES */}
      {section === 'participants' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">{t('phParticipants')}</h3>
            <button
              onClick={() => {
                setParticipantForm((p) => ({
                  ...p,
                  eventId: events[0]?.id ? String(events[0].id) : '',
                }));
                setShowAddParticipant(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'so' ? 'Ku dar Ka-qaybgale' : 'Add Participant'}</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Guest</th>
                  <th className="py-3 px-4">Event</th>
                  <th className="py-3 px-4">Photo Code</th>
                  <th className="py-3 px-4">PIN</th>
                  <th className="py-3 px-4 text-right">Assigned Photos</th>
                  <th className="py-3 px-4 text-right">QR Card</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {participants.map((pt) => (
                  <tr key={pt.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{pt.fullName}</div>
                      <div className="text-xs text-slate-500">{pt.phone || pt.email || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div>{pt.eventTitle}</div>
                      <div className="font-mono text-slate-400">{pt.eventCode}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">
                      {pt.photoCode}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{pt.galleryPin}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs">{pt.assignedCount}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() =>
                          setQrModal({
                            title: `${pt.fullName} (${pt.photoCode})`,
                            code: pt.qrAccessToken,
                            url: pt.directUrl,
                            qrDataUrl: pt.qrDataUrl,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border border-slate-300 rounded hover:bg-slate-100"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>View QR</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {showAddParticipant && (
            <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
              <form
                onSubmit={handleAddParticipant}
                className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-md space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">Register Participant</h3>
                  <button type="button" onClick={() => setShowAddParticipant(false)}>
                    <X className="w-5 h-5 text-slate-400" />
                  </button>
                </div>
                <select
                  required
                  value={participantForm.eventId}
                  onChange={(e) =>
                    setParticipantForm({ ...participantForm, eventId: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select Event</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.eventCode})
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Guest Full Name"
                  value={participantForm.fullName}
                  onChange={(e) =>
                    setParticipantForm({ ...participantForm, fullName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Photo Code (e.g. VIP-105)"
                    value={participantForm.photoCode}
                    onChange={(e) =>
                      setParticipantForm({ ...participantForm, photoCode: e.target.value })
                    }
                    className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="4-digit PIN (auto if empty)"
                    value={participantForm.galleryPin}
                    onChange={(e) =>
                      setParticipantForm({ ...participantForm, galleryPin: e.target.value })
                    }
                    className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={participantForm.email}
                  onChange={(e) =>
                    setParticipantForm({ ...participantForm, email: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  placeholder="Phone (optional)"
                  value={participantForm.phone}
                  onChange={(e) =>
                    setParticipantForm({ ...participantForm, phone: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddParticipant(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
                  >
                    {t('create')}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 5. PHOTO UPLOADS & MANUAL PHOTO CODE ASSIGNMENT */}
      {section === 'photos' && (
        <div className="space-y-6">
          <form
            onSubmit={handleUploadPhoto}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-slate-900">
              {lang === 'so' ? 'Soo geli Sawir & Ku xidh Kood' : 'Upload Photo & Assign Manual Code'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Event</label>
                <select
                  required
                  value={uploadEventId}
                  onChange={(e) => setUploadEventId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.eventCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Manual Photo Code
                </label>
                <input
                  type="text"
                  placeholder="e.g. VIP-101"
                  value={uploadManualCode}
                  onChange={(e) => setUploadManualCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Image File (JPEG/PNG/WebP)
                </label>
                <input
                  required
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border file:border-slate-300 file:bg-slate-50 file:text-xs file:font-medium"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                <Upload className="w-4 h-4" />
                <span>{lang === 'so' ? 'Soo geli' : 'Upload Photo'}</span>
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                    <img
                      src={photo.storageUrl}
                      alt={photo.fileName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {photo.fileName}
                      </span>
                      <button
                        onClick={() => handleDeletePhoto(photo.id)}
                        className="text-slate-400 hover:text-red-600"
                        title="Delete photo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="text-xs font-mono text-slate-500 mt-1">
                      {photo.eventCode} · {formatBytes(photo.sizeBytes)} · {photo.downloadCount}{' '}
                      downloads
                    </div>
                  </div>
                </div>
                <div className="px-4 py-3 border-t border-slate-100 flex items-center gap-2 bg-slate-50/50">
                  <input
                    type="text"
                    placeholder="Photo code..."
                    value={codeDraftMap[photo.id] ?? photo.manualPhotoCode ?? ''}
                    onChange={(e) =>
                      setCodeDraftMap({ ...codeDraftMap, [photo.id]: e.target.value })
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded bg-white"
                  />
                  <button
                    onClick={() => handleAssignPhotoCode(photo.id)}
                    disabled={busy}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded hover:bg-slate-800 whitespace-nowrap"
                  >
                    Assign Code
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. CUSTOMER GALLERIES & ANALYTICS */}
      {section === 'galleries' && (
        <div className="space-y-6">
          {previewQrToken ? (
            <CustomerGalleryView
              initialQrToken={previewQrToken}
              onBack={() => setPreviewQrToken(null)}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-base font-semibold text-slate-900">{t('phGalleries')}</h3>
              </div>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Participant</th>
                    <th className="py-3 px-4">Event</th>
                    <th className="py-3 px-4">Photo Code</th>
                    <th className="py-3 px-4">Access PIN</th>
                    <th className="py-3 px-4 text-right">Assigned</th>
                    <th className="py-3 px-4 text-right">Preview</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {participants.map((pt) => (
                    <tr key={pt.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">{pt.fullName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {pt.eventTitle} ({pt.eventCode})
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{pt.photoCode}</td>
                      <td className="py-3 px-4 font-mono text-xs">{pt.galleryPin}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs">
                        {pt.assignedCount}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => setPreviewQrToken(pt.qrAccessToken)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open Gallery</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 7. PHOTOGRAPHER SUPPORT REQUESTS */}
      {section === 'support' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSubmitTicket}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3 h-fit"
          >
            <h3 className="text-base font-semibold text-slate-900">
              {lang === 'so' ? 'Fur Codsi Taageero' : 'New Support Request'}
            </h3>
            <input
              required
              placeholder="Subject"
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={ticketForm.category}
                onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="billing">Billing / Payment</option>
                <option value="technical">Technical</option>
                <option value="storage">Storage Quota</option>
                <option value="gallery_access">Gallery Access</option>
              </select>
              <select
                value={ticketForm.priority}
                onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <textarea
              required
              rows={4}
              placeholder="Describe your request..."
              value={ticketForm.description}
              onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              Submit Ticket
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {tickets.map((tk) => (
              <div key={tk.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-slate-900">{tk.subject}</h4>
                  <StatusBadge status={tk.status} />
                </div>
                <div className="text-xs font-mono text-slate-500">
                  #{tk.id} · {tk.category} · {formatDate(tk.createdAt)}
                </div>
                <p className="text-sm text-slate-600">{tk.description}</p>
                {tk.resolutionNote && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                    Support response: {tk.resolutionNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-sm text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 truncate">{qrModal.title}</h3>
              <button onClick={() => setQrModal(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="p-4 bg-white border border-slate-200 rounded-xl inline-block">
              <img
                src={qrModal.qrDataUrl}
                alt={`QR Code ${qrModal.code}`}
                className="w-56 h-56 mx-auto"
              />
            </div>
            <div className="text-xs font-mono text-slate-500 break-all">{qrModal.url}</div>
            <div className="flex items-center gap-2 justify-center">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(qrModal.url);
                  setNotice('QR link copied to clipboard.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </button>
              <a
                href={qrModal.qrDataUrl}
                download={`snapqr-${qrModal.code}.png`}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
