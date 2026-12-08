import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  Tags, 
  FileText, 
  Search, 
  Plus, 
  LogOut, 
  Menu, 
  X, 
  Loader2, 
  AlertTriangle, 
  ArrowLeftRight, 
  ShieldAlert, 
  UserCheck,
  Shield,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Users,
  History,
  MessageSquare,
  Clock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Dashboard from './views/Dashboard';
import Inventory from './views/Inventory';
import PurchaseOrders from './views/PurchaseOrders';
import Categories from './views/Categories';
import Reports from './views/Reports';
import StockMovements from './views/StockMovements';
import UserManagement from './views/UserManagement';
import ActivityLogs from './views/ActivityLogs';
import GuestOrders from './views/GuestOrders';
import ForcedChangePasswordModal from './components/ForcedChangePasswordModal';
import InactivityTimeoutModal from './components/InactivityTimeoutModal';
import { useInactivityTimeout } from './hooks/useInactivityTimeout';
import { View, AppUser } from './types';
import { authService } from './services/dataService';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { cn } from './lib/utils';
import SakaHomesLogo from './components/SakaHomesLogo';
import AccessDeniedModal from './components/AccessDeniedModal';
import loginBg from './assets/login-bg.jpg';

export default function App() {
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<View>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [shouldOpenAddModal, setShouldOpenAddModal] = useState(false);
  const [selectedIssueItemId, setSelectedIssueItemId] = useState<string | null>(null);

  const [accessDeniedModalOpen, setAccessDeniedModalOpen] = useState(false);
  const [accessDeniedAction, setAccessDeniedAction] = useState<string | undefined>(undefined);

  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  useEffect(() => {
    // Check cached session and verify active token with backend
    const initializeAuth = async () => {
      try {
        const cached = authService.getCurrentUser();
        const explicitLogout = sessionStorage.getItem('saka_explicit_logout');

        if (cached) {
          setAppUser(cached);
          const verified = await authService.verifySession();
          if (verified) {
            setAppUser(verified);
          } else {
            setAppUser(null);
          }
        } else if (!explicitLogout) {
          const verified = await authService.verifySession();
          if (verified) {
            setAppUser(verified);
          } else if (supabase && isSupabaseConfigured) {
            const { data } = await supabase.auth.getSession();
            if (data.session?.access_token) {
              const user = await authService.syncSupabaseSession(data.session.access_token);
              if (user) setAppUser(user);
            }
          }
        }
      } catch (err) {
        console.warn('Auth initialization notice:', err);
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();

    // Supabase real-time auth state listener
    let unsubscribe: (() => void) | undefined;
    if (supabase && isSupabaseConfigured) {
      const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'SIGNED_OUT') {
          setAppUser(null);
          return;
        }
        if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED') && session?.access_token) {
          try {
            const user = await authService.syncSupabaseSession(session.access_token);
            if (user) setAppUser(user);
          } catch (err) {
            console.warn('Supabase session sync notice:', err);
          }
        }
      });
      unsubscribe = () => authListener.subscription.unsubscribe();
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  useEffect(() => {
    const handleAccessDeniedEvent = (e: any) => {
      setAccessDeniedAction(e.detail?.message || 'perform administrative changes');
      setAccessDeniedModalOpen(true);
    };

    const handleAuthExpiredEvent = (e: any) => {
      setAppUser(null);
      setAuthError(e.detail?.message || 'Your session has expired. Please sign in again.');
    };

    window.addEventListener('saka:access_denied', handleAccessDeniedEvent);
    window.addEventListener('saka:auth_expired', handleAuthExpiredEvent);

    return () => {
      window.removeEventListener('saka:access_denied', handleAccessDeniedEvent);
      window.removeEventListener('saka:auth_expired', handleAuthExpiredEvent);
    };
  }, []);

  const triggerAccessDenied = (actionName?: string) => {
    setAccessDeniedAction(actionName);
    setAccessDeniedModalOpen(true);
  };

  const handlePostgresAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usernameInput || !passwordInput) {
      setAuthError('Please enter both username/email and password.');
      return;
    }
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      sessionStorage.removeItem('saka_explicit_logout');
      localStorage.setItem('saka_last_activity_timestamp', Date.now().toString());
      const user = await authService.login(usernameInput, passwordInput);
      setAppUser(user);
    } catch (error: any) {
      console.error('Login Error:', error);
      setAuthError(error?.message || 'Invalid login credentials. Please verify your email and password.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleNavigate = (view: View) => {
    setActiveView(view);
    if (view !== 'stock-movements') {
      setSelectedIssueItemId(null);
    }
  };

  const handleLogout = (isManual = true) => {
    sessionStorage.setItem('saka_explicit_logout', 'true');
    localStorage.removeItem('saka_last_activity_timestamp');
    authService.logout();
    setAppUser(null);
    handleNavigate('dashboard');
    if (!isManual) {
      setAuthError('You have been logged out due to inactivity for security reasons. Please sign in to resume.');
    }
  };

  const handleInactivityLogout = React.useCallback(() => {
    handleLogout(false);
  }, []);

  // 15 minutes of inactivity threshold with 60-second warning countdown modal
  const { isWarning: isInactivityWarning, remainingSeconds: inactivitySeconds, resetTimer: resetInactivityTimer } = useInactivityTimeout({
    timeoutMs: 15 * 60 * 1000,
    warningMs: 60 * 1000,
    onTimeout: handleInactivityLogout,
    enabled: Boolean(appUser)
  });

  const handleGlobalAdd = () => {
    if (appUser?.role !== 'ADMIN' && appUser?.role !== 'MANAGER') {
      triggerAccessDenied('add new material items');
      return;
    }
    if (activeView !== 'inventory') {
      handleNavigate('inventory');
      setTimeout(() => setShouldOpenAddModal(true), 100);
    } else {
      setShouldOpenAddModal(true);
    }
  };

  const allNavItems = [
    { id: 'dashboard' as View, label: 'Dashboard', icon: LayoutDashboard },
    { id: 'orders' as View, label: 'Orders', icon: MessageSquare },
    { id: 'inventory' as View, label: 'Inventory', icon: Package },
    { id: 'stock-movements' as View, label: 'Stock movements', icon: ArrowLeftRight },
    { id: 'purchase-orders' as View, label: 'Purchase orders', icon: ShoppingCart },
    { id: 'categories' as View, label: 'Categories', icon: Tags },
    { id: 'reports' as View, label: 'Reports', icon: FileText },
    { id: 'activity-logs' as View, label: 'Activity log', icon: History },
    { id: 'users' as View, label: 'User accounts', icon: Users },
  ];

  // RBAC Filtered Navigation Items
  const navItems = allNavItems.filter((item) => {
    // Only Admin can see and manage User Accounts
    if (item.id === 'users') {
      return appUser?.role === 'ADMIN';
    }
    if (item.id === 'activity-logs') {
      return appUser?.role === 'ADMIN' || appUser?.role === 'MANAGER';
    }
    if (item.id === 'stock-movements' || item.id === 'purchase-orders' || item.id === 'categories' || item.id === 'reports') {
      return appUser?.role === 'ADMIN' || appUser?.role === 'MANAGER';
    }
    return true;
  });


  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-6 min-h-screen bg-[#FAF8F5]">
        <SakaHomesLogo size="lg" showSubtitle />
        <Loader2 className="w-5 h-5 animate-spin text-stone-400" />
      </div>
    );
  }

  if (!appUser) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col lg:flex-row relative overflow-hidden">
        {/* Left: building photo with the product statement on its calm lower area */}
        <div className="hidden lg:flex lg:w-7/12 relative overflow-hidden flex-col p-12 text-white">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${loginBg})` }}
          />
          {/* Neutral scrim for legibility, dark at the bottom where the text sits */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20" />

          <div className="relative z-10">
            <SakaHomesLogo variant="white" size="lg" showSubtitle />
          </div>

          <div className="relative z-10 mt-auto space-y-4 max-w-lg pb-12">
            <h1 className="text-4xl xl:text-5xl font-medium tracking-[-0.02em] text-white leading-[1.08]">
              Building materials, tracked from warehouse to site
            </h1>
            <p className="text-base leading-relaxed text-white/75">
              Stock levels, site dispatches and purchase orders for Saka Homes projects in one place
            </p>
          </div>

          <div className="relative z-10 text-[13px] text-white/60 flex items-center justify-between">
            <span>© {new Date().getFullYear()} Saka Homes Construction & Real Estate Development Ltd</span>
            <span>Accra, Ghana</span>
          </div>
        </div>

        {/* Right: sign-in form */}
        <div className="w-full lg:w-5/12 flex items-center justify-center p-4 sm:p-8 lg:p-12 bg-[#FAF8F5] min-h-screen relative">
          {/* Photo watermark only on small screens, where the photo panel is hidden */}
          <div
            className="absolute inset-0 bg-cover bg-center opacity-[0.08] lg:hidden pointer-events-none"
            style={{ backgroundImage: `url(${loginBg})` }}
          />
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-sm w-full bg-white rounded-2xl border border-stone-900/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.06)] p-6 sm:p-8 space-y-6 relative z-10"
          >
            <div className="space-y-4">
              <div className="lg:hidden">
                <SakaHomesLogo size="md" showSubtitle />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-medium text-stone-900">Sign in</h2>
                <p className="text-sm text-stone-500">
                  Use the account your administrator set up for you. Your role (Admin, Manager or Guest) decides what you can see and change.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <form onSubmit={handlePostgresAuth} className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="login-username" className="block text-[13px] font-medium text-stone-700">
                    Username or email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
                    <input
                      id="login-username"
                      type="text"
                      required
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      autoComplete="username"
                      className="w-full h-10 pl-9 pr-3 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="login-password" className="block text-[13px] font-medium text-stone-700">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      autoComplete="current-password"
                      className="w-full h-10 pl-9 pr-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-stone-400 hover:text-stone-700 transition-colors"
                      title={showPassword ? "Hide password" : "Show password"}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.5} /> : <Eye className="w-4 h-4" strokeWidth={1.5} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoggingIn}
                  className="w-full h-10 bg-[#E54818] text-white rounded-lg text-sm font-medium hover:bg-[#C83A0F] active:scale-[0.98] transition-[background-color,transform] flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isLoggingIn ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Signing in</span>
                    </>
                  ) : (
                    <span>Sign in</span>
                  )}
                </button>
              </form>

              {authError && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    "p-3 rounded-lg text-[13px] flex items-start gap-2 border",
                    authError.includes('inactivity')
                      ? "bg-amber-50 border-amber-900/10 text-amber-900"
                      : "bg-red-50 border-red-900/10 text-red-800"
                  )}
                >
                  {authError.includes('inactivity') ? (
                    <Clock className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                  )}
                  <p className="leading-5">{authError}</p>
                </motion.div>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  if (appUser.mustChangePassword) {
    return (
      <div className="min-h-screen bg-[#FAF8F5]">
        <ForcedChangePasswordModal
          user={appUser}
          onPasswordChanged={(updatedUser) => {
            setAppUser(updatedUser);
          }}
          onLogout={handleLogout}
        />
      </div>
    );
  }

  const roleLabel = appUser.role === 'ADMIN' ? 'Admin' : appUser.role === 'MANAGER' ? 'Manager' : 'Guest, read only';

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#FAF8F5] text-stone-900 font-sans antialiased">
      {/* Mobile menu button */}
      {!sidebarOpen && (
        <button
          onClick={() => setSidebarOpen(true)}
          aria-label="Open menu"
          className="lg:hidden fixed bottom-6 right-6 z-50 w-12 h-12 bg-[#15131D] text-white rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.18)] flex items-center justify-center active:scale-[0.97] transition-transform"
        >
          <Menu className="w-5 h-5" strokeWidth={1.5} />
        </button>
      )}

      {/* Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            {/* Mobile backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-black/50 z-40 lg:hidden"
            />

            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="fixed lg:static top-0 left-0 z-50 lg:z-auto w-64 h-[100dvh] max-h-[100dvh] lg:h-full lg:max-h-full bg-[#15131D] text-[#ECEAF2] border-r border-white/[0.06] flex flex-col print:hidden overflow-hidden shrink-0"
            >
              {/* Brand */}
              <div className="h-16 px-4 flex items-center justify-between shrink-0">
                <SakaHomesLogo variant="white" size="md" showSubtitle />
                <button
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close menu"
                  className="lg:hidden p-1.5 rounded-md text-[#A8A5B6] hover:text-white hover:bg-white/[0.06] transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Location tag (signature: docket-style mono tag) */}
              <div className="px-4 pb-4 shrink-0">
                <div className="h-9 px-3 rounded-lg border border-white/[0.08] flex items-center justify-between text-[13px]">
                  <span className="text-[#ECEAF2]">Central warehouse</span>
                  <span className="font-mono text-xs text-[#A8A5B6] border border-white/[0.12] rounded px-1.5 leading-5">Accra</span>
                </div>
              </div>

              {/* Navigation */}
              <nav className="flex-1 px-2 overflow-y-auto min-h-0 overscroll-contain" aria-label="Main">
                <p className="px-3 mb-2 text-xs text-[#858293]">Navigation</p>
                <div className="space-y-0.5">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleNavigate(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                          "w-full h-9 flex items-center gap-2.5 px-3 rounded-lg text-sm transition-colors",
                          isActive
                            ? "bg-white/[0.08] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                            : "text-[#A8A5B6] hover:bg-white/[0.04] hover:text-[#ECEAF2]"
                        )}
                      >
                        <Icon className={cn("w-4 h-4 shrink-0", isActive ? "text-[#E54818]" : "text-[#858293]")} strokeWidth={1.5} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </nav>

              {/* Account */}
              <div className="p-3 border-t border-white/[0.06] shrink-0 pb-[max(1rem,calc(env(safe-area-inset-bottom)+0.75rem))] lg:pb-3">
                <div className="flex items-center gap-2.5 px-1">
                  <div className="w-8 h-8 rounded-lg bg-white/[0.08] flex items-center justify-center text-[13px] font-medium text-[#ECEAF2] shrink-0">
                    {appUser.username[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] text-[#ECEAF2] truncate">{appUser.fullName}</p>
                    <p className="text-xs text-[#858293] truncate">{roleLabel}</p>
                  </div>
                  <button
                    id="sidebar-sign-out-btn"
                    onClick={() => handleLogout(true)}
                    title="Sign out"
                    aria-label="Sign out"
                    className="p-2 rounded-md text-[#A8A5B6] hover:text-white hover:bg-white/[0.06] transition-colors"
                  >
                    <LogOut className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto">
        <header className="sticky top-0 z-30 h-16 shrink-0 bg-[#FAF8F5] border-b border-stone-900/[0.08] px-4 sm:px-6 flex items-center print:hidden">
          <div className="w-full flex items-center justify-between gap-3">
            <div className="flex-1 flex items-center gap-2">
              {!sidebarOpen && (
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="p-2 rounded-lg text-stone-600 hover:bg-stone-900/[0.05] transition-colors shrink-0"
                  title="Open menu"
                  aria-label="Open menu"
                >
                  <Menu className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" strokeWidth={1.5} />
                <input
                  type="search"
                  placeholder="Search"
                  aria-label="Search materials and orders"
                  className="w-full h-9 bg-white border border-stone-900/[0.10] rounded-lg pl-9 pr-3 text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors placeholder:text-stone-400"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleGlobalAdd}
                className="h-9 flex items-center gap-1.5 px-3 sm:px-4 bg-[#E54818] text-white rounded-lg text-sm font-medium hover:bg-[#C83A0F] active:scale-[0.98] transition-[background-color,transform]"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span className="hidden sm:inline">New item</span>
              </button>

              <button
                id="header-sign-out-btn"
                onClick={() => handleLogout(true)}
                className="h-9 px-2.5 sm:px-3 rounded-lg border border-stone-900/[0.10] bg-white text-stone-700 hover:bg-stone-50 transition-colors flex items-center gap-1.5"
                title="Sign out"
              >
                <LogOut className="w-4 h-4 text-stone-500 shrink-0" strokeWidth={1.5} />
                <span className="hidden md:inline text-sm">Sign out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Dynamic View Viewport */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              {activeView === 'dashboard' && (
                <Dashboard 
                  searchQuery={searchQuery} 
                  setActiveView={handleNavigate} 
                  userRole={appUser.role} 
                  onAccessDenied={triggerAccessDenied} 
                />
              )}
              {activeView === 'orders' && (
                <GuestOrders 
                  currentUser={appUser} 
                  userRole={appUser.role} 
                  searchQuery={searchQuery} 
                  onNavigate={handleNavigate} 
                />
              )}
              {activeView === 'inventory' && (
                <Inventory 
                  searchQuery={searchQuery} 
                  forceOpenModal={shouldOpenAddModal} 
                  onModalClose={() => setShouldOpenAddModal(false)}
                  onIssueItem={(id) => {
                    setSelectedIssueItemId(id);
                    setActiveView('stock-movements');
                  }}
                  userRole={appUser.role}
                  currentUser={appUser}
                  onAccessDenied={triggerAccessDenied}
                />
              )}
              {activeView === 'stock-movements' && (
                <StockMovements 
                  searchQuery={searchQuery} 
                  initialSelectedItemId={selectedIssueItemId}
                  onClearInitialSelectedItemId={() => setSelectedIssueItemId(null)}
                  userRole={appUser.role}
                  currentUser={appUser}
                  onAccessDenied={triggerAccessDenied}
                />
              )}
              {activeView === 'purchase-orders' && (
                <PurchaseOrders searchQuery={searchQuery} userRole={appUser.role} currentUser={appUser} onAccessDenied={triggerAccessDenied} />
              )}
              {activeView === 'categories' && (
                <Categories searchQuery={searchQuery} userRole={appUser.role} currentUser={appUser} onAccessDenied={triggerAccessDenied} />
              )}
              {activeView === 'reports' && (appUser.role === 'ADMIN' || appUser.role === 'MANAGER') && (
                <Reports searchQuery={searchQuery} currentUser={appUser} />
              )}
              {activeView === 'activity-logs' && (appUser.role === 'ADMIN' || appUser.role === 'MANAGER') && (
                <ActivityLogs currentUser={appUser} onAccessDenied={triggerAccessDenied} />
              )}
              {activeView === 'users' && appUser.role === 'ADMIN' && (
                <UserManagement currentUser={appUser} onAccessDenied={triggerAccessDenied} />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Access Denied Modal Popup */}
      <AccessDeniedModal
        isOpen={accessDeniedModalOpen}
        onClose={() => setAccessDeniedModalOpen(false)}
        actionName={accessDeniedAction}
      />

      {/* Inactivity Security Timeout Warning Modal */}
      <InactivityTimeoutModal
        isOpen={isInactivityWarning}
        remainingSeconds={inactivitySeconds}
        onStayLoggedIn={resetInactivityTimer}
        onLogout={() => handleLogout(true)}
      />
    </div>
  );
}

