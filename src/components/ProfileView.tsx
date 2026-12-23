import { useState, type FormEvent } from 'react';
import { saveUserProfile, type SessionState } from '../lib/dataClient';
import {
  BUSINESS_SECTORS,
  GST_TYPES,
  INDIAN_STATES,
  type AccountType,
  type LangCode,
  type UserProfile,
} from '../types';

interface ProfileViewProps {
  session: SessionState;
  onUpdated: (user: UserProfile) => void;
}

export function ProfileView({ session, onUpdated }: ProfileViewProps) {
  const { user } = session;
  const [accountType, setAccountType] = useState<AccountType>(user.account_type || 'family');
  const [name, setName] = useState(user.name);
  const [age, setAge] = useState(user.age);
  const [familySize, setFamilySize] = useState(user.family_size);
  const [stateName, setStateName] = useState(user.state);
  const [monthlyIncome, setMonthlyIncome] = useState(user.monthly_income);
  const [occupation, setOccupation] = useState(user.occupation);
  const [gender, setGender] = useState(user.gender);
  const [socialCategory, setSocialCategory] = useState(user.social_category);
  const [lang, setLang] = useState<LangCode>(user.preferred_lang);

  const [businessName, setBusinessName] = useState(user.business_name || '');
  const [businessSector, setBusinessSector] = useState(user.business_sector || BUSINESS_SECTORS[0]);
  const [gstType, setGstType] = useState(user.gst_type || GST_TYPES[0]);
  const [gstin, setGstin] = useState(user.gstin || '');
  const [staffCount, setStaffCount] = useState(user.staff_count || 1);
  const [monthlyBusinessRevenue, setMonthlyBusinessRevenue] = useState(user.monthly_business_revenue || 0);

  const [savedMsg, setSavedMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSavedMsg('');
    setErrMsg('');
    try {
      const updated = await saveUserProfile(session, {
        account_type: accountType,
        name,
        age,
        family_size: familySize,
        state: stateName,
        monthly_income: monthlyIncome,
        occupation: accountType === 'business' ? 'business' : occupation,
        gender,
        social_category: socialCategory,
        is_bpl: 0,
        preferred_lang: lang,
        business_name: businessName.trim(),
        business_sector: businessSector,
        gst_type: gstType,
        gstin: gstin.trim().toUpperCase(),
        staff_count: staffCount,
        monthly_business_revenue: monthlyBusinessRevenue,
      });
      onUpdated(updated);
      setSavedMsg('Profile saved! Your personal and business preferences have been updated.');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  }

  return (
    <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Profile &amp; Preferences</h1>
          <p className="text-sm text-slate-500">
            Manage your personal family baseline, business entity details, and preferred language.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          {user.photo_url ? (
            <img
              src={user.photo_url}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-teal-700 text-white flex items-center justify-center text-sm font-semibold">
              {(user.name || user.email || 'H').charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate max-w-[180px]">{user.name}</div>
            <div className="text-[11px] text-slate-500 truncate max-w-[180px]">{user.email}</div>
          </div>
        </div>
      </div>

      {savedMsg && <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-sm">{savedMsg}</div>}
      {errMsg && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{errMsg}</div>}

      <form onSubmit={handleSubmit} className="space-y-6 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="text-xs font-semibold text-slate-800">Primary Account Focus</div>
            <div className="text-xs text-slate-500">Choose whether you open into Family or Business workspace by default</div>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(['family', 'business'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setAccountType(type)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  accountType === type ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {type === 'family' ? 'Family Account' : 'Business Account'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-900">Personal &amp; Household Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
              <select
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Monthly Household Income (₹)</label>
              <input
                type="number"
                min={0}
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Occupation</label>
              <select
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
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
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="General">General</option>
                  <option value="OBC">OBC</option>
                  <option value="SC">SC</option>
                  <option value="ST">ST</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Language</label>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as LangCode)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी (Hindi)</option>
                <option value="kn">ಕನ್ನಡ (Kannada)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-slate-200">
          <h2 className="font-display text-sm font-semibold text-slate-900">Business Profile Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Business / Shop Name</label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Kulkarni Traders & Logistics"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Business Sector</label>
              <select
                value={businessSector}
                onChange={(e) => setBusinessSector(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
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
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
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
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-num uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Monthly Business Revenue Target (₹)</label>
              <input
                type="number"
                min={0}
                step={1000}
                value={monthlyBusinessRevenue}
                onChange={(e) => setMonthlyBusinessRevenue(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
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
                className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800 cursor-pointer"
          >
            Save Profile
          </button>
        </div>
      </form>
    </div>
  );
}
