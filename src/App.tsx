import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Briefcase,
  Calculator,
  Home,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  MessageSquare,
  PiggyBank,
  User,
  X,
} from 'lucide-react';
import { AdvisorView } from './components/AdvisorView';
import { AuthScreen } from './components/AuthScreen';
import { BudgetView } from './components/BudgetView';
import { BusinessView } from './components/BusinessView';
import { DashboardView } from './components/DashboardView';
import { FinancialTipsView } from './components/FinancialTipsView';
import { PlannersView } from './components/PlannersView';
import { ProfileView } from './components/ProfileView';
import { SavingsView } from './components/SavingsView';
import {
  fetchDashboard,
  saveUserProfile,
  type SessionState,
} from './lib/dataClient';
import { auth, authenticateWithFirebaseUser, signOutFirebase } from './lib/firebase';
import { UI_LABELS, type DashboardData, type LangCode, type UserProfile } from './types';

type NavTab = 'dashboard' | 'personal' | 'business' | 'savings' | 'tips' | 'planners' | 'advisor' | 'profile';

const LOCAL_TOKEN_KEY = 'hf_auth_token';

export default function App() {
  const [session, setSession] = useState<SessionState | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authRestoreError, setAuthRestoreError] = useState('');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  const user = session?.user || null;
  const lang: LangCode = user?.preferred_lang || 'en';
  const labels = UI_LABELS[lang] || UI_LABELS.en;

  useEffect(() => {
    setAvatarLoadError(false);
  }, [user?.photo_url]);

  // Restore Firebase or Email/Password session across page refreshes and protect routes
  useEffect(() => {
    let mounted = true;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!mounted) return;
      if (firebaseUser) {
        try {
          const data = await authenticateWithFirebaseUser(firebaseUser);
          if (mounted) {
            localStorage.removeItem(LOCAL_TOKEN_KEY);
            const rawUser = data.user as unknown as UserProfile;
            const restoredUser: UserProfile = {
              ...rawUser,
              name: rawUser.name || firebaseUser.displayName || 'Household Member',
              email: rawUser.email || firebaseUser.email || '',
              photo_url: rawUser.photo_url || firebaseUser.photoURL || '',
            };
            setSession({ token: data.token, user: restoredUser, authType: 'firebase' });
            setAuthRestoreError('');
          }
        } catch (err) {
          if (mounted) {
            setAuthRestoreError(
              err instanceof Error ? err.message : 'Unable to verify your active session. Please sign in again.'
            );
            setSession(null);
          }
        } finally {
          if (mounted) setAuthReady(true);
        }
      } else {
        const savedToken = localStorage.getItem(LOCAL_TOKEN_KEY);
        if (savedToken) {
          try {
            const res = await fetch('/api/auth/me', {
              headers: { Authorization: `Bearer ${savedToken}` },
            });
            if (res.ok) {
              const meData = (await res.json()) as { user?: UserProfile };
              if (mounted && meData.user) {
                setSession({ token: savedToken, user: meData.user, authType: 'local' });
                setAuthRestoreError('');
                setAuthReady(true);
                return;
              }
            }
          } catch {
            // Token invalid or server unreachable
          }
          localStorage.removeItem(LOCAL_TOKEN_KEY);
        }
        if (mounted) {
          setSession((prev) => (prev?.authType === 'firebase' ? null : prev));
          setAuthReady(true);
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const loadDashboard = useCallback(async (activeSession: SessionState) => {
    setDashLoading(true);
    try {
      const data = await fetchDashboard(activeSession);
      setDashboardData(data);
    } catch {
      // Keep UI responsive on transient load issues
    } finally {
      setDashLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session) {
      loadDashboard(session);
    }
  }, [session, loadDashboard]);

  async function handleLanguageChange(newLang: LangCode) {
    if (!session) return;
    const optimistic = { ...session, user: { ...session.user, preferred_lang: newLang } };
    setSession(optimistic);
    try {
      const updated = await saveUserProfile(session, { preferred_lang: newLang });
      setSession({ ...session, user: { ...updated, photo_url: updated.photo_url || session.user.photo_url } });
    } catch {
      // Keep UI responsive
    }
  }

  async function handleLogout() {
    localStorage.removeItem(LOCAL_TOKEN_KEY);
    try {
      await signOutFirebase();
    } finally {
      setSession(null);
      setDashboardData(null);
      setActiveTab('dashboard');
      setAuthRestoreError('');
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
        <div className="w-8 h-8 rounded-full border-2 border-teal-700 border-t-transparent animate-spin" />
        <span>Verifying session...</span>
      </div>
    );
  }

  if (!session || !user) {
    return (
      <div>
        {authRestoreError && (
          <div className="max-w-4xl mx-auto px-4 pt-4">
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {authRestoreError}
            </div>
          </div>
        )}
        <AuthScreen onSuccess={(newSession, initialTab) => {
          setAuthRestoreError('');
          if (newSession.authType === 'local') {
            localStorage.setItem(LOCAL_TOKEN_KEY, newSession.token);
          } else {
            localStorage.removeItem(LOCAL_TOKEN_KEY);
          }
          setSession(newSession);
          if (initialTab === 'business') {
            setActiveTab('business');
          }
        }} />
      </div>
    );
  }

  const navItems: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: labels.dashboard, icon: LayoutDashboard },
    { id: 'personal', label: labels.personal, icon: Home },
    { id: 'business', label: labels.business, icon: Briefcase },
    { id: 'savings', label: labels.savings, icon: PiggyBank },
    { id: 'tips', label: labels.tips, icon: Lightbulb },
    { id: 'planners', label: labels.planners, icon: Calculator },
    { id: 'advisor', label: labels.advisor, icon: MessageSquare },
    { id: 'profile', label: labels.profile, icon: User },
  ];

  function selectTab(tab: NavTab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  }

  const userInitial = (user.name || user.email || 'H').charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <header className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-display font-bold text-sm">
            ₹
          </div>
          <span className="font-display font-bold text-slate-900 text-base whitespace-nowrap">{labels.appName}</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle navigation"
          className="p-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
        >
          {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </header>

      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } lg:block w-full lg:w-64 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between`}
      >
        <div className="p-4 space-y-6">
          <div className="hidden lg:flex items-center gap-2.5 px-2 pt-1">
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-display font-bold text-sm">
              ₹
            </div>
            <span className="font-display font-bold text-slate-900 text-base whitespace-nowrap">{labels.appName}</span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon size={17} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['en', 'hi', 'kn'] as LangCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => handleLanguageChange(code)}
                className={`flex-1 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  lang === code ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {code === 'en' ? 'EN' : code === 'hi' ? 'हिं' : 'ಕನ್ನಡ'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5 px-1">
            {user.photo_url && !avatarLoadError ? (
              <img
                src={user.photo_url}
                alt={user.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarLoadError(true)}
                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-teal-700 text-white flex items-center justify-center text-xs font-semibold shrink-0">
                {userInitial}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 truncate">{user.name}</div>
              <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-red-200 bg-red-50/60 hover:bg-red-50 text-xs font-medium text-red-700 hover:text-red-800 transition-colors cursor-pointer"
          >
            <LogOut size={14} />
            <span>{labels.logout}</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
        {activeTab === 'dashboard' && (
          <DashboardView
            data={dashboardData}
            loading={dashLoading}
            labels={labels}
            userName={user.name}
            userState={user.state}
            onNavigate={(t) => setActiveTab(t)}
          />
        )}
        {activeTab === 'personal' && (
          <BudgetView key="personal" scope="personal" session={session} onDataChanged={() => loadDashboard(session)} />
        )}
        {activeTab === 'business' && (
          <BusinessView
            session={session}
            user={user}
            dashboardData={dashboardData}
            onDataChanged={() => loadDashboard(session)}
            onNavigate={(t) => setActiveTab(t)}
          />
        )}
        {activeTab === 'savings' && (
          <SavingsView session={session} onDataChanged={() => loadDashboard(session)} />
        )}
        {activeTab === 'tips' && (
          <FinancialTipsView
            dashboardData={dashboardData}
            loading={dashLoading}
            userName={user.name}
            disclaimer={labels.advisorDisclaimer}
            onNavigate={(t) => setActiveTab(t)}
          />
        )}
        {activeTab === 'planners' && <PlannersView disclaimer={labels.advisorDisclaimer} />}
        {activeTab === 'advisor' && (
          <AdvisorView
            session={session}
            dashboardData={dashboardData}
            disclaimer={labels.advisorDisclaimer}
          />
        )}
        {activeTab === 'profile' && (
          <ProfileView
            session={session}
            onUpdated={(updated) => {
              const nextSession = {
                ...session,
                user: { ...updated, photo_url: updated.photo_url || session.user.photo_url },
              };
              setSession(nextSession);
              loadDashboard(nextSession);
            }}
          />
        )}
      </main>
    </div>
  );
}
