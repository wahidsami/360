import React, { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import {
  LayoutDashboard, Users, Briefcase, FileText, ShieldCheck, Accessibility,
  Settings, Bell, Search, LogOut, Menu, X, ChevronRight, Globe, ClipboardList, Calendar, History
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Role, isInternalRole } from '../types';
import { DateTimeDisplay } from './DateTimeDisplay';
import { SearchResults } from './SearchResults';
import { NotificationsDrawer } from './NotificationsDrawer';
import { OnboardingWizard } from './OnboardingWizard';
import { ChangelogModal } from './ChangelogModal';
import { SemanticBrowser } from './accessibility/SemanticBrowser';
import { SpokenGuidanceBridge } from './accessibility/SpokenGuidanceBridge';
import { GlobalSpeechControls } from './accessibility/GlobalSpeechControls';
import { api } from '../services/api';
import { speechGuidance } from '../accessibility/speechGuidance';
import { observeTableNavigation, TableNavigationMessages, TableNavigationRegistration } from '../accessibility/tableNavigation';
import { accessibilityPreferences } from '../accessibility/accessibilityPreferences';
import { markAccessibilityPreferencesPersisted } from '../accessibility/accessibilityPreferencePersistence';

const API_WS_URL = import.meta.env.VITE_API_URL || '';

const hexToHslTuple = (hex: string): string | null => {
  const cleaned = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(cleaned)) return null;
  const full = cleaned.length === 3 ? cleaned.split('').map((c) => c + c).join('') : cleaned;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
};

const SidebarItem = ({ to, icon: Icon, label, onClick, isCollapsed }: any) => (
  <NavLink
    to={to}
    onClick={onClick}
    title={isCollapsed ? label : undefined}
    className={({ isActive }) => `
      flex items-center ${isCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-3'} rounded-xl transition-all duration-300 group
      ${isActive
        ? 'bg-gradient-to-r from-cyan-50 to-blue-50 border-l-4 border-cyan-500 text-cyan-600 shadow-sm'
        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200'}
    `}
  >
    {({ isActive }) => (
      <>
        <Icon className={`w-5 h-5 shrink-0 transition-transform group-hover:scale-110 group-hover:rotate-3 ${isActive ? 'text-cyan-500' : ''}`} />
        <span className={isCollapsed ? 'sr-only' : 'font-bold text-sm truncate'}>{label}</span>
        {!isCollapsed && <ChevronRight className="w-4 h-4 shrink-0 -mr-1 ml-auto opacity-0 group-hover:opacity-100 transition-opacity rtl:rotate-180" />}
      </>
    )}
  </NavLink>
);

const SidebarSectionLabel = ({ label, isCollapsed }: { label: string; isCollapsed: boolean }) => {
  if (isCollapsed) return <div className="h-3" />;
  return (
    <div className="px-4 pt-4 pb-2">
      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">{label}</p>
    </div>
  );
};

