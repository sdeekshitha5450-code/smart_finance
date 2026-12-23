import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Briefcase, Home, PiggyBank, Search, ShieldCheck } from 'lucide-react';
import { formatINR, type DashboardData } from '../types';

interface FinancialTipsViewProps {
  dashboardData: DashboardData | null;
  loading: boolean;
  userName: string;
  disclaimer: string;
  onNavigate: (tab: 'personal' | 'business' | 'savings' | 'planners' | 'advisor') => void;
}

type TipCategory = 'all' | 'family' | 'business' | 'emergency' | 'investing';

interface CuratedTip {
  id: string;
  category: Exclude<TipCategory, 'all'>;
  categoryLabel: string;
  title: string;
  summary: string;
  actionSteps: string[];
  targetTab: 'personal' | 'business' | 'savings' | 'planners' | 'advisor';
  targetLabel: string;
}

const CURATED_TIPS: CuratedTip[] = [
  {
    id: 'fixed-10-salary-day',
    category: 'family',
    categoryLabel: 'Family & 10% Rule',
    title: 'Automate your fixed 10% family savings on salary day',
    summary:
      'Treat your monthly 10% household savings target like a non-negotiable bill before groceries, rent, or discretionary spending.',
    actionSteps: [
      'Schedule an auto-transfer or Recurring Deposit (RD) for 10% of net monthly family income on the 1st or 2nd of the month.',
      'Keep the 10% reserve in a separate bank account from your daily UPI account so it is not spent accidentally.',
    ],
    targetTab: 'personal',
    targetLabel: 'Check 10% Progress',
  },
  {
    id: 'family-60-30-10',
    category: 'family',
    categoryLabel: 'Family & 10% Rule',
    title: 'Use the 60 / 30 / 10 monthly family split',
    summary:
      'Keep essential household expenses within 60%, flexible lifestyle wants within 30%, and lock 10% into monthly family savings.',
    actionSteps: [
      'Set explicit monthly caps on Groceries, Utilities, Rent, and Transport inside Personal Family.',
      'Review categories that cross 80% mid-month before approving extra discretionary purchases.',
    ],
    targetTab: 'personal',
    targetLabel: 'Set Category Limits',
  },
  {
    id: 'audit-upi-leaks',
    category: 'family',
    categoryLabel: 'Family & 10% Rule',
    title: 'Audit small UPI leaks and recurring subscriptions',
    summary:
      'Frequent ₹150–₹500 convenience orders and forgotten auto-pay mandates often eat up an entire 10% monthly savings goal.',
    actionSteps: [
      'Log daily cash and UPI spends under Miscellaneous and Dining for 30 days to expose hidden leaks.',
      'Cancel unused OTT, app, or membership auto-debits from your bank UPI mandate list.',
    ],
    targetTab: 'personal',
    targetLabel: 'Open Family Ledger',
  },
  {
    id: 'separate-owner-draw',
    category: 'business',
    categoryLabel: 'Business Finance',
    title: 'Separate owner salary from business cashflow',
    summary:
      'Mixing shop till cash with household groceries hides true profit margins and starves the business of working capital.',
    actionSteps: [
      'Record all supplier bills, rent, and sales inside Business Hub only.',
      'Transfer a fixed monthly owner draw to Personal Family and compute your 10% family savings on that steady income.',
    ],
    targetTab: 'business',
    targetLabel: 'Open Business Hub',
  },
  {
    id: 'sector-cost-ratio',
    category: 'business',
    categoryLabel: 'Business Finance',
    title: 'Monitor Shop Rent, Inventory & Logistics ratios monthly',
    summary:
      'Tracking sector-wise operating costs reveals whether rent, raw materials, or transport fuel is squeezing your net profit margin.',
    actionSteps: [
      'Assign monthly sector budgets to Shop / Office Rent, Inventory & Raw Materials, Staff Salaries, and Logistics & Transport.',
      'Compare 6-month revenue vs expenses in Business Hub before expanding fixed overhead.',
    ],
    targetTab: 'business',
    targetLabel: 'Review Business Sectors',
  },
  {
    id: 'gst-tax-ringfence',
    category: 'business',
    categoryLabel: 'Business Finance',
    title: 'Ring-fence GST, professional fees, and working capital',
    summary:
      'Collected GST and upcoming vendor invoices are not spendable profit; keep a dedicated reserve as revenue arrives.',
    actionSteps: [
      'Log GST & Professional Fees accurately each month and keep 2–3 months of rent and payroll as working capital.',
      'Export monthly CSV ledgers from Business Hub for clean reconciliation with your accountant.',
    ],
    targetTab: 'business',
    targetLabel: 'Open Business Ledger',
  },
  {
    id: 'six-month-emergency',
    category: 'emergency',
    categoryLabel: 'Emergency & Debt',
    title: 'Build a 6-month household emergency buffer first',
    summary:
      'Six months of core family expenses protects your household and prevents distress borrowing or breaking long-term investments.',
    actionSteps: [
      'Keep emergency funds liquid in a sweep-in FD or high-liquidity savings account rather than locked instruments.',
      'Direct part of your monthly 10% family savings toward the Emergency Fund goal until 6 months are covered.',
    ],
    targetTab: 'savings',
    targetLabel: 'Manage Savings Goals',
  },
  {
    id: 'emi-under-30-pct',
    category: 'emergency',
    categoryLabel: 'Emergency & Debt',
    title: 'Keep total loan EMIs below 30% of monthly income',
    summary:
      'High fixed debt obligations shrink monthly flexibility and make hitting your 10% family savings target difficult during slow months.',
    actionSteps: [
      'Prioritise paying off high-interest credit card balances or short-term personal loans first.',
      'Test loan tenure and total interest trade-offs in the Loan EMI calculator before taking new credit.',
    ],
    targetTab: 'planners',
    targetLabel: 'Open EMI Calculator',
  },
  {
    id: 'horizon-matching',
    category: 'investing',
    categoryLabel: 'Goal Investing',
    title: 'Match every savings goal to the right time horizon',
    summary:
      'Short-term needs require capital safety, while long-term family goals benefit from compounding returns.',
    actionSteps: [
      'For goals within 1–3 years (school fees, appliances, travel), use Recurring Deposits or Bank FDs.',
      'For 5+ year milestones (education, retirement), evaluate PPF or disciplined monthly SIPs using Planners.',
    ],
    targetTab: 'planners',
    targetLabel: 'Open Goal Planner',
  },
  {
    id: 'step-up-savings',
    category: 'investing',
    categoryLabel: 'Goal Investing',
    title: 'Keep 10% as the floor and step up with income growth',
    summary:
      'Every household maintains a fixed 10% monthly savings floor; raising contributions when bonuses or business profits rise accelerates goals.',
    actionSteps: [
      'Model how even an extra ₹1,000–₹2,000/month compounds over 5–10 years in the SIP & Goal Planner.',
      'Ask the Financial Literacy Advisor for plain-language guidance tailored to your current balances.',
    ],
    targetTab: 'advisor',
    targetLabel: 'Ask Advisor',
  },
];

