import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calculator,
  Home,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  UserCircle2,
  X,
} from 'lucide-react';
import { AdminPortal } from './components/AdminPortal';
import { AuthPanel } from './components/AuthPanel';
import { ChannelPartnerLocator } from './components/ChannelPartnerLocator';
import { DashboardHome } from './components/DashboardHome';
import { EligibilityChecker } from './components/EligibilityChecker';
import { EmiCalculator } from './components/EmiCalculator';
import { HomeView } from './components/HomeView';
import { ProfileView } from './components/ProfileView';
import { RecommenderView } from './components/RecommenderView';
import { SchemeAssistant } from './components/SchemeAssistant';
import { SchemesDirectory } from './components/SchemesDirectory';
import { apiRequest, setAuthToken } from './lib/api';
import type { AppSection, AuthUser, DashboardData, Scheme, UserProfile } from './types';

interface NavItem {
  id: AppSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'profile', label: 'My Profile', icon: UserCircle2 },
  { id: 'schemes', label: 'Scheme Directory', icon: BookOpen },
  { id: 'eligibility', label: 'Eligibility Checker', icon: ShieldCheck },
  { id: 'recommender', label: 'AI Recommender', icon: Sparkles },
  { id: 'assistant', label: 'Scheme Assistant', icon: MessageSquareText },
  { id: 'emi', label: 'EMI Calculator', icon: Calculator },
  { id: 'partners', label: 'Partner Locator', icon: MapPin },
  { id: 'admin', label: 'Admin Portal', icon: Lock },
];