export const Layout: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [semanticBrowserOpen, setSemanticBrowserOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const tableNavigationRef = useRef<TableNavigationRegistration | null>(null);
  const accessibilitySnapshot = useSyncExternalStore(accessibilityPreferences.subscribe, accessibilityPreferences.getSnapshot, accessibilityPreferences.getSnapshot);
  const assistantEnabled = accessibilitySnapshot.preferences.assistantEnabled;
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarCloseButtonRef = useRef<HTMLButtonElement>(null);
  const focusNavigationOnOpenRef = useRef(false);

  useEffect(() => {
    let active = true;
    accessibilityPreferences.reset();
    if (!user?.id) {
      markAccessibilityPreferencesPersisted(null);
      return () => { active = false; };
    }
    api.me.getDashboardPreferences().then((preferences) => {
      if (!active) return;
      accessibilityPreferences.hydrate(preferences?.accessibility);
      markAccessibilityPreferencesPersisted(preferences?.accessibility);
    }).catch(() => {
      if (!active) return;
      accessibilityPreferences.hydrate(null);
      markAccessibilityPreferencesPersisted(null);
    });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!assistantEnabled) setSemanticBrowserOpen(false);
  }, [assistantEnabled]);

  const tableNavigationMessages: TableNavigationMessages = {
    rowMode: t('table_row_mode'),
    rowModeInstructions: t('table_row_mode_instructions'),
    exploreMode: t('table_explore_mode'),
    exitExploreMode: t('table_exit_explore_mode'),
    rowPosition: (position, total, value) => t('table_row_position', { position, total, value }),
    emptyTable: t('table_empty'),
    cellValue: (column, value) => t('table_cell_value', { column, value }),
  };

  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const registration = observeTableNavigation(main, i18n.language, tableNavigationMessages);
    tableNavigationRef.current = registration;
    return () => {
      registration.cleanup();
      tableNavigationRef.current = null;
    };
  }, []);

  useEffect(() => {
    tableNavigationRef.current?.update(i18n.language, tableNavigationMessages);
  }, [i18n.language]);

  function focusCurrentNavigationLink() {
    const link = document.querySelector<HTMLElement>(
      '#primary-navigation a[aria-current="page"]'
    ) || document.querySelector<HTMLElement>('#primary-navigation a[href]');
    link?.focus();
  }

  const returnToNavigation = () => {
    if (isDesktop) {
      focusCurrentNavigationLink();
      return;
    }
    focusNavigationOnOpenRef.current = true;
    setSidebarOpen(true);
  };

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState(false);
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [orgBranding, setOrgBranding] = useState<{ logo?: string | null; primaryColor?: string | null; accentColor?: string | null } | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const heading = mainRef.current?.querySelector<HTMLElement>('h1');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus();
      } else {
        mainRef.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname]);

  useEffect(() => {
    setSemanticBrowserOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const heading = mainRef.current?.querySelector<HTMLElement>('h1');
      speechGuidance.navigationChanged(heading?.innerText?.trim() || heading?.textContent?.trim() || t('main_content'), i18n.language);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, i18n.language]);

  useEffect(() => {
    if (!isSidebarOpen) return;
    if (focusNavigationOnOpenRef.current) {
      focusNavigationOnOpenRef.current = false;
      window.requestAnimationFrame(() => focusCurrentNavigationLink());
      return;
    }
    sidebarCloseButtonRef.current?.focus();
  }, [isSidebarOpen]);

  useEffect(() => {
    if (!isSidebarOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setSidebarOpen(false);
      window.requestAnimationFrame(() => mobileMenuButtonRef.current?.focus());
    };
    const containTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || isDesktop) return;
      const sidebar = document.getElementById('workspace-sidebar');
      const items = Array.from(sidebar?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') || [])
        .filter((item) => item.getClientRects().length > 0);
      if (!items.length) return;
      if (event.shiftKey && document.activeElement === items[0]) {
        event.preventDefault();
        items[items.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === items[items.length - 1]) {
        event.preventDefault();
        items[0].focus();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('keydown', containTab);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('keydown', containTab);
    };
  }, [isSidebarOpen, isDesktop]);

  useEffect(() => {
    if (!user) return;

    // QA Default Redirection
    if (user.role === Role.QA && window.location.pathname === '/app/dashboard') {
      navigate('/app/my-work');
    }

    api.org.get().then((o: any) => {
      setOrgBranding({ logo: o.logo, primaryColor: o.primaryColor, accentColor: o.accentColor });
      const root = document.documentElement.style;
      if (o.primaryColor) {
        const hslTuple = hexToHslTuple(o.primaryColor);
        if (hslTuple) root.setProperty('--brand-primary', hslTuple);
      }
      if (o.accentColor) root.setProperty('--brand-accent', o.accentColor);
    }).catch(() => { });
  }, [user]);

  const loadNotificationCount = async () => {
    try {
      const res = await api.notifications.count();
      setNotificationUnreadCount((res as { count: number }).count ?? 0);
    } catch {
      // ignore
    }
  };

  const socketRef = useRef<Socket | null>(null);
  useEffect(() => {
    let currentIdentity = true;
    if (!user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return;
    }
    const token = localStorage.getItem('auth_token');
    if (!token) return;
    // Defer connection so React StrictMode's double-mount doesn't trigger "closed before connection established"
    const t = window.setTimeout(() => {
      const socket = io(API_WS_URL, {
        path: '/ws',
        auth: { token },
        transports: ['websocket', 'polling'],
      });
      socketRef.current = socket;
      socket.on('notification', () => {
        if (currentIdentity) setNotificationUnreadCount((c) => c + 1);
      });
      socket.on('connect_error', () => {
        // Fallback to polling only; count is already loaded
      });
    }, 150);
    return () => {
      currentIdentity = false;
      window.clearTimeout(t);
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [user?.id]);

  useEffect(() => {
    setNotificationUnreadCount(0);
    if (!user) return;
    let currentIdentity = true;
    const loadCountForCurrentUser = async () => {
      try {
        const res = await api.notifications.count();
        if (currentIdentity) setNotificationUnreadCount((res as { count: number }).count ?? 0);
      } catch { /* Session invalidation and transient errors are handled by the shared API layer. */ }
    };
    void loadCountForCurrentUser();
    const interval = setInterval(loadCountForCurrentUser, 60000);
    return () => {
      currentIdentity = false;
      clearInterval(interval);
    };
  }, [user?.id]);

  const toggleLang = () => {
    const newLang = i18n.language === 'en' ? 'ar' : 'en';
    void i18n.changeLanguage(newLang);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const primaryMenuItems = [
    { to: '/app/dashboard', icon: LayoutDashboard, label: t('dashboard') },
  ];

  if (user && isInternalRole(user.role)) {
    primaryMenuItems.push({ to: '/app/my-work', icon: ClipboardList, label: t('my_work') });
    primaryMenuItems.push({ to: '/app/calendar', icon: Calendar, label: t('calendar') });
  }

  primaryMenuItems.push(
    { to: '/app/clients', icon: Users, label: t('clients') },
    { to: '/app/projects', icon: Briefcase, label: t('projects') }
  );

  if (user && [Role.SUPER_ADMIN, Role.OPS, Role.PM, Role.DEV, Role.QA, Role.FINANCE, Role.CLIENT_OWNER, Role.CLIENT_MANAGER, Role.CLIENT_MEMBER].includes(user.role)) {
    primaryMenuItems.push({ to: '/app/reports', icon: FileText, label: t('reports') });
  }

  const knowledgeMenuItems: Array<{ to: string; icon: any; label: string }> = [];

  const adminToolItems: Array<{ to: string; icon: any; label: string }> = [];

  const adminManagementItems: Array<{ to: string; icon: any; label: string }> = [];
  if (user?.role === Role.SUPER_ADMIN) {
    adminManagementItems.push({ to: '/app/admin/users', icon: ShieldCheck, label: t('admin') });
    adminManagementItems.push({ to: '/app/admin/report-templates', icon: Accessibility, label: t('accessibility_tool') });
  }

  return (
    <div className={`flex h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-200 overflow-hidden font-sans selection:bg-cyan-500/30 transition-colors duration-500 ${i18n.language === 'ar' ? 'font-brand-ar' : 'font-brand-en'}`}>
      <a
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
          mainRef.current?.scrollIntoView?.({ block: 'start' });
        }}
        inert={!isDesktop && isSidebarOpen ? '' as any : undefined}
        className="fixed left-4 top-4 z-[200] -translate-y-24 rounded-lg bg-cyan-700 px-4 py-3 font-bold text-white shadow-lg focus:translate-y-0 rtl:left-auto rtl:right-4"
      >
        {t('skip_to_main')}
      </a>
      {/* Background Ambience - Modified for light theme */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-cyan-500/5 dark:bg-cyan-900/10 rounded-full blur-[100px] animate-pulse-subtle" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-500/5 dark:bg-indigo-900/10 rounded-full blur-[100px] animate-pulse-subtle delay-1000" />
      </div>

      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 lg:hidden" onClick={() => { setSidebarOpen(false); window.requestAnimationFrame(() => mobileMenuButtonRef.current?.focus()); }} aria-hidden="true" />
      )}

      {/* Sidebar */}
      <aside id="workspace-sidebar" aria-label={t('workspace_sidebar')} role={!isDesktop && isSidebarOpen ? 'dialog' : undefined} aria-modal={!isDesktop && isSidebarOpen ? true : undefined} inert={!isDesktop && !isSidebarOpen ? '' as any : undefined} className={`
        fixed lg:static inset-y-0 start-0 z-50 ${isCollapsed ? 'w-20' : 'w-72'}
        bg-white dark:bg-slate-900 backdrop-blur-xl border-r border-slate-200 dark:border-slate-800
        transform transition-all duration-300 lg:transform-none flex flex-col shadow-xl lg:shadow-none
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0 rtl:translate-x-full rtl:lg:translate-x-0'}
      `}>
        {/* Desktop Collapse Toggle */}
        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          aria-label={isCollapsed ? t('expand_sidebar') : t('collapse_sidebar')}
          aria-expanded={!isCollapsed}
          aria-controls="primary-navigation"
          className="hidden lg:flex absolute -right-3 top-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full w-6 h-6 items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white z-50 transition-all shadow-sm"
        >
          <ChevronRight className={`w-4 h-4 transition-transform duration-300 ${isCollapsed ? '' : 'rotate-180'}`} />
        </button>

        <div className={`p-4 flex items-center ${isCollapsed ? 'justify-center px-0' : 'gap-3'} border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 relative h-20`}>
          {!isCollapsed && (
            <div className="p-4 flex items-center justify-center">
              {orgBranding?.logo ? (
                <img src={orgBranding.logo} alt={t('m08_logo_alt')} className="logo max-w-[160px] dark:invert-0" />
              ) : (
                <>
                  <img
                    src="/dgalogo.svg"
                    alt={t('m08_dga_logo_alt')}
                    className="logo max-w-[160px] dark:hidden"
                  />
                  <img
                    src="/whitedgalogo.svg"
                    alt={t('m08_dga_logo_alt')}
                    className="logo max-w-[160px] hidden dark:block"
                  />
                </>
              )}
            </div>
          )}
          {isCollapsed && (
            <div className="h-10 w-10 bg-gradient-to-br from-cyan-500 to-indigo-600 rounded-xl flex items-center justify-center text-white font-black shadow-lg shadow-cyan-500/20">360</div>
          )}
          <button ref={sidebarCloseButtonRef} type="button" onClick={() => { setSidebarOpen(false); window.requestAnimationFrame(() => mobileMenuButtonRef.current?.focus()); }} aria-label={t('close')} className="ml-auto lg:hidden text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors">
            <X aria-hidden="true" />
          </button>
        </div>

        <nav id="primary-navigation" aria-label={t('primary_navigation')} className={`flex-1 ${isCollapsed ? 'p-2' : 'p-4'} space-y-2 overflow-y-auto`}>
          {primaryMenuItems.map((item) => (
            <SidebarItem key={item.to} {...item} onClick={() => setSidebarOpen(false)} isCollapsed={isCollapsed} />
          ))}

          {knowledgeMenuItems.length > 0 && (
            <>
              <SidebarSectionLabel label={t('m08_workspace_nav')} isCollapsed={isCollapsed} />
              {knowledgeMenuItems.map((item) => (
                <SidebarItem key={item.to} {...item} onClick={() => setSidebarOpen(false)} isCollapsed={isCollapsed} />
              ))}
            </>
          )}

          {adminToolItems.length > 0 && (
            <>
              <SidebarSectionLabel label={t('m08_admin_tools')} isCollapsed={isCollapsed} />
              <div className="space-y-2 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-900/40">
                {adminToolItems.map((item) => (
                  <SidebarItem key={item.to} {...item} onClick={() => setSidebarOpen(false)} isCollapsed={isCollapsed} />
                ))}
              </div>
            </>
          )}

          {adminManagementItems.length > 0 && (
            <>
              <SidebarSectionLabel label={t('m08_administration')} isCollapsed={isCollapsed} />
              {adminManagementItems.map((item) => (
                <SidebarItem key={item.to} {...item} onClick={() => setSidebarOpen(false)} isCollapsed={isCollapsed} />
              ))}
            </>
          )}

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            <SidebarItem to="/app/settings" icon={Settings} label={t('settings')} onClick={() => setSidebarOpen(false)} isCollapsed={isCollapsed} />
          </div>
        </nav>

        <div className={`p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 ${isCollapsed ? 'flex justify-center px-2' : ''}`}>
          <div className={`flex items-center gap-3 ${isCollapsed ? 'p-2' : 'p-3'} rounded-2xl border border-slate-200 dark:border-slate-700/50 bg-white dark:bg-slate-800/30 w-full shadow-sm`}>
            <img src={user?.avatar || `https://ui-avatars.com/api/?name=${user?.name}&background=0d9488&color=fff`} className={`${isCollapsed ? 'w-8 h-8' : 'w-10 h-10'} shrink-0 rounded-full border-2 border-slate-200 dark:border-slate-600`} alt={t('m08_profile_alt')} />
            {!isCollapsed && (
              <>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{user?.name}</p>
                  <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 truncate uppercase tracking-wider">{user?.role.replace(/_/g, ' ')}</p>
                </div>
                <button type="button" onClick={handleLogout} className="text-slate-400 hover:text-rose-500 transition-colors p-1" aria-label={t('logout')}>
                  <LogOut aria-hidden="true" className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
          {isCollapsed && (
            <button type="button" onClick={handleLogout} className="absolute bottom-6 right-1 bg-white dark:bg-slate-800 border border-[#E4E9F2] dark:border-slate-700 rounded-full w-6 h-6 flex items-center justify-center text-slate-400 hover:text-rose-500 transition-colors shadow-sm" aria-label={t('logout')}>
              <LogOut aria-hidden="true" className="w-3 h-3" />
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative z-10">
        <header inert={!isDesktop && isSidebarOpen ? '' as any : undefined} aria-label={t('application_header')} className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/50 backdrop-blur-md flex items-center justify-between px-6 shadow-sm">
          <button ref={mobileMenuButtonRef} type="button" onClick={() => setSidebarOpen(true)} aria-label={t('open_navigation')} aria-expanded={isSidebarOpen} aria-controls="primary-navigation" className="lg:hidden text-slate-400 mr-4">
            <Menu aria-hidden="true" />
          </button>

          <div className="flex items-center gap-4 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="relative flex w-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[#E4E9F2] bg-slate-100 py-2 text-sm text-slate-500 transition-all hover:border-cyan-500/50 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-400 md:w-full md:max-w-md md:justify-start md:pl-4 md:pr-4"
            >
              <Search aria-hidden="true" className="w-4 h-4 shrink-0" />
              <span className="sr-only md:not-sr-only font-medium">{t('search')}</span>
            </button>
          </div>
          <SearchResults open={searchOpen} onClose={() => setSearchOpen(false)} />

          <div className="flex items-center gap-4 flex-1 justify-center">
            <DateTimeDisplay />
          </div>

          <div className="flex items-center gap-4">


            {/* <button type="button" onClick={() => openAI()} className="p-2 text-slate-400 dark:text-slate-500 hover:text-cyan-500 dark:hover:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-slate-800 rounded-full transition-all group" title={t('ai_assistant')}>
              <Sparkles className="w-5 h-5 group-hover:scale-110 transition-transform" />
            </button> */}
            <GlobalSpeechControls getPageRoot={() => mainRef.current} />
            <button type="button" onClick={toggleLang} aria-label={t('switch_language')} className="p-2 text-slate-400 dark:text-slate-500 hover:text-cyan-500 dark:hover:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-slate-800 rounded-full transition-all">
              <span className="font-bold text-xs flex items-center gap-2">
                <Globe className="w-4 h-4" />
                {i18n.language.toUpperCase()}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setNotificationDrawerOpen(true)}
              className="p-2 text-slate-400 dark:text-slate-500 hover:text-cyan-500 dark:hover:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-slate-800 rounded-full transition-all relative"
              aria-label={`${t('notifications')}${notificationUnreadCount > 0 ? `, ${notificationUnreadCount}` : ''}`}
            >
              <Bell className="w-5 h-5" />
              {notificationUnreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-black bg-rose-500 text-white rounded-full ring-2 ring-white dark:ring-slate-900 animate-pulse-subtle">
                  {notificationUnreadCount > 99 ? '99+' : notificationUnreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setChangelogOpen(true)}
              className="p-2 text-slate-400 dark:text-slate-500 hover:text-cyan-500 dark:hover:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-slate-800 rounded-full transition-all"
              aria-label={t('changelog')}
            >
              <History className="w-5 h-5" />
            </button>
          </div>
        </header>

        <main id="main-content" ref={mainRef} inert={!isDesktop && isSidebarOpen ? '' as any : undefined} tabIndex={-1} aria-label={t('main_content')} className="flex-1 w-full min-w-0 overflow-auto scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-transparent">
          <div className="w-full px-6 py-6 space-y-8 animate-in fade-in duration-500">
            {assistantEnabled && (
              <button
                type="button"
                onClick={() => setSemanticBrowserOpen(true)}
                className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-cyan-700 focus:px-4 focus:py-3 focus:font-bold focus:text-white focus:shadow-lg rtl:focus:left-auto rtl:focus:right-4"
              >
                {t('semantic_browse')}
              </button>
            )}
            <button
              type="button"
              onClick={returnToNavigation}
              className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-cyan-700 focus:px-4 focus:py-3 focus:font-bold focus:text-white focus:shadow-lg rtl:focus:left-auto rtl:focus:right-4"
            >
              {t('return_to_navigation')}
            </button>
            <Outlet />
          </div>
        </main>
      </div>
      {user?.role === Role.SUPER_ADMIN && <OnboardingWizard />}
      {/* Portals: rendered at top-level to avoid z-index / stacking context issues */}
      <ChangelogModal open={changelogOpen} onClose={() => setChangelogOpen(false)} />
      <NotificationsDrawer
        key={user?.id || 'anonymous'}
        open={notificationDrawerOpen}
        onClose={() => { setNotificationDrawerOpen(false); loadNotificationCount(); }}
      />
      <SemanticBrowser
        key={location.pathname}
        open={assistantEnabled && semanticBrowserOpen}
        pageRoot={mainRef.current}
        onClose={() => setSemanticBrowserOpen(false)}
        onReturnToNavigation={returnToNavigation}
        routeKey={`${location.pathname}${location.search}`}
      />
      <SpokenGuidanceBridge language={i18n.language} />
    </div>
  );
};
