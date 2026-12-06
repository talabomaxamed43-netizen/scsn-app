import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  Camera,
  CheckSquare,
  CreditCard,
  FileText,
  Globe,
  HardDrive,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Repeat,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { LandingView } from './components/LandingView.tsx';
import { AdminSection, SuperAdminDashboard } from './components/SuperAdminDashboard.tsx';
import { PhotographerDashboard, PhotographerSection } from './components/PhotographerDashboard.tsx';
import { CustomerGalleryView } from './components/CustomerGalleryView.tsx';

function WorkspaceShell() {
  const {
    appUser,
    loading,
    lang,
    setLang,
    t,
    logout,
    availableTenants,
    selectedTenantId,
    setSelectedTenantId,
    unreadNotifications,
  } = useAuth();

  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const initialQrToken = urlParams.get('qrToken') || '';
  const initialEventCode = urlParams.get('eventCode') || '';
  const forceGallery = urlParams.get('view') === 'gallery' || Boolean(initialQrToken);

  const [workspaceMode, setWorkspaceMode] = useState<'admin' | 'photographer' | 'gallery'>('admin');
  const [adminSection, setAdminSection] = useState<AdminSection>('overview');
  const [photographerSection, setPhotographerSection] =
    useState<PhotographerSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        {t('loading')}
      </div>
    );
  }

  if (!appUser) {
    return (
      <LandingView
        initialQrToken={initialQrToken}
        initialEventCode={initialEventCode}
        forceGallery={forceGallery}
      />
    );
  }

  const isSuperAdmin = appUser.role === 'super_admin';
  const isSupportAdmin = appUser.role === 'support_admin';
  const isCustomer = appUser.role === 'customer';

  const activeMode: 'admin' | 'photographer' | 'gallery' = isCustomer
    ? 'gallery'
    : appUser.role === 'photographer'
    ? workspaceMode === 'gallery'
      ? 'gallery'
      : 'photographer'
    : isSupportAdmin
    ? workspaceMode === 'gallery'
      ? 'gallery'
      : 'admin'
    : workspaceMode;

  const adminNavItems: Array<{
    id: AdminSection;
    label: string;
    icon: React.ReactNode;
    superOnly?: boolean;
  }> = [
    { id: 'overview', label: t('secOverview'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'photographers', label: t('secPhotographers'), icon: <Camera className="w-4 h-4" /> },
    { id: 'customers', label: t('secCustomers'), icon: <Users className="w-4 h-4" /> },
    {
      id: 'subscriptions',
      label: t('secSubscriptions'),
      icon: <Repeat className="w-4 h-4" />,
      superOnly: true,
    },
    {
      id: 'monthly_plans',
      label: t('secMonthlyPlans'),
      icon: <Layers className="w-4 h-4" />,
      superOnly: true,
    },
    {
      id: 'per_event_plans',
      label: t('secPerEventPlans'),
      icon: <Calendar className="w-4 h-4" />,
      superOnly: true,
    },
    {
      id: 'payments',
      label: t('secPayments'),
      icon: <CreditCard className="w-4 h-4" />,
      superOnly: true,
    },
    {
      id: 'manual_verification',
      label: t('secManualVerify'),
      icon: <CheckSquare className="w-4 h-4" />,
      superOnly: true,
    },
    {
      id: 'online_transactions',
      label: t('secOnlineTx'),
      icon: <ShieldCheck className="w-4 h-4" />,
      superOnly: true,
    },
    { id: 'events', label: t('secEvents'), icon: <QrCode className="w-4 h-4" /> },
    {
      id: 'storage',
      label: t('secStorage'),
      icon: <HardDrive className="w-4 h-4" />,
      superOnly: true,
    },
    {
      id: 'revenue',
      label: t('secRevenue'),
      icon: <BarChart3 className="w-4 h-4" />,
      superOnly: true,
    },
    { id: 'tickets', label: t('secTickets'), icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'notifications', label: t('secNotifications'), icon: <Bell className="w-4 h-4" /> },
    {
      id: 'settings',
      label: t('secSettings'),
      icon: <Settings className="w-4 h-4" />,
      superOnly: true,
    },
    {
      id: 'audit_logs',
      label: t('secAuditLogs'),
      icon: <FileText className="w-4 h-4" />,
      superOnly: true,
    },
  ];

  const photographerNavItems: Array<{
    id: PhotographerSection;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'dashboard', label: t('phDashboard'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'billing', label: t('phBilling'), icon: <CreditCard className="w-4 h-4" /> },
    { id: 'events', label: t('phEvents'), icon: <QrCode className="w-4 h-4" /> },
    { id: 'participants', label: t('phParticipants'), icon: <Users className="w-4 h-4" /> },
    { id: 'photos', label: t('phPhotos'), icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'galleries', label: t('phGalleries'), icon: <Activity className="w-4 h-4" /> },
    { id: 'support', label: t('phSupport'), icon: <HelpCircle className="w-4 h-4" /> },
  ];

  const visibleAdminItems = adminNavItems.filter((item) => !item.superOnly || isSuperAdmin);

  const currentBreadcrumbTitle =
    activeMode === 'gallery'
      ? t('roleCustomer')
      : activeMode === 'photographer'
      ? photographerNavItems.find((i) => i.id === photographerSection)?.label || t('phDashboard')
      : visibleAdminItems.find((i) => i.id === adminSection)?.label || t('secOverview');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-slate-900">{t('brandName')}</span>
          <span className="font-mono text-[11px] text-slate-400">snp-photo</span>
        </div>

        {/* Workspace Mode Switcher */}
        {!isCustomer && (
          <div className="p-3 border-b border-slate-100 space-y-2">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              {(isSuperAdmin || isSupportAdmin) && (
                <button
                  onClick={() => setWorkspaceMode('admin')}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md whitespace-nowrap ${
                    activeMode === 'admin'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isSuperAdmin ? t('roleSuperAdmin') : 'Support'}
                </button>
              )}
              {(isSuperAdmin || appUser.role === 'photographer') && (
                <button
                  onClick={() => setWorkspaceMode('photographer')}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md whitespace-nowrap ${
                    activeMode === 'photographer'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'so' ? 'Istuudiyo' : 'Studio'}
                </button>
              )}
              {isSupportAdmin && (
                <button
                  onClick={() => setWorkspaceMode('gallery')}
                  className={`py-1.5 px-2 text-xs font-medium rounded-md whitespace-nowrap ${
                    activeMode === 'gallery'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Gallery
                </button>
              )}
            </div>

            {isSuperAdmin && activeMode === 'photographer' && availableTenants.length > 0 && (
              <select
                value={selectedTenantId ?? ''}
                onChange={(e) => setSelectedTenantId(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {availableTenants.map((tn) => (
                  <option key={tn.id} value={tn.id}>
                    {tn.studioName} ({tn.accountStatus})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {activeMode === 'admin' &&
            visibleAdminItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setAdminSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
                  adminSection === item.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadNotifications > 0 && (
                  <span className="font-mono text-[11px] opacity-80">{unreadNotifications}</span>
                )}
              </button>
            ))}

          {activeMode === 'photographer' &&
            photographerNavItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setPhotographerSection(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
                  photographerSection === item.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}

          {!isCustomer && (
            <button
              onClick={() => setWorkspaceMode('gallery')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors mt-2 border-t border-slate-100 pt-3 ${
                activeMode === 'gallery'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <QrCode className="w-4 h-4" />
              <span>{t('roleCustomer')}</span>
            </button>
          )}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="px-2 py-1">
            <div className="text-xs font-semibold text-slate-900 truncate">{appUser.fullName}</div>
            <div className="text-[11px] text-slate-500 truncate">{appUser.email}</div>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('signOut')}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-full bg-white h-full flex flex-col z-10 border-r border-slate-200">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-900">{t('brandName')}</span>
              <button onClick={() => setMobileMenuOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="p-3 flex-1 overflow-y-auto space-y-1">
              {(isSuperAdmin || isSupportAdmin) &&
                visibleAdminItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setWorkspaceMode('admin');
                      setAdminSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg ${
                      activeMode === 'admin' && adminSection === item.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              {(isSuperAdmin || appUser.role === 'photographer') && (
                <div className="pt-3 mt-3 border-t border-slate-200 space-y-1">
                  <div className="px-3 text-[11px] font-semibold text-slate-400">
                    {t('rolePhotographer')}
                  </div>
                  {photographerNavItems.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setWorkspaceMode('photographer');
                        setPhotographerSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg ${
                        activeMode === 'photographer' && photographerSection === item.id
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="p-3 border-t border-slate-200">
              <button
                onClick={logout}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg"
              >
                <LogOut className="w-4 h-4" />
                <span>{t('signOut')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>
                {activeMode === 'admin'
                  ? isSuperAdmin
                    ? t('roleSuperAdmin')
                    : t('roleSupportAdmin')
                  : activeMode === 'photographer'
                  ? t('rolePhotographer')
                  : t('roleCustomer')}
              </span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">{currentBreadcrumbTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setLang(lang === 'en' ? 'so' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'EN / SO' : 'SO / EN'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeMode === 'admin' && (
            <SuperAdminDashboard
              section={adminSection}
              onNavigateSection={(sec) => setAdminSection(sec)}
              onInspectTenant={async (tenantId) => {
                await setSelectedTenantId(tenantId);
                setWorkspaceMode('photographer');
                setPhotographerSection('dashboard');
              }}
            />
          )}

          {activeMode === 'photographer' && (
            <PhotographerDashboard
              section={photographerSection}
              onNavigateSection={(sec) => setPhotographerSection(sec)}
            />
          )}

          {activeMode === 'gallery' && (
            <CustomerGalleryView
              initialQrToken={initialQrToken}
              initialEventCode={initialEventCode}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceShell />
    </AuthProvider>
  );
}