const SECTION_LABELS: Record<AppSection, string> = {
  home: 'Home',
  dashboard: 'Citizen Dashboard',
  profile: 'Citizen Profile',
  schemes: 'Government Schemes Directory',
  eligibility: 'Rule-Based Eligibility Checker',
  recommender: 'AI-Assisted Scheme Recommender',
  assistant: 'RAG Scheme Assistant',
  emi: 'Reducing-Balance EMI Calculator',
  partners: 'Bagalkote Channel Partner Locator',
  admin: 'Administrator Portal',
  auth: 'Sign In / Register',
};

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileComplete, setProfileComplete] = useState(false);

  const [section, setSection] = useState<AppSection>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [pendingSchemeCode, setPendingSchemeCode] = useState<string | null>(null);
  const [pendingSearchQuery, setPendingSearchQuery] = useState<string>('');
  const [emiPrefillScheme, setEmiPrefillScheme] = useState<Scheme | null>(null);
  const [catalogVersion, setCatalogVersion] = useState(0);

  const loadDashboard = useCallback(async () => {
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const data = await apiRequest<DashboardData>('/api/dashboard');
      setDashboardData(data);
      setProfile(data.profile);
      setProfileComplete(data.profile_complete);
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadDashboard();
    }
  }, [user, loadDashboard]);

  function handleAuthenticated(payload: {
    token: string;
    user: AuthUser;
    profile: UserProfile | null;
    profile_complete: boolean;
  }) {
    setAuthToken(payload.token);
    setUser(payload.user);
    setProfile(payload.profile);
    setProfileComplete(payload.profile_complete);
    if (payload.user.role === 'admin') {
      setSection('admin');
    } else {
      setSection(payload.profile_complete ? 'dashboard' : 'profile');
    }
  }

  function handleAdminDataChanged() {
    setCatalogVersion((v) => v + 1);
    if (user) {
      loadDashboard();
    }
  }

  async function handleDemoLogin() {
    setDemoBusy(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: AuthUser;
        profile: UserProfile | null;
        profile_complete: boolean;
      }>('/api/auth/login', {
        method: 'POST',
        body: { email: 'citizen.demo@setu.example', password: 'SetuDemo@2026' },
      });
      handleAuthenticated(res);
    } finally {
      setDemoBusy(false);
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    setProfile(null);
    setProfileComplete(false);
    setDashboardData(null);
    setSection('home');
    setMobileMenuOpen(false);
  }

  function navigateTo(next: AppSection) {
    setSection(next);
    setMobileMenuOpen(false);
  }

  function handleSearchSchemes(query: string) {
    setPendingSearchQuery(query);
    setSection('schemes');
    setMobileMenuOpen(false);
  }

  function handleOpenScheme(schemeCode: string) {
    setPendingSchemeCode(schemeCode);
    setSection('schemes');
    setMobileMenuOpen(false);
  }

  function handleLaunchEmi(scheme: Scheme) {
    setEmiPrefillScheme(scheme);
    setSection('emi');
    setMobileMenuOpen(false);
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-slate-900 flex">
      {/* Desktop Dark Navy Blue Sidebar — Always Visible Across the Full Website */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0B192C] text-slate-100 border-r border-slate-800 sticky top-0 h-screen">
        <div className="px-6 h-16 flex items-center border-b border-slate-800/90">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="text-xl font-bold tracking-tight text-white font-display whitespace-nowrap cursor-pointer"
          >
            SETU
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#152E4D] text-white'
                    : 'text-slate-300 hover:bg-[#11253E] hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#14B8A6]' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/90 space-y-3">
          {user ? (
            <>
              <div className="px-2">
                <p className="text-sm font-semibold text-white truncate">{user.full_name}</p>
                <p className="text-xs text-slate-400 truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-200 bg-[#142842] hover:bg-[#1C3658] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => navigateTo('auth')}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In / Register
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-[#0B192C] text-slate-100 flex flex-col h-full">
            <div className="px-5 h-16 flex items-center justify-between border-b border-slate-800">
              <span className="text-lg font-bold text-white font-display">SETU</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap ${
                      active ? 'bg-[#152E4D] text-white' : 'text-slate-300 hover:bg-[#11253E]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#14B8A6]' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800">
              {user ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-200 bg-[#142842] rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateTo('auth')}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#1B4FD8] rounded-lg"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In / Register
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="bg-white border-b border-slate-200 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => navigateTo('home')}
                className="text-slate-500 hover:text-slate-900 hidden sm:inline whitespace-nowrap cursor-pointer"
              >
                SETU
              </button>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-[#0B192C] truncate">{SECTION_LABELS[section]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => navigateTo(section === 'assistant' ? 'recommender' : 'assistant')}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7C72] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {section === 'assistant' ? 'AI Recommender' : 'Ask Scheme Assistant'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo('auth')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1B4FD8] hover:bg-[#163FB0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In / Register
              </button>
            )}
          </div>
        </header>

        {/* First-time profile reminder bar when authenticated citizen has incomplete profile */}
        {user && user.role !== 'admin' && !profileComplete && section !== 'profile' && section !== 'admin' && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Your citizen profile is not completed yet. Complete it once to unlock saved eligibility checks and personalized recommendations.
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('profile')}
              className="text-xs font-semibold text-amber-950 underline whitespace-nowrap cursor-pointer"
            >
              Complete Profile Now
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {section === 'home' && (
            <HomeView
              key={`home-${catalogVersion}`}
              user={user}
              demoBusy={demoBusy}
              onDemoLogin={handleDemoLogin}
              onNavigate={navigateTo}
              onSearchSchemes={handleSearchSchemes}
              onOpenScheme={handleOpenScheme}
              onLaunchEmi={handleLaunchEmi}
            />
          )}

          {section === 'auth' && <AuthPanel onAuthenticated={handleAuthenticated} />}

          {section === 'dashboard' &&
            (user ? (
              <DashboardHome
                data={dashboardData}
                loading={dashboardLoading}
                error={dashboardError}
                onNavigate={navigateTo}
                onOpenScheme={handleOpenScheme}
                onRefresh={loadDashboard}
              />
            ) : (
              <AuthPanel
                contextMessage="Sign in or try the Bagalkote Demo Citizen Account to access your personalized Dashboard, saved eligibility counts, and activity feed."
                onAuthenticated={handleAuthenticated}
              />
            ))}

          {section === 'profile' &&
            (user ? (
              <ProfileView
                user={user}
                profile={profile}
                profileComplete={profileComplete}
                onProfileSaved={(updated, complete) => {
                  setProfile(updated);
                  setProfileComplete(complete);
                  loadDashboard();
                }}
              />
            ) : (
              <AuthPanel
                initialMode="register"
                contextMessage="Create an account or sign in to save your citizen financial profile in read-only/editable mode."
                onAuthenticated={handleAuthenticated}
              />
            ))}

          {section === 'schemes' && (
            <SchemesDirectory
              key={`schemes-${catalogVersion}`}
              initialSchemeCode={pendingSchemeCode}
              onClearInitialScheme={() => setPendingSchemeCode(null)}
              initialSearchQuery={pendingSearchQuery}
              onClearInitialSearch={() => setPendingSearchQuery('')}
              onLaunchEmi={handleLaunchEmi}
            />
          )}

          {section === 'eligibility' && (
            <EligibilityChecker
              key={`eligibility-${catalogVersion}`}
              profile={profile}
              profileComplete={profileComplete}
              onGoToProfile={() => navigateTo(user ? 'profile' : 'auth')}
              onOpenScheme={handleOpenScheme}
            />
          )}

          {section === 'recommender' && (
            <RecommenderView
              isAuthenticated={Boolean(user)}
              profile={profile}
              profileComplete={profileComplete}
              onGoToProfile={() => navigateTo(user ? 'profile' : 'auth')}
              onGoToAuth={() => navigateTo('auth')}
              onOpenScheme={handleOpenScheme}
              onLaunchEmi={handleLaunchEmi}
              onRecommendationSaved={loadDashboard}
            />
          )}

          {section === 'assistant' && (
            <SchemeAssistant
              onOpenScheme={handleOpenScheme}
              onActivityLogged={() => {
                if (user) loadDashboard();
              }}
            />
          )}

          {section === 'emi' && (
            <EmiCalculator
              prefillScheme={emiPrefillScheme}
              onClearPrefill={() => setEmiPrefillScheme(null)}
            />
          )}

          {section === 'partners' && <ChannelPartnerLocator key={`partners-${catalogVersion}`} />}

          {section === 'admin' && (
            <AdminPortal
              user={user}
              onAdminAuthenticated={handleAuthenticated}
              onDataChanged={handleAdminDataChanged}
              onOpenScheme={handleOpenScheme}
            />
          )}
        </main>

        <footer className="bg-white border-t border-slate-200 px-6 py-4 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>SETU — AI-Assisted Government Financial Scheme Recommender &amp; Channel Partner Locator</span>
          <span>Bagalkote District, Karnataka · Verify final terms on official agency portals</span>
        </footer>
      </div>
    </div>
  );
}
