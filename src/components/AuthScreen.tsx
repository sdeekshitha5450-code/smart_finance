import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { type SessionState } from '../lib/dataClient';
import {
  authenticateWithFirebaseUser,
  formatFirebaseAuthError,
  signInWithGooglePopup,
} from '../lib/firebase';
import {
  BUSINESS_SECTORS,
  GST_TYPES,
  INDIAN_STATES,
  type UserProfile,
} from '../types';

interface AuthScreenProps {
  onSuccess: (session: SessionState, initialTab?: 'dashboard' | 'business') => void;
}

type AuthMode = 'login' | 'register' | 'business';

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Shared credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [stateName, setStateName] = useState('Karnataka');

  // Family registration fields
  const [age, setAge] = useState(32);
  const [familySize, setFamilySize] = useState(4);
  const [monthlyIncome, setMonthlyIncome] = useState(30000);
  const [occupation, setOccupation] = useState('salaried');
  const [gender, setGender] = useState('Female');
  const [socialCategory, setSocialCategory] = useState('General');

  // Business registration fields
  const [businessName, setBusinessName] = useState('');
  const [businessSector, setBusinessSector] = useState<string>(BUSINESS_SECTORS[0]);
  const [gstType, setGstType] = useState<string>(GST_TYPES[0]);
  const [gstin, setGstin] = useState('');
  const [staffCount, setStaffCount] = useState(3);
  const [monthlyBusinessRevenue, setMonthlyBusinessRevenue] = useState(125000);

  async function handleGoogleSignIn() {
    setError('');
    setGoogleLoading(true);
    try {
      const firebaseUser = await signInWithGooglePopup();
      const data = await authenticateWithFirebaseUser(firebaseUser);
      const rawUser = data.user as unknown as UserProfile;
      const syncedUser: UserProfile = {
        ...rawUser,
        name: rawUser.name || firebaseUser.displayName || 'Household Member',
        email: rawUser.email || firebaseUser.email || '',
        photo_url: rawUser.photo_url || firebaseUser.photoURL || '',
      };

      onSuccess(
        { token: data.token, user: syncedUser, authType: 'firebase' },
        syncedUser.account_type === 'business' ? 'business' : 'dashboard'
      );
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      let data: { token?: string; user?: UserProfile; error?: string } = {};
      try {
        data = (await res.json()) as { token?: string; user?: UserProfile; error?: string };
      } catch {
        // Non-JSON response
      }
      if (!res.ok || !data.token || !data.user) {
        setError(data.error || `Sign in failed (HTTP ${res.status}). Please check your email and password.`);
      } else {
        onSuccess(
          { token: data.token, user: data.user, authType: 'local' },
          data.user.account_type === 'business' ? 'business' : 'dashboard'
        );
      }
    } catch {
      setError('Unable to reach authentication service. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleFamilyRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_type: 'family',
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          age,
          family_size: familySize,
          state: stateName,
          monthly_income: monthlyIncome,
          occupation,
          gender,
          social_category: socialCategory,
          is_bpl: false,
        }),
      });
      let data: { token?: string; user?: UserProfile; error?: string } = {};
      try {
        data = (await res.json()) as { token?: string; user?: UserProfile; error?: string };
      } catch {
        // Non-JSON response
      }
      if (!res.ok || !data.token || !data.user) {
        setError(data.error || 'Registration failed.');
      } else {
        onSuccess({ token: data.token, user: data.user, authType: 'local' }, 'dashboard');
      }
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }

  async function handleBusinessRegisterSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!businessName.trim()) {
      setError('Please enter your business or shop name.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_type: 'business',
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          state: stateName,
          occupation: 'business',
          business_name: businessName.trim(),
          business_sector: businessSector,
          gst_type: gstType,
          gstin: gstin.trim().toUpperCase(),
          staff_count: staffCount,
          monthly_business_revenue: monthlyBusinessRevenue,
          monthly_income: 0,
          is_bpl: false,
        }),
      });
      let data: { token?: string; user?: UserProfile; error?: string } = {};
      try {
        data = (await res.json()) as { token?: string; user?: UserProfile; error?: string };
      } catch {
        // Non-JSON response
      }
      if (!res.ok || !data.token || !data.user) {
        setError(data.error || 'Business account registration failed.');
      } else {
        onSuccess({ token: data.token, user: data.user, authType: 'local' }, 'business');
      }
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }

  function switchMode(next: AuthMode) {
    setMode(next);
    setError('');
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-10">
      <div className="max-w-5xl w-full mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-5 pt-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center font-display font-bold text-lg">
                ₹
              </div>
              <span className="font-display text-xl font-bold text-slate-900">HomeFinance Guide</span>
            </div>
            <h1 className="font-display text-3xl font-bold text-slate-900 leading-tight" style={{ textWrap: 'balance' }}>
              Calm, clear money planning for families &amp; small businesses
            </h1>
            <p className="text-slate-600 text-sm leading-relaxed">
              Separate Personal Family expenses from Business sector costs (shop rent, logistics, inventory, staff salaries)
              in ₹, build a 6-month emergency cushion, and run simple savings calculators.
            </p>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs text-slate-600">
              <div className="font-semibold text-slate-900">
                {mode === 'business' ? 'Built for Indian shops, traders & service businesses' : 'Your private financial workspace'}
              </div>
              <p className="leading-relaxed">
                {mode === 'business'
                  ? 'Creating a Business Account pre-loads sector budgets for Shop / Office Rent, Inventory & Raw Materials, Staff Salaries, Logistics & Transport, Equipment, and GST tracking—separate from household budgets.'
                  : 'Sign in with Google or email, create a Family Account with a fixed 10% monthly savings goal, or open a dedicated Business Account for commercial expenses and profit margins.'}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg mb-5 w-fit">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Create Family Account
              </button>
              <button
                type="button"
                onClick={() => switchMode('business')}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'business' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Create Business Account
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || loading}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{googleLoading ? 'Signing in with Google...' : 'Sign in with Google'}</span>
            </button>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-3 text-slate-400 font-medium">or continue with email</span>
              </div>
            </div>

            {mode === 'login' && (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1">
                    Email address
                  </label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="w-full py-2.5 px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleFamilyRegisterSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="family-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="family-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="family-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Email *
                  </label>
                  <input
                    id="family-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="family-password" className="block text-xs font-medium text-slate-700 mb-1">
                    Password (min 6 chars) *
                  </label>
                  <div className="relative">
                    <input
                      id="family-password"
                      name="new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Age</label>
                    <input
                      type="number"
                      min={1}
                      max={110}
                      value={age}
                      onChange={(e) => setAge(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Family Size</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={familySize}
                      onChange={(e) => setFamilySize(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
                  <select
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Monthly Income (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={monthlyIncome}
                    onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Occupation</label>
                  <select
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="salaried">Salaried</option>
                    <option value="business">Business Owner</option>
                    <option value="self-employed">Self-Employed</option>
                    <option value="farmer">Farmer</option>
                    <option value="student">Student</option>
                    <option value="homemaker">Homemaker</option>
                    <option value="unemployed">Unemployed</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                    <select
                      value={socialCategory}
                      onChange={(e) => setSocialCategory(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      <option value="General">General</option>
                      <option value="OBC">OBC</option>
                      <option value="SC">SC</option>
                      <option value="ST">ST</option>
                    </select>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="w-full py-2.5 px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {loading ? 'Creating family account...' : 'Create Family Account & Start Planning'}
                  </button>
                </div>
              </form>
            )}

            {mode === 'business' && (
              <form onSubmit={handleBusinessRegisterSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="biz-org-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Business / Shop Name *
                  </label>
                  <input
                    id="biz-org-name"
                    name="organization"
                    type="text"
                    autoComplete="organization"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Kulkarni Traders & Logistics"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="biz-owner-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Owner / Contact Name *
                  </label>
                  <input
                    id="biz-owner-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rajesh Kulkarni"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="biz-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Business Email *
                  </label>
                  <input
                    id="biz-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="accounts@yourbusiness.in"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="biz-password" className="block text-xs font-medium text-slate-700 mb-1">
                    Password (min 6 chars) *
                  </label>
                  <div className="relative">
                    <input
                      id="biz-password"
                      name="new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Business Sector</label>
                  <select
                    value={businessSector}
                    onChange={(e) => setBusinessSector(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {BUSINESS_SECTORS.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Registration / Tax Type</label>
                  <select
                    value={gstType}
                    onChange={(e) => setGstType(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {GST_TYPES.map((gt) => (
                      <option key={gt} value={gt}>
                        {gt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN (Optional)</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="29ABCDE1234F1Z5"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Operating State</label>
                  <select
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Est. Monthly Revenue (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={monthlyBusinessRevenue}
                    onChange={(e) => setMonthlyBusinessRevenue(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Team / Staff Count</label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={staffCount}
                    onChange={(e) => setStaffCount(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                  />
                </div>

                <div className="sm:col-span-2 p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-900">Included Business Hub Sectors &amp; Controls</div>
                  <p className="text-slate-600 leading-relaxed">
                    Shop / Office Rent · Inventory &amp; Raw Materials · Staff Salaries &amp; Wages · Logistics &amp; Transport ·
                    Business Utilities &amp; Internet · Equipment &amp; Maintenance · GST &amp; Professional Fees · CSV Profit Ledger
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {loading ? 'Creating business account...' : 'Create Business Account & Open Business Hub'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
