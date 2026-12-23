import { useState } from 'react';
import { formatINR, type DashboardData } from '../types';
import { ExpenseBreakdownChart, IncomeExpenseTrendChart } from './Charts';

interface DashboardViewProps {
  data: DashboardData | null;
  loading: boolean;
  labels: Record<string, string>;
  userName: string;
  userState: string;
  onNavigate: (tab: 'personal' | 'business' | 'savings' | 'tips' | 'advisor') => void;
}

export function DashboardView({ data, loading, labels, userName, userState, onNavigate }: DashboardViewProps) {
  const [viewScope, setViewScope] = useState<'combined' | 'personal' | 'business'>('combined');

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="lg:col-span-7 h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  const activeMetrics =
    viewScope === 'personal' ? data.personal : viewScope === 'business' ? data.business : data;

  const kpiLabels =
    viewScope === 'business'
      ? {
          income: 'Business Revenue',
          expenses: 'Operating Expenses',
          net: 'Net Profit',
          rate: 'Profit Margin',
        }
      : viewScope === 'personal'
        ? {
            income: 'Family Income',
            expenses: 'Family Expenses',
            net: 'Net Savings',
            rate: 'Savings Rate',
          }
        : {
            income: labels.monthlyIncome,
            expenses: labels.monthlyExpenses,
            net: labels.netSavings,
            rate: labels.savingsRate,
          };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Namaste, {userName}</h1>
          <p className="text-sm text-slate-500">
            Personal Family &amp; Business overview for {data.month_key} · {userState}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(
              [
                { id: 'combined', label: 'Combined' },
                { id: 'personal', label: labels.personal },
                { id: 'business', label: labels.business },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setViewScope(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  viewScope === opt.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('personal')}
            className="px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            + Personal Entry
          </button>
          <button
            type="button"
            onClick={() => onNavigate('business')}
            className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            + Business Entry
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">{kpiLabels.income}</div>
          <div className="text-2xl font-bold font-mono-num text-emerald-700">
            {formatINR(activeMetrics.total_income)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">{kpiLabels.expenses}</div>
          <div className="text-2xl font-bold font-mono-num text-slate-900">
            {formatINR(activeMetrics.total_expenses)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">{kpiLabels.net}</div>
          <div
            className={`text-2xl font-bold font-mono-num ${
              activeMetrics.net_savings >= 0 ? 'text-teal-700' : 'text-red-600'
            }`}
          >
            {formatINR(activeMetrics.net_savings)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">{kpiLabels.rate}</div>
          <div className="text-2xl font-bold font-mono-num text-slate-900">
            {activeMetrics.savings_rate.toFixed(1)}%
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">{labels.personal}</h2>
              <p className="text-xs text-slate-500">
                Groceries, Rent, Utilities, Education &amp; Fixed 10% Monthly Savings
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('personal')}
              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              Open tracker &rarr;
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs tabular-nums">
            <div>
              <div className="text-slate-500">Income</div>
              <div className="font-mono-num font-semibold text-emerald-700 mt-0.5">
                {formatINR(data.personal.total_income)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Expenses</div>
              <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                {formatINR(data.personal.total_expenses)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Net Savings</div>
              <div
                className={`font-mono-num font-semibold mt-0.5 ${
                  data.personal.net_savings >= 0 ? 'text-teal-700' : 'text-red-600'
                }`}
              >
                {formatINR(data.personal.net_savings)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">10% Fixed Goal</div>
              <div className="font-mono-num font-semibold text-teal-700 mt-0.5">
                {formatINR(data.personal.savings_target_amount ?? data.personal.total_income * 0.1)}/mo
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">{labels.business}</h2>
              <p className="text-xs text-slate-500">
                Shop / Office Rent, Logistics &amp; Transport, Inventory, Staff &amp; GST
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('business')}
              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap cursor-pointer"
            >
              Open Business Hub &rarr;
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs tabular-nums">
            <div>
              <div className="text-slate-500">Revenue</div>
              <div className="font-mono-num font-semibold text-emerald-700 mt-0.5">
                {formatINR(data.business.total_income)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Operating</div>
              <div className="font-mono-num font-semibold text-slate-900 mt-0.5">
                {formatINR(data.business.total_expenses)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Net Profit</div>
              <div
                className={`font-mono-num font-semibold mt-0.5 ${
                  data.business.net_savings >= 0 ? 'text-teal-700' : 'text-red-600'
                }`}
              >
                {formatINR(data.business.net_savings)}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
            Expense Breakdown ({data.month_key})
          </h2>
          <ExpenseBreakdownChart data={activeMetrics.expense_breakdown} />
        </div>
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display text-base font-semibold text-slate-900 mb-4">6-Month Income vs Expenses</h2>
          <IncomeExpenseTrendChart
            labels={activeMetrics.trend.labels}
            income={activeMetrics.trend.income}
            expense={activeMetrics.trend.expense}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-semibold text-slate-900">{labels.savings}</h2>
              <button
                type="button"
                onClick={() => onNavigate('savings')}
                className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 mb-4 text-xs">
              <div className="font-semibold text-slate-900">
                {labels.emergencyFund}: {data.emergency.months_covered.toFixed(1)} / 6 months covered
              </div>
              <div className="text-slate-600 mt-0.5 tabular-nums">
                Target (6x avg expenses): {formatINR(data.emergency.target_emergency)}
              </div>
            </div>
            <div className="space-y-3">
              {data.goals.length === 0 ? (
                <p className="text-xs text-slate-500">No savings goals added yet.</p>
              ) : (
                data.goals.map((g) => {
                  const pct = g.target_amount > 0 ? Math.min(100, (g.current_amount / g.target_amount) * 100) : 0;
                  return (
                    <div key={g.id}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-slate-800">{g.name}</span>
                        <span className="font-mono-num text-slate-600">
                          {formatINR(g.current_amount)} / {formatINR(g.target_amount)}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-teal-600 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-semibold text-slate-900">{labels.advisorTips}</h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('tips')}
                  className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  All tips
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('advisor')}
                  className="text-xs font-medium text-slate-600 hover:underline cursor-pointer"
                >
                  Ask Advisor
                </button>
              </div>
            </div>
            <div className="space-y-2.5">
              {data.tips.map((tip, idx) => {
                const style =
                  tip.level === 'warning'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : tip.level === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-slate-50 border-slate-200 text-slate-800';
                return (
                  <div key={idx} className={`p-3 rounded-lg border text-xs ${style}`}>
                    <div className="font-semibold mb-0.5">{tip.title}</div>
                    <div className="leading-relaxed">{tip.message}</div>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="text-[11px] text-slate-500 mt-3 pt-2 border-t border-slate-100">{labels.advisorDisclaimer}</p>
        </div>
      </div>
    </div>
  );
}
