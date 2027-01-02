import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ArrowLeftRight,
  ShoppingBag,
  Truck,
  Building2,
  ClipboardList,
  Bell,
  BarChart3,
  BrainCircuit,
  Settings,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  Sparkles,
  ChevronRight,
  ScanLine,
  ArrowLeft,
  Trash2,
  MessageSquareHeart,
  WifiOff,
  RefreshCw,
  Download,
  CloudUpload,
} from 'lucide-react';
import { AppLogo } from '../ui/AppLogo';
import { IconTooltip } from '../ui/IconTooltip';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useOffline } from '../../context/OfflineContext';
import { Role } from '../../types/api';
import { cn } from '../../utils/format';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  managerOnly?: boolean;
  badge?: number;
}

export function AppShell() {
  const {
    user,
    settings,
    demo,
    canReturnToAccount,
    unseenAlerts,
    trashedCount,
    isManagerUp,
    enterDemo,
    exitDemo,
    switchDemoRole,
    logout,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const {
    isOnline,
    syncing,
    pendingSales,
    failedCount,
    canInstall,
    isIosInstallable,
    triggerInstall,
    openQueueModal,
    syncNow,
  } = useOffline();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const navGroups: { heading: string; items: NavItem[] }[] = [
    {
      heading: 'Operations',
      items: [
        { to: '/', label: 'Dashboard', icon: <LayoutDashboard className="w-[18px] h-[18px]" /> },
        { to: '/sales', label: 'Sales Counter', icon: <ShoppingBag className="w-[18px] h-[18px]" /> },
        { to: '/products', label: 'Products', icon: <Package className="w-[18px] h-[18px]" /> },
        { to: '/stock', label: 'Stock Ledger', icon: <ArrowLeftRight className="w-[18px] h-[18px]" /> },
      ],
    },
    {
      heading: 'Supply Chain',
      items: [
        {
          to: '/purchases',
          label: isManagerUp ? 'Purchases' : 'Receiving Dock',
          icon: <Truck className="w-[18px] h-[18px]" />,
        },
        { to: '/dealers', label: 'Dealers', icon: <Building2 className="w-[18px] h-[18px]" /> },
        { to: '/tasks', label: 'Tasks', icon: <ClipboardList className="w-[18px] h-[18px]" /> },
        {
          to: '/alerts',
          label: 'Alerts',
          icon: <Bell className="w-[18px] h-[18px]" />,
          badge: unseenAlerts,
        },
      ],
    },
    {
      heading: 'Insights & Admin',
      items: [
        { to: '/analysis', label: 'Analysis', icon: <BrainCircuit className="w-[18px] h-[18px]" />, managerOnly: true },
        { to: '/reports', label: 'Reports & PDF', icon: <BarChart3 className="w-[18px] h-[18px]" />, managerOnly: true },
        { to: '/settings', label: 'Team & Settings', icon: <Settings className="w-[18px] h-[18px]" /> },
        { to: '/feedback', label: 'Help us build better', icon: <MessageSquareHeart className="w-[18px] h-[18px]" /> },
      ],
    },
  ];

  const pageTitles: Record<string, string> = {
    '/': 'Dashboard Overview',
    '/sales': 'Sales Counter & Receipts',
    '/products': 'Product Catalog',
    '/stock': 'Stock Movement Ledger',
    '/purchases': isManagerUp ? 'Purchase Orders' : 'Receiving Dock',
    '/dealers': 'Suppliers & Dealers',
    '/tasks': 'Operations & Reorder Tasks',
    '/alerts': 'Low-Stock & Expiry Alerts',
    '/analysis': 'AI Business Analysis',
    '/reports': 'Profitability & PDF Exports',
    '/settings': 'Team & Business Settings',
    '/feedback': 'Help Us Build Better',
  };

  const currentTitle = pageTitles[location.pathname] ?? 'Inventory App';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#073126] dark:bg-[#091612] text-[#d9ebe4] border-r border-forest-900/80 dark:border-[#193027]">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <AppLogo size="md" />
          <div className="min-w-0">
            <p className="text-sm font-extrabold tracking-tight text-white truncate">Inventory App</p>
            <p className="text-[11px] text-forest-200/75 truncate">{settings?.name || 'Stock & Ledger'}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-forest-200 hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation with Option 1 Antique-Gold Active Rail */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) => !item.managerOnly || isManagerUp);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.heading}>
              <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-forest-300/60">
                {group.heading}
              </p>
              <div className="space-y-1">
                {visibleItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 border-l-[3px]',
                        isActive
                          ? 'border-gold-400 bg-gradient-to-r from-gold-500/20 via-forest-600/80 to-forest-700/70 text-white shadow-sm shadow-black/20 font-semibold'
                          : 'border-transparent text-[#b7d6ca] hover:text-white hover:bg-white/[0.07]'
                      )
                    }
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && item.badge > 0 ? (
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-gold-400 text-[#1b1405] tabular-nums">
                        {item.badge}
                      </span>
                    ) : null}
                  </NavLink>
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Post-signup Demo Switch + Install App + User Footer */}
      <div className="p-3 border-t border-white/10 space-y-2">
        {(canInstall || isIosInstallable) && (
          <button
            type="button"
            onClick={() => {
              void triggerInstall();
              setMobileOpen(false);
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 border border-emerald-400/35 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-300" />
            Install App on Phone
          </button>
        )}
        {!demo && (
          <button
            type="button"
            onClick={async () => {
              await enterDemo('OWNER');
              setMobileOpen(false);
              navigate('/');
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-bold bg-gold-500/15 hover:bg-gold-500/25 text-gold-200 border border-gold-400/30 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-gold-400" />
            Try Interactive Demo
          </button>
        )}

        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.05]">
          <div className="w-9 h-9 rounded-xl bg-forest-500/30 border border-forest-400/40 flex items-center justify-center text-xs font-bold text-forest-100 shrink-0">
            {(user?.name || 'U')
              .split(' ')
              .map((w) => w[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">{user?.name}</p>
            <p className="text-[11px] text-forest-300/80 font-medium">{user?.role} · NGN (₦)</p>
          </div>
          <IconTooltip label="Sign Out">
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              aria-label="Sign Out"
              className="p-1.5 rounded-lg text-forest-200/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </IconTooltip>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f3f7f5] dark:bg-[#060f0c]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30">{SidebarContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">{SidebarContent}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Demo mode banner */}
        {demo && (
          <div className="bg-gradient-to-r from-forest-800 via-forest-700 to-teal-800 text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-gold-300 shrink-0" />
              <span>
                <strong>Interactive Demo Mode</strong> (Pereowei Mart · NGN) — Switch role:
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['OWNER', 'MANAGER', 'STAFF'] as Role[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => switchDemoRole(r)}
                  className={cn(
                    'px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-all',
                    user?.role === r
                      ? 'bg-gold-400 text-[#1b1405]'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  )}
                >
                  {r}
                </button>
              ))}
              <button
                type="button"
                onClick={async () => {
                  await exitDemo();
                  if (!canReturnToAccount) navigate('/login');
                }}
                className="ml-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white text-forest-900 hover:bg-forest-100 transition-colors"
              >
                <ArrowLeft className="w-3 h-3" />
                {canReturnToAccount ? 'Back to My Business' : 'Exit Demo'}
              </button>
            </div>
          </div>
        )}

        {/* Offline & Pending Sync Status Banner */}
        {!demo && (!isOnline || pendingSales.length > 0) && (
          <div
            className={cn(
              'px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border-b',
              !isOnline
                ? 'bg-amber-950/90 text-amber-100 border-amber-800/60'
                : failedCount > 0
                ? 'bg-terracotta-700 text-white border-terracotta-600'
                : 'bg-forest-800 text-emerald-50 border-forest-700'
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              {!isOnline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>
                    <strong>Offline Mode</strong> — Showing cached stock. Sales made now are queued on this device
                    {pendingSales.length > 0 ? ` (${pendingSales.length} queued)` : ''}.
                  </span>
                </>
              ) : (
                <>
                  <CloudUpload className="w-3.5 h-3.5 text-gold-300 shrink-0" />
                  <span>
                    <strong>
                      {pendingSales.length} offline sale{pendingSales.length === 1 ? '' : 's'}
                    </strong>{' '}
                    {failedCount > 0 ? `(${failedCount} need review)` : 'ready to sync to server.'}
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {isOnline && pendingSales.length > 0 && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void syncNow(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gold-400 text-[#1b1405] hover:bg-gold-300 disabled:opacity-60 transition-colors"
                >
                  <RefreshCw className={cn('w-3 h-3', syncing && 'animate-spin')} />
                  {syncing ? 'Syncing...' : 'Sync Now'}
                </button>
              )}
              {pendingSales.length > 0 && (
                <button
                  type="button"
                  onClick={openQueueModal}
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white transition-colors"
                >
                  View Queue ({pendingSales.length})
                </button>
              )}
            </div>
          </div>
        )}

        {/* Topbar with Option 3 Persistent Quick Action Dock */}
        <header className="sticky top-0 z-20 h-16 glass-header px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl text-[#314a40] dark:text-[#b4cdc2] hover:bg-forest-50 dark:hover:bg-forest-950"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-forest-100 dark:bg-forest-900/70 text-[11px] font-mono font-bold text-forest-800 dark:text-forest-300">
                NGN ₦
              </span>
              <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-[#8ba599]" />
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-[#0d1e17] dark:text-[#edf6f2] truncate">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Persistent Quick Action Dock */}
            <div className="hidden md:flex items-center gap-1.5 p-1 rounded-xl bg-[#eef4f1] dark:bg-[#0e1f19] border border-[#d4e1da] dark:border-[#1c352b]">
              {isManagerUp && (
                <button
                  type="button"
                  onClick={() => navigate('/products?scan=1')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-gold-100 dark:bg-amber-950/60 text-gold-700 dark:text-amber-300 hover:bg-gold-200/80 dark:hover:bg-amber-900/60 transition-colors"
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  Scan Label
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/sales')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white transition-colors"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                New Sale
              </button>
            </div>

            {isManagerUp && (
              <IconTooltip label={trashedCount > 0 ? `Trash (${trashedCount})` : 'Trash'} position="bottom">
                <button
                  type="button"
                  onClick={() => navigate('/products?trash=1')}
                  aria-label="Trash"
                  className="relative p-2.5 rounded-xl border border-[#d6e2dc] dark:border-[#1f392f] bg-white dark:bg-[#0d1b16] text-[#354c42] dark:text-[#a8c2b7] hover:text-terracotta-600 hover:border-terracotta-400 transition-colors"
                >
                  <Trash2 className="w-[18px] h-[18px]" />
                  {trashedCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-terracotta-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {trashedCount > 99 ? '99+' : trashedCount}
                    </span>
                  )}
                </button>
              </IconTooltip>
            )}

            <IconTooltip label="Alerts" position="bottom">
              <button
                type="button"
                onClick={() => navigate('/alerts')}
                className="relative p-2.5 rounded-xl border border-[#d6e2dc] dark:border-[#1f392f] bg-white dark:bg-[#0d1b16] text-[#354c42] dark:text-[#a8c2b7] hover:border-forest-500 transition-colors"
                aria-label="Alerts"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unseenAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-terracotta-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unseenAlerts > 99 ? '99+' : unseenAlerts}
                  </span>
                )}
              </button>
            </IconTooltip>

            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#d6e2dc] dark:border-[#1f392f] bg-white dark:bg-[#0d1b16] text-xs font-semibold text-[#294036] dark:text-[#c7ded4] hover:border-forest-500 transition-all"
              aria-label="Toggle light and dark theme"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-gold-400" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-forest-700" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Main page content (extra bottom clearance on mobile for the bottom navigation bar) */}
        <main className="flex-1 p-3.5 sm:p-5 lg:p-6 pb-24 lg:pb-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>

        {/* Native-feel Mobile Bottom Navigation Bar (< lg) */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#08130f]/95 backdrop-blur-md border-t border-[#d4e1da] dark:border-[#1c352b] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
            {[
              { to: '/', label: 'Home', icon: <LayoutDashboard className="w-5 h-5" />, end: true },
              { to: '/sales', label: 'Sell', icon: <ShoppingBag className="w-5 h-5" />, end: false },
              { to: '/products', label: 'Products', icon: <Package className="w-5 h-5" />, end: false },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors',
                    isActive
                      ? 'text-forest-700 dark:text-gold-400 font-bold'
                      : 'text-[#5b7368] dark:text-[#86a497]'
                  )
                }
              >
                {item.icon}
                <span>{item.label}</span>
              </NavLink>
            ))}

            {isManagerUp ? (
              <button
                type="button"
                onClick={() => navigate('/products?scan=1')}
                className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-gold-700 dark:text-amber-300"
              >
                <ScanLine className="w-5 h-5" />
                <span>Scan</span>
              </button>
            ) : (
              <NavLink
                to="/alerts"
                className={({ isActive }) =>
                  cn(
                    'relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors',
                    isActive
                      ? 'text-forest-700 dark:text-gold-400 font-bold'
                      : 'text-[#5b7368] dark:text-[#86a497]'
                  )
                }
              >
                <Bell className="w-5 h-5" />
                <span>Alerts</span>
              </NavLink>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#5b7368] dark:text-[#86a497]"
            >
              <Menu className="w-5 h-5" />
              <span>Menu</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
