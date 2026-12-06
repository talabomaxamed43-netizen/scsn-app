import React, { useEffect, useState, useCallback } from 'react';
import {
  AlertCircle,
  Check,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch, formatBytes, formatDate, formatMoney } from '../lib/api.ts';
import { StatusBadge } from './StatusBadge.tsx';

export type AdminSection =
  | 'overview'
  | 'photographers'
  | 'customers'
  | 'subscriptions'
  | 'monthly_plans'
  | 'per_event_plans'
  | 'payments'
  | 'manual_verification'
  | 'online_transactions'
  | 'events'
  | 'storage'
  | 'revenue'
  | 'tickets'
  | 'notifications'
  | 'settings'
  | 'audit_logs';

interface SuperAdminDashboardProps {
  section: AdminSection;
  onNavigateSection: (sec: AdminSection) => void;
  onInspectTenant: (tenantId: number) => void;
}

export const SuperAdminDashboard: React.FC<SuperAdminDashboardProps> = ({
  section,
  onNavigateSection,
  onInspectTenant,
}) => {
  const { appUser, t, lang, refreshProfile } = useAuth();
  const isSuperAdmin = appUser?.role === 'super_admin';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Section states
  const [overview, setOverview] = useState<any>(null);
  const [photographers, setPhotographers] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [storageTenants, setStorageTenants] = useState<any[]>([]);
  const [revenue, setRevenue] = useState<any>(null);
  const [tickets, setTickets] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Modals / Inline Forms
  const [showAddPhotographer, setShowAddPhotographer] = useState(false);
  const [newPh, setNewPh] = useState({
    email: '',
    fullName: '',
    studioName: '',
    phone: '',
    city: '',
    country: '',
    storageLimitGb: '10',
    planId: '',
  });

  const [showAddPlan, setShowAddPlan] = useState(false);
  const [editingPlan, setEditingPlan] = useState<any | null>(null);
  const [planForm, setPlanForm] = useState({
    code: '',
    name: '',
    nameSo: '',
    billingModel: 'monthly' as 'monthly' | 'per_event',
    priceDollars: '29',
    storageLimitGb: '10',
    maxEvents: '',
    eventDurationDays: '30',
    gracePeriodDays: '5',
    autoRenewSupported: true,
    description: '',
    descriptionSo: '',
  });

  const [showAssignSub, setShowAssignSub] = useState(false);
  const [assignSubForm, setAssignSubForm] = useState({
    photographerId: '',
    planId: '',
    autoRenew: true,
  });

  const [rejectTargetId, setRejectTargetId] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [editingStorageId, setEditingStorageId] = useState<number | null>(null);
  const [storageGbValue, setStorageGbValue] = useState('');
  const [ticketNoteMap, setTicketNoteMap] = useState<Record<number, string>>({});
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const loadSectionData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      switch (section) {
        case 'overview': {
          const d = await apiFetch('/api/admin/overview');
          setOverview(d);
          break;
        }
        case 'photographers': {
          const [phRes, plRes] = await Promise.all([
            apiFetch('/api/admin/photographers'),
            apiFetch('/api/admin/plans'),
          ]);
          setPhotographers(phRes.photographers || []);
          setPlans(plRes.plans || []);
          break;
        }
        case 'customers': {
          const d = await apiFetch('/api/admin/customers');
          setCustomers(d.customers || []);
          break;
        }
        case 'subscriptions': {
          const [sRes, phRes, plRes] = await Promise.all([
            apiFetch('/api/admin/subscriptions'),
            apiFetch('/api/admin/photographers'),
            apiFetch('/api/admin/plans'),
          ]);
          setSubscriptions(sRes.subscriptions || []);
          setPhotographers(phRes.photographers || []);
          setPlans(plRes.plans || []);
          break;
        }
        case 'monthly_plans':
        case 'per_event_plans': {
          const d = await apiFetch('/api/admin/plans');
          setPlans(d.plans || []);
          break;
        }
        case 'payments':
        case 'manual_verification':
        case 'online_transactions': {
          const d = await apiFetch('/api/admin/payments');
          setPayments(d.payments || []);
          break;
        }
        case 'events': {
          const d = await apiFetch('/api/admin/events');
          setEvents(d.events || []);
          break;
        }
        case 'storage': {
          const d = await apiFetch('/api/admin/storage');
          setStorageTenants(d.tenants || []);
          break;
        }
        case 'revenue': {
          const [rRes, pRes] = await Promise.all([
            apiFetch('/api/admin/reports/revenue'),
            apiFetch('/api/admin/payments'),
          ]);
          setRevenue(rRes);
          setPayments(pRes.payments || []);
          break;
        }
        case 'tickets': {
          const d = await apiFetch('/api/support/tickets');
          setTickets(d.tickets || []);
          break;
        }
        case 'notifications': {
          const d = await apiFetch('/api/notifications');
          setNotifications(d.notifications || []);
          break;
        }
        case 'settings': {
          const d = await apiFetch('/api/admin/settings');
          setSettings(d.settings || {});
          setStripeConfigured(Boolean(d.stripeConfigured));
          break;
        }
        case 'audit_logs': {
          const d = await apiFetch('/api/admin/audit-logs');
          setAuditLogs(d.logs || []);
          break;
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load data.');
    } finally {
      setLoading(false);
    }
  }, [section]);

  useEffect(() => {
    setSearch('');
    setStatusFilter('all');
    loadSectionData();
  }, [loadSectionData]);

  const handleCreatePhotographer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await apiFetch('/api/admin/photographers', {
        method: 'POST',
        body: JSON.stringify(newPh),
      });
      setShowAddPhotographer(false);
      setNewPh({
        email: '',
        fullName: '',
        studioName: '',
        phone: '',
        city: '',
        country: '',
        storageLimitGb: '10',
        planId: '',
      });
      await loadSectionData();
      await refreshProfile();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleAccountStatus = async (id: number, nextStatus: 'active' | 'suspended') => {
    setBusyAction(true);
    try {
      await apiFetch(`/api/admin/photographers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ accountStatus: nextStatus }),
      });
      await loadSectionData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      if (editingPlan) {
        await apiFetch(`/api/admin/plans/${editingPlan.id}`, {
          method: 'PATCH',
          body: JSON.stringify(planForm),
        });
      } else {
        await apiFetch('/api/admin/plans', {
          method: 'POST',
          body: JSON.stringify({
            ...planForm,
            billingModel: section === 'per_event_plans' ? 'per_event' : 'monthly',
          }),
        });
      }
      setShowAddPlan(false);
      setEditingPlan(null);
      await loadSectionData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleTogglePlanActive = async (plan: any) => {
    setBusyAction(true);
    try {
      await apiFetch(`/api/admin/plans/${plan.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !plan.isActive }),
      });
      await loadSectionData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleAssignSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      await apiFetch('/api/admin/subscriptions', {
        method: 'POST',
        body: JSON.stringify(assignSubForm),
      });
      setShowAssignSub(false);
      await loadSectionData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubscriptionAction = async (
    id: number,
    payload: Record<string, unknown>
  ) => {
    setBusyAction(true);
    try {
      await apiFetch(`/api/admin/subscriptions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await loadSectionData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSweepExpiry = async () => {
    setBusyAction(true);
    try {
      await apiFetch('/api/admin/subscriptions/sweep-expiry', { method: 'POST' });
      await loadSectionData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleReviewPayment = async (
    paymentId: number,
    decision: 'approved' | 'rejected',
    reason?: string
  ) => {
    setBusyAction(true);
    try {
      await apiFetch(`/api/admin/payments/${paymentId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, rejectionReason: reason }),
      });
      setRejectTargetId(null);
      setRejectionReason('');
      await loadSectionData();
      await refreshProfile();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveStorageLimit = async (tenantId: number) => {
    setBusyAction(true);
    try {
      await apiFetch(`/api/admin/photographers/${tenantId}`, {
        method: 'PATCH',
        body: JSON.stringify({ storageLimitGb: Number(storageGbValue) }),
      });
      setEditingStorageId(null);
      await loadSectionData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleUpdateTicket = async (ticketId: number, status: string) => {
    setBusyAction(true);
    try {
      await apiFetch(`/api/support/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          resolutionNote: ticketNoteMap[ticketId] || undefined,
        }),
      });
      await loadSectionData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setSettingsSaved(false);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      });
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 3000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleMarkNotificationRead = async (id: number) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      await loadSectionData();
      await refreshProfile();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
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
          <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. DASHBOARD OVERVIEW */}
      {section === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">{t('kpiPhotographers')}</div>
              <div className="mt-2 text-2xl font-bold font-mono text-slate-900">
                {overview.metrics.totalPhotographers}
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                {overview.metrics.activePhotographers} active · {overview.metrics.gracePhotographers} grace ·{' '}
                {overview.metrics.suspendedPhotographers} suspended
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">{t('kpiActiveSubs')}</div>
              <div className="mt-2 text-2xl font-bold font-mono text-slate-900">
                {overview.metrics.activeSubscriptions}
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                {overview.metrics.graceSubscriptions} {lang === 'so' ? 'muddada naxariista' : 'in grace period'}
              </div>
            </div>

            {isSuperAdmin ? (
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs font-medium text-slate-500">{t('kpiRevenue')}</div>
                <div className="mt-2 text-2xl font-bold font-mono text-slate-900">
                  {formatMoney(overview.metrics.verifiedRevenueCents)}
                </div>
                <div className="mt-1.5 text-xs text-slate-500">
                  {overview.metrics.pendingManualPayments}{' '}
                  {lang === 'so' ? 'sugaya hubin' : 'pending manual verifications'}
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="text-xs font-medium text-slate-500">{t('kpiCustomers')}</div>
                <div className="mt-2 text-2xl font-bold font-mono text-slate-900">
                  {overview.metrics.totalCustomers}
                </div>
                <div className="mt-1.5 text-xs text-slate-500">
                  {overview.metrics.totalEvents} {lang === 'so' ? 'munaasabadood' : 'hosted events'}
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">{t('kpiTickets')}</div>
              <div className="mt-2 text-2xl font-bold font-mono text-slate-900">
                {overview.metrics.openSupportTickets}
              </div>
              <div className="mt-1.5 text-xs text-slate-500">
                {formatBytes(overview.metrics.totalStorageUsedBytes)} /{' '}
                {formatBytes(overview.metrics.totalStorageLimitBytes)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between gap-4 mb-4">
                <h3 className="text-base font-semibold text-slate-900">
                  {lang === 'so' ? 'Ficilada Degdegga ah' : 'Platform Operations'}
                </h3>
                <button
                  onClick={loadSectionData}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{lang === 'so' ? 'Cusboonaysii' : 'Refresh'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {isSuperAdmin && (
                  <>
                    <button
                      onClick={() => onNavigateSection('manual_verification')}
                      className="p-4 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <div className="text-sm font-semibold text-slate-900">
                        {t('secManualVerify')}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 font-mono">
                        {overview.metrics.pendingManualPayments}{' '}
                        {lang === 'so' ? 'sugaya ansixin' : 'awaiting verification'}
                      </div>
                    </button>
                    <button
                      onClick={() => onNavigateSection('subscriptions')}
                      className="p-4 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <div className="text-sm font-semibold text-slate-900">
                        {t('secSubscriptions')}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 font-mono">
                        {overview.metrics.activeSubscriptions} active ·{' '}
                        {overview.metrics.graceSubscriptions} grace
                      </div>
                    </button>
                    <button
                      onClick={() => onNavigateSection('photographers')}
                      className="p-4 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <div className="text-sm font-semibold text-slate-900">
                        {t('secPhotographers')}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 font-mono">
                        {overview.metrics.totalPhotographers} {lang === 'so' ? 'istuudiyo' : 'tenants'}
                      </div>
                    </button>
                  </>
                )}
                <button
                  onClick={() => onNavigateSection('tickets')}
                  className="p-4 text-left border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <div className="text-sm font-semibold text-slate-900">{t('secTickets')}</div>
                  <div className="text-xs text-slate-500 mt-1 font-mono">
                    {overview.metrics.openSupportTickets}{' '}
                    {lang === 'so' ? 'codsi furan' : 'open requests'}
                  </div>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-slate-900">{t('secAuditLogs')}</h3>
                {isSuperAdmin && (
                  <button
                    onClick={() => onNavigateSection('audit_logs')}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    {lang === 'so' ? 'Arag dhammaan' : 'View all'}
                  </button>
                )}
              </div>
              {overview.recentAuditLogs?.length ? (
                <div className="divide-y divide-slate-100">
                  {overview.recentAuditLogs.slice(0, 5).map((log: any) => (
                    <div key={log.id} className="py-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-medium text-slate-800">{log.action}</span>
                        <span className="font-mono text-slate-400">{formatDate(log.createdAt)}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 truncate">{log.details}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">{t('noData')}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. PHOTOGRAPHER MANAGEMENT */}
      {section === 'photographers' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('searchPlaceholder')}
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {['all', 'active', 'grace_period', 'suspended'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                      statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {t(st as any)}
                  </button>
                ))}
              </div>
            </div>
            {isSuperAdmin && (
              <button
                onClick={() => setShowAddPhotographer(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'so' ? 'Ku dar Sawir-qaade' : 'Add Photographer'}</span>
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">{lang === 'so' ? 'Istuudiyaha' : 'Studio'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Magaalada' : 'Location'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Qorshaha' : 'Plan'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'so' ? 'Kaydka' : 'Storage'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'so' ? 'Munaasabadaha' : 'Events'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Xaaladda' : 'Status'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'so' ? 'Ficil' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {photographers
                  .filter((p) => {
                    const q = search.toLowerCase();
                    const matchesSearch =
                      !q ||
                      p.studioName.toLowerCase().includes(q) ||
                      p.user?.email?.toLowerCase().includes(q) ||
                      (p.city || '').toLowerCase().includes(q);
                    const matchesStatus = statusFilter === 'all' || p.accountStatus === statusFilter;
                    return matchesSearch && matchesStatus;
                  })
                  .map((ph) => (
                    <tr key={ph.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{ph.studioName}</div>
                        <div className="text-xs text-slate-500">{ph.user?.email}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {[ph.city, ph.country].filter(Boolean).join(', ') || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {ph.activeSubscription ? (
                          <div>
                            <div className="font-medium">{ph.activeSubscription.planName}</div>
                            <div className="font-mono text-slate-400">
                              exp {formatDate(ph.activeSubscription.expiresAt)}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700">
                        {formatBytes(ph.storageUsedBytes)} / {formatBytes(ph.storageLimitBytes)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700">
                        {ph.eventsCount}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={ph.accountStatus} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {isSuperAdmin && (
                            <>
                              <button
                                onClick={() => onInspectTenant(ph.id)}
                                title="Open Photographer Workspace"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-md text-slate-700 hover:bg-slate-100"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{lang === 'so' ? 'Fur' : 'Studio'}</span>
                              </button>
                              {ph.accountStatus === 'suspended' ? (
                                <button
                                  disabled={busyAction}
                                  onClick={() => handleToggleAccountStatus(ph.id, 'active')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-600 text-white rounded-md hover:bg-emerald-700"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>{t('reactivate')}</span>
                                </button>
                              ) : (
                                <button
                                  disabled={busyAction}
                                  onClick={() => handleToggleAccountStatus(ph.id, 'suspended')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-red-200 text-red-700 rounded-md hover:bg-red-50"
                                >
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                  <span>{t('suspend')}</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {showAddPhotographer && (
            <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
              <form
                onSubmit={handleCreatePhotographer}
                className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-lg space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-slate-900">
                    {lang === 'so' ? 'Diiwaangeli Sawir-qaade Cusub' : 'New Photographer Tenant'}
                  </h3>
                  <button type="button" onClick={() => setShowAddPhotographer(false)}>
                    <X className="w-5 h-5 text-slate-400" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Studio Name"
                    value={newPh.studioName}
                    onChange={(e) => setNewPh({ ...newPh, studioName: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    required
                    placeholder="Owner Full Name"
                    value={newPh.fullName}
                    onChange={(e) => setNewPh({ ...newPh, fullName: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    required
                    type="email"
                    placeholder="Google Email"
                    value={newPh.email}
                    onChange={(e) => setNewPh({ ...newPh, email: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="Phone"
                    value={newPh.phone}
                    onChange={(e) => setNewPh({ ...newPh, phone: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="City"
                    value={newPh.city}
                    onChange={(e) => setNewPh({ ...newPh, city: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="Country"
                    value={newPh.country}
                    onChange={(e) => setNewPh({ ...newPh, country: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    min="1"
                    placeholder="Storage Limit (GB)"
                    value={newPh.storageLimitGb}
                    onChange={(e) => setNewPh({ ...newPh, storageLimitGb: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <select
                    value={newPh.planId}
                    onChange={(e) => setNewPh({ ...newPh, planId: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">No initial plan</option>
                    {plans.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name} ({formatMoney(pl.priceCents)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddPhotographer(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction}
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

      {/* 3. CUSTOMER MANAGEMENT */}
      {section === 'customers' && (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">{lang === 'so' ? 'Macmiilka' : 'Participant'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Istuudiyaha' : 'Studio'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Munaasabadda' : 'Event'}</th>
                  <th className="py-3 px-4">{t('photoCode')}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Booqashadii u dambaysay' : 'Last Accessed'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {customers
                  .filter(
                    (c) =>
                      !search ||
                      c.fullName.toLowerCase().includes(search.toLowerCase()) ||
                      c.photoCode.toLowerCase().includes(search.toLowerCase()) ||
                      c.eventCode.toLowerCase().includes(search.toLowerCase())
                  )
                  .map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{c.fullName}</div>
                        <div className="text-xs text-slate-500">{c.email || c.phone || '—'}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{c.studioName}</td>
                      <td className="py-3 px-4 text-xs">
                        <div className="text-slate-900">{c.eventTitle}</div>
                        <div className="font-mono text-slate-400">{c.eventCode}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-800">{c.photoCode}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500">
                        {formatDate(c.lastAccessedAt)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. SUBSCRIPTION MANAGEMENT */}
      {section === 'subscriptions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              {['all', 'active', 'grace_period', 'suspended', 'expired'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                    statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {t(st as any)}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleSweepExpiry}
                disabled={busyAction}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('runExpirySweep')}</span>
              </button>
              <button
                onClick={() => setShowAssignSub(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'so' ? 'U qoondee Qorshe' : 'Assign Plan'}</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">{lang === 'so' ? 'Istuudiyaha' : 'Studio'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Qorshaha' : 'Plan'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Nooca' : 'Model'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Dhicitaanka' : 'Expires'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Xaaladda' : 'Status'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'so' ? 'Ficil' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {subscriptions
                  .filter((s) => statusFilter === 'all' || s.status === statusFilter)
                  .map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">{sub.studioName}</td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-medium text-slate-800">{sub.planName}</div>
                        <div className="font-mono text-slate-500">{formatMoney(sub.priceCents)}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">{sub.billingModel}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        <div>{formatDate(sub.expiresAt)}</div>
                        <div className="text-slate-400">grace {formatDate(sub.graceEndsAt)}</div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={sub.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleSubscriptionAction(sub.id, { extendDays: 30 })}
                            className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded hover:bg-slate-100"
                          >
                            +30d
                          </button>
                          <button
                            onClick={() => handleSubscriptionAction(sub.id, { sendReminder: true })}
                            className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded hover:bg-slate-100"
                          >
                            {lang === 'so' ? 'Xasuusi' : 'Remind'}
                          </button>
                          <button
                            onClick={() =>
                              handleSubscriptionAction(sub.id, {
                                status: sub.status === 'suspended' ? 'active' : 'suspended',
                              })
                            }
                            className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded hover:bg-slate-100"
                          >
                            {sub.status === 'suspended' ? t('reactivate') : t('suspend')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {showAssignSub && (
            <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
              <form
                onSubmit={handleAssignSubscription}
                className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-md space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">
                    {lang === 'so' ? 'U qoondee Qorshe' : 'Assign Subscription Plan'}
                  </h3>
                  <button type="button" onClick={() => setShowAssignSub(false)}>
                    <X className="w-5 h-5 text-slate-400" />
                  </button>
                </div>
                <select
                  required
                  value={assignSubForm.photographerId}
                  onChange={(e) =>
                    setAssignSubForm({ ...assignSubForm, photographerId: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select Photographer Studio</option>
                  {photographers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.studioName}
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={assignSubForm.planId}
                  onChange={(e) => setAssignSubForm({ ...assignSubForm, planId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Select Plan</option>
                  {plans.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name} ({pl.billingModel}) — {formatMoney(pl.priceCents)}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={assignSubForm.autoRenew}
                    onChange={(e) =>
                      setAssignSubForm({ ...assignSubForm, autoRenew: e.target.checked })
                    }
                  />
                  <span>Enable auto-renewal when supported</span>
                </label>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAssignSub(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
                  >
                    {t('saveChanges')}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 5 & 6. MONTHLY PLANS & PER EVENT PLANS */}
      {(section === 'monthly_plans' || section === 'per_event_plans') && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              {section === 'monthly_plans' ? t('secMonthlyPlans') : t('secPerEventPlans')}
            </h3>
            <button
              onClick={() => {
                setEditingPlan(null);
                setPlanForm({
                  code: '',
                  name: '',
                  nameSo: '',
                  billingModel: section === 'per_event_plans' ? 'per_event' : 'monthly',
                  priceDollars: section === 'per_event_plans' ? '15' : '29',
                  storageLimitGb: '10',
                  maxEvents: section === 'per_event_plans' ? '1' : '10',
                  eventDurationDays: '30',
                  gracePeriodDays: '5',
                  autoRenewSupported: section === 'monthly_plans',
                  description: '',
                  descriptionSo: '',
                });
                setShowAddPlan(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'so' ? 'Qorshe Cusub' : 'New Plan'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {plans
              .filter((pl) =>
                section === 'monthly_plans'
                  ? pl.billingModel === 'monthly'
                  : pl.billingModel === 'per_event'
              )
              .map((pl) => (
                <div
                  key={pl.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-slate-500">{pl.code}</span>
                      <StatusBadge status={pl.isActive ? 'active' : 'suspended'} />
                    </div>
                    <h4 className="text-lg font-semibold text-slate-900 mt-2">
                      {lang === 'so' ? pl.nameSo : pl.name}
                    </h4>
                    <div className="text-2xl font-bold font-mono text-slate-900 mt-2">
                      {formatMoney(pl.priceCents, pl.currency)}
                    </div>
                    <p className="text-xs text-slate-600 mt-2">
                      {lang === 'so' ? pl.descriptionSo : pl.description}
                    </p>
                    <dl className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Storage</dt>
                        <dd className="font-mono text-slate-900">{formatBytes(pl.storageLimitBytes)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Grace Period</dt>
                        <dd className="font-mono text-slate-900">{pl.gracePeriodDays} days</dd>
                      </div>
                      {pl.billingModel === 'per_event' && (
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Access Policy</dt>
                          <dd className="font-mono text-slate-900">{pl.eventDurationDays} days</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      onClick={() => {
                        setEditingPlan(pl);
                        setPlanForm({
                          code: pl.code,
                          name: pl.name,
                          nameSo: pl.nameSo,
                          billingModel: pl.billingModel,
                          priceDollars: String(pl.priceCents / 100),
                          storageLimitGb: String(
                            Math.round(Number(pl.storageLimitBytes) / (1024 * 1024 * 1024))
                          ),
                          maxEvents: pl.maxEvents ? String(pl.maxEvents) : '',
                          eventDurationDays: pl.eventDurationDays ? String(pl.eventDurationDays) : '30',
                          gracePeriodDays: String(pl.gracePeriodDays),
                          autoRenewSupported: pl.autoRenewSupported,
                          description: pl.description,
                          descriptionSo: pl.descriptionSo,
                        });
                        setShowAddPlan(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{lang === 'so' ? 'Wax ka beddel' : 'Edit'}</span>
                    </button>
                    <button
                      onClick={() => handleTogglePlanActive(pl)}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      {pl.isActive
                        ? lang === 'so'
                          ? 'Dami'
                          : 'Deactivate'
                        : lang === 'so'
                        ? 'Shid'
                        : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
          </div>

          {showAddPlan && (
            <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
              <form
                onSubmit={handleSavePlan}
                className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-lg space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">
                    {editingPlan ? 'Edit Plan' : 'Create Plan'}
                  </h3>
                  <button type="button" onClick={() => setShowAddPlan(false)}>
                    <X className="w-5 h-5 text-slate-400" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {!editingPlan && (
                    <input
                      required
                      placeholder="Plan Code (e.g. MONTHLY_TEAM)"
                      value={planForm.code}
                      onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })}
                      className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  )}
                  <input
                    required
                    placeholder="Plan Name (EN)"
                    value={planForm.name}
                    onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    required
                    placeholder="Plan Name (SO)"
                    value={planForm.nameSo}
                    onChange={(e) => setPlanForm({ ...planForm, nameSo: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    required
                    type="number"
                    step="0.01"
                    placeholder="Price (USD)"
                    value={planForm.priceDollars}
                    onChange={(e) => setPlanForm({ ...planForm, priceDollars: e.target.value })}
                    className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                  <input
                    required
                    type="number"
                    placeholder="Storage Limit (GB)"
                    value={planForm.storageLimitGb}
                    onChange={(e) => setPlanForm({ ...planForm, storageLimitGb: e.target.value })}
                    className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    placeholder="Grace Period (Days)"
                    value={planForm.gracePeriodDays}
                    onChange={(e) => setPlanForm({ ...planForm, gracePeriodDays: e.target.value })}
                    className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                  {planForm.billingModel === 'per_event' && (
                    <input
                      type="number"
                      placeholder="Access Duration (Days)"
                      value={planForm.eventDurationDays}
                      onChange={(e) =>
                        setPlanForm({ ...planForm, eventDurationDays: e.target.value })
                      }
                      className="px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  )}
                </div>
                <textarea
                  rows={2}
                  placeholder="Description (English)"
                  value={planForm.description}
                  onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <textarea
                  rows={2}
                  placeholder="Description (Somali)"
                  value={planForm.descriptionSo}
                  onChange={(e) => setPlanForm({ ...planForm, descriptionSo: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddPlan(false)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
                  >
                    {t('saveChanges')}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 7, 8, 9. PAYMENT MANAGEMENT / MANUAL VERIFICATION / ONLINE TRANSACTIONS */}
      {(section === 'payments' ||
        section === 'manual_verification' ||
        section === 'online_transactions') && (
        <div className="space-y-4">
          {section === 'online_transactions' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Signed Webhook Payment Verification
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Endpoint <span className="font-mono">/api/webhooks/stripe</span> verifies{' '}
                  <span className="font-mono">Stripe-Signature</span> HMAC-SHA256 headers and prevents duplicate processing via <span className="font-mono">external_event_id</span>.
                </p>
              </div>
              <StatusBadge status={stripeConfigured ? 'active' : 'pending'} />
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">{lang === 'so' ? 'Istuudiyaha' : 'Studio'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Qorshaha' : 'Plan'}</th>
                  <th className="py-3 px-4">{t('paymentProvider')}</th>
                  <th className="py-3 px-4">{t('transactionRef')}</th>
                  <th className="py-3 px-4 text-right">{lang === 'so' ? 'Cadadka' : 'Amount'}</th>
                  <th className="py-3 px-4">{lang === 'so' ? 'Xaaladda' : 'Status'}</th>
                  <th className="py-3 px-4 text-right">{lang === 'so' ? 'Go\'aan' : 'Verification'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {payments
                  .filter((p) => {
                    if (section === 'manual_verification') return p.method === 'manual';
                    if (section === 'online_transactions') return p.method === 'online';
                    return true;
                  })
                  .map((pay) => (
                    <tr key={pay.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{pay.studioName}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          {formatDate(pay.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-medium text-slate-800">{pay.planName}</div>
                        <div className="text-slate-400">{pay.billingModel}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 uppercase">
                        {pay.provider.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs text-slate-900">{pay.transactionRef}</div>
                        {pay.proofNote && (
                          <div className="text-xs text-slate-500 max-w-xs truncate">
                            {pay.proofNote}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900">
                        {formatMoney(pay.amountCents, pay.currency)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={pay.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        {pay.method === 'manual' && pay.status === 'pending' && isSuperAdmin ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              disabled={busyAction}
                              onClick={() => handleReviewPayment(pay.id, 'approved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-600 text-white rounded hover:bg-emerald-700"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{t('approve')}</span>
                            </button>
                            <button
                              disabled={busyAction}
                              onClick={() => setRejectTargetId(pay.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-red-200 text-red-700 rounded hover:bg-red-50"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{t('reject')}</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 font-mono">
                            {pay.reviewedAt ? formatDate(pay.reviewedAt) : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {rejectTargetId !== null && (
            <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
              <div className="bg-white border border-slate-200 rounded-xl p-6 w-full max-w-md space-y-4">
                <h3 className="text-base font-semibold text-slate-900">
                  {lang === 'so' ? 'Sababta Diidmada' : 'Reject Manual Payment'}
                </h3>
                <textarea
                  rows={3}
                  placeholder="Enter reason (e.g., Reference not found in EVC merchant statement)"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setRejectTargetId(null)}
                    className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    onClick={() => handleReviewPayment(rejectTargetId, 'rejected', rejectionReason)}
                    className="px-4 py-2 text-xs font-medium bg-red-600 text-white rounded-lg"
                  >
                    {t('reject')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 10. EVENT MANAGEMENT */}
      {section === 'events' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">{lang === 'so' ? 'Munaasabadda' : 'Event'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Istuudiyaha' : 'Studio'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Taariikhda' : 'Date'}</th>
                <th className="py-3 px-4 text-right">{lang === 'so' ? 'Sawirro' : 'Photos'}</th>
                <th className="py-3 px-4 text-right">{lang === 'so' ? 'Martida' : 'Guests'}</th>
                <th className="py-3 px-4 text-right">QR Scans</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Xaaladda' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{ev.title}</div>
                    <div className="font-mono text-xs text-slate-500">{ev.eventCode}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{ev.studioName}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">{ev.eventDate}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs">{ev.photoCount}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs">{ev.participantCount}</td>
                  <td className="py-3 px-4 text-right font-mono text-xs">{ev.scanCount}</td>
                  <td className="py-3 px-4">
                    <StatusBadge status={ev.subscriptionStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 11. STORAGE MANAGEMENT */}
      {section === 'storage' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {storageTenants.map((tenant) => {
            const pct = Math.min(
              100,
              Math.round((Number(tenant.storageUsedBytes) / Math.max(1, Number(tenant.storageLimitBytes))) * 100)
            );
            return (
              <div
                key={tenant.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-semibold text-slate-900">{tenant.studioName}</span>
                    <span className="font-mono text-xs text-slate-600">
                      {formatBytes(tenant.storageUsedBytes)} / {formatBytes(tenant.storageLimitBytes)} ({pct}%) ·{' '}
                      {tenant.photoCount} files
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        pct > 85 ? 'bg-red-600' : pct > 65 ? 'bg-amber-500' : 'bg-slate-900'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-2">
                  {editingStorageId === tenant.id ? (
                    <>
                      <input
                        type="number"
                        min="1"
                        value={storageGbValue}
                        onChange={(e) => setStorageGbValue(e.target.value)}
                        className="w-20 px-2.5 py-1 text-xs font-mono border border-slate-300 rounded"
                      />
                      <span className="text-xs text-slate-500">GB</span>
                      <button
                        onClick={() => handleSaveStorageLimit(tenant.id)}
                        className="px-3 py-1 text-xs font-medium bg-slate-900 text-white rounded"
                      >
                        {t('saveChanges')}
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => {
                        setEditingStorageId(tenant.id);
                        setStorageGbValue(
                          String(Math.round(Number(tenant.storageLimitBytes) / (1024 * 1024 * 1024)))
                        );
                      }}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      {lang === 'so' ? 'Beddel Xadka' : 'Adjust Limit'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 12. REVENUE REPORTS */}
      {section === 'revenue' && revenue && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">Total Settled Revenue</div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
                {formatMoney(revenue.summary.totalSettledCents)}
              </div>
              <div className="text-xs text-slate-500 mt-1 font-mono">
                {revenue.summary.transactionCount} verified transactions
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">Monthly Rental Revenue</div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
                {formatMoney(revenue.summary.monthlyTotalCents)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">Per-Event Revenue</div>
              <div className="text-2xl font-bold font-mono text-slate-900 mt-1.5">
                {formatMoney(revenue.summary.perEventTotalCents)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs text-slate-500">Pending Manual Queue</div>
              <div className="text-2xl font-bold font-mono text-amber-700 mt-1.5">
                {formatMoney(revenue.summary.pendingTotalCents)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-4">
              {lang === 'so' ? 'Dakhliga Hababka Lacag-bixinta' : 'Settled Revenue by Payment Provider'}
            </h3>
            <div className="space-y-3">
              {(revenue.byProvider || []).map((row: any) => {
                const max = Math.max(1, revenue.summary.totalSettledCents);
                const pct = Math.round((row.amountCents / max) * 100);
                return (
                  <div key={row.provider}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-mono uppercase text-slate-700">
                        {row.provider.replace('_', ' ')}
                      </span>
                      <span className="font-mono font-semibold text-slate-900">
                        {formatMoney(row.amountCents)} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-slate-900 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 13. SUPPORT TICKETS */}
      {section === 'tickets' && (
        <div className="space-y-4">
          {tickets.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              {t('noData')}
            </div>
          ) : (
            tickets.map((tk) => (
              <div key={tk.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 font-mono">
                      #{tk.id} · {tk.studioName || tk.requesterName} · {tk.category} · {tk.priority}
                    </div>
                    <h4 className="text-base font-semibold text-slate-900 mt-1">{tk.subject}</h4>
                  </div>
                  <StatusBadge status={tk.status} />
                </div>
                <p className="text-sm text-slate-600">{tk.description}</p>
                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Add internal/customer resolution note..."
                    value={ticketNoteMap[tk.id] ?? tk.resolutionNote ?? ''}
                    onChange={(e) =>
                      setTicketNoteMap({ ...ticketNoteMap, [tk.id]: e.target.value })
                    }
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleUpdateTicket(tk.id, 'in_progress')}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      {t('in_progress')}
                    </button>
                    <button
                      onClick={() => handleUpdateTicket(tk.id, 'resolved')}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
                    >
                      {t('resolved')}
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 14. NOTIFICATIONS */}
      {section === 'notifications' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">{t('noData')}</div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-5 flex items-start justify-between gap-4 ${
                  !n.isRead ? 'bg-slate-50/70' : ''
                }`}
              >
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {n.type} · {formatDate(n.createdAt)}
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900 mt-1">
                    {lang === 'so' ? n.titleSo : n.title}
                  </h4>
                  <p className="text-sm text-slate-600 mt-0.5">
                    {lang === 'so' ? n.messageSo : n.message}
                  </p>
                </div>
                {!n.isRead && (
                  <button
                    onClick={() => handleMarkNotificationRead(n.id)}
                    className="px-3 py-1 text-xs font-medium border border-slate-300 rounded-lg hover:bg-white shrink-0"
                  >
                    {lang === 'so' ? 'Akhri' : 'Mark Read'}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* 15. PLATFORM SETTINGS */}
      {section === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl space-y-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">{t('secSettings')}</h3>
            {settingsSaved && (
              <span className="text-xs font-medium text-emerald-700">
                {lang === 'so' ? 'Isbeddelka waa la kaydiyay' : 'Settings saved'}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { key: 'platform_name', label: 'Platform Display Name' },
              { key: 'support_email', label: 'Support Email' },
              { key: 'default_grace_period_days', label: 'Default Grace Period (Days)' },
              { key: 'expiry_reminder_days_before', label: 'Expiry Reminder Lead (Days)' },
              { key: 'default_storage_limit_gb', label: 'Default Storage Limit (GB)' },
              { key: 'auto_suspend_expired', label: 'Auto-Suspend Expired (true/false)' },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {field.label}
                </label>
                <input
                  type="text"
                  value={settings[field.key] || ''}
                  onChange={(e) => setSettings({ ...settings, [field.key]: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">{t('paymentInstructions')}</h4>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                EVC Plus Merchant Instructions
              </label>
              <input
                type="text"
                value={settings.evc_plus_merchant || ''}
                onChange={(e) => setSettings({ ...settings, evc_plus_merchant: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Zaad Service Merchant Instructions
              </label>
              <input
                type="text"
                value={settings.zaad_merchant || ''}
                onChange={(e) => setSettings({ ...settings, zaad_merchant: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Bank Transfer Instructions
              </label>
              <input
                type="text"
                value={settings.bank_transfer_instructions || ''}
                onChange={(e) =>
                  setSettings({ ...settings, bank_transfer_instructions: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyAction}
              className="px-5 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              {t('saveChanges')}
            </button>
          </div>
        </form>
      )}

      {/* 16. AUDIT LOGS */}
      {section === 'audit_logs' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                    {new Date(log.createdAt).toISOString().replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{log.actorEmail}</div>
                    <div className="font-mono text-slate-400">{log.actorRole}</div>
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-slate-800">{log.action}</td>
                  <td className="py-3 px-4 text-slate-700">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