const FILTER_TABS: Array<{ id: TipCategory; label: string }> = [
  { id: 'all', label: 'All Tips' },
  { id: 'family', label: 'Family & 10% Rule' },
  { id: 'business', label: 'Business Finance' },
  { id: 'emergency', label: 'Emergency & Debt' },
  { id: 'investing', label: 'Goal Investing' },
];

export function FinancialTipsView({
  dashboardData,
  loading,
  userName,
  disclaimer,
  onNavigate,
}: FinancialTipsViewProps) {
  const [category, setCategory] = useState<TipCategory>('all');
  const [query, setQuery] = useState('');

  const filteredTips = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CURATED_TIPS.filter((tip) => {
      if (category !== 'all' && tip.category !== category) return false;
      if (!q) return true;
      return (
        tip.title.toLowerCase().includes(q) ||
        tip.summary.toLowerCase().includes(q) ||
        tip.actionSteps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  const personalTarget = dashboardData?.personal.savings_target_amount ?? (dashboardData?.personal.total_income || 0) * 0.1;
  const personalActual = dashboardData?.personal.savings_actual ?? dashboardData?.personal.net_savings ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Financial Tips &amp; Money Guide</h1>
          <p className="text-sm text-slate-500 max-w-2xl">
            Practical personal family (fixed 10% monthly savings) and business finance guidance tailored for {userName}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('planners')}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Calculators
          </button>
          <button
            type="button"
            onClick={() => onNavigate('advisor')}
            className="px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ask Advisor
          </button>
        </div>
      </div>

      {/* Live Snapshot Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Home size={14} className="text-teal-700" />
            <span>Fixed 10% Family Target</span>
          </div>
          <div className="text-xl font-bold font-mono-num text-slate-900">
            {formatINR(personalTarget)}
            <span className="text-xs font-normal text-slate-500"> / mo</span>
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            Current net saved: <span className="font-semibold text-teal-700">{formatINR(personalActual)}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Briefcase size={14} className="text-slate-700" />
            <span>Business Profit Margin</span>
          </div>
          <div className="text-xl font-bold font-mono-num text-slate-900">
            {(dashboardData?.business.savings_rate ?? 0).toFixed(1)}%
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            Net profit:{' '}
            <span
              className={`font-semibold ${
                (dashboardData?.business.net_savings ?? 0) >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {formatINR(dashboardData?.business.net_savings ?? 0)}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck size={14} className="text-teal-700" />
            <span>Emergency Buffer</span>
          </div>
          <div className="text-xl font-bold font-mono-num text-slate-900">
            {(dashboardData?.emergency.months_covered ?? 0).toFixed(1)}
            <span className="text-xs font-normal text-slate-500"> / 6.0 months</span>
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            Target fund: <span className="font-semibold text-slate-800">{formatINR(dashboardData?.emergency.target_emergency ?? 0)}</span>
          </div>
        </div>
      </div>

      {/* Personalised Account Insights */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Personalised Insights From Your Accounts
            </h2>
            <p className="text-xs text-slate-500">
              Live recommendations generated from your Personal Family, Business, and Savings activity.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('savings')}
            className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
          >
            Update savings goals &rarr;
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : !dashboardData || dashboardData.tips.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500">
            Log income or expenses in Personal Family or Business Hub to unlock personalised account insights.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {dashboardData.tips.map((tip, idx) => {
              const cardStyle =
                tip.level === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : tip.level === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-slate-50 border-slate-200 text-slate-900';
              const levelLabel =
                tip.level === 'warning' ? 'Attention' : tip.level === 'success' ? 'On Track' : 'Tip';
              return (
                <div key={idx} className={`p-4 rounded-lg border space-y-1.5 ${cardStyle}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{tip.title}</span>
                    <span className="text-[11px] font-semibold uppercase tracking-wide opacity-75">
                      {levelLabel}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">{tip.message}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Curated Playbook & Search */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg w-fit">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  category === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tips (e.g. 10%, rent, GST, EMI)"
              className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
        </div>

        {filteredTips.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <BookOpen size={24} className="mx-auto text-slate-400" />
            <div className="text-sm font-medium text-slate-700">No financial tips match "{query}".</div>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredTips.map((tip) => (
              <div
                key={tip.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-teal-800">{tip.categoryLabel}</span>
                    <PiggyBank size={14} className="text-slate-400" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 leading-snug">{tip.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{tip.summary}</p>
                  <ul className="space-y-1.5 pt-1 text-xs text-slate-700">
                    {tip.actionSteps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-mono-num text-[11px] font-semibold text-teal-700 mt-0.5">
                          0{idx + 1}.
                        </span>
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onNavigate(tip.targetTab)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
                  >
                    <span>{tip.targetLabel}</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-xs text-slate-500">{disclaimer}</p>
    </div>
  );
}
