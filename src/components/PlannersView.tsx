import { useState } from 'react';
import { formatINR } from '../types';

export function PlannersView({ disclaimer }: { disclaimer: string }) {
  // 1. SIP / RD Calculator
  const [sipMonthly, setSipMonthly] = useState(3000);
  const [sipRate, setSipRate] = useState(10);
  const [sipYears, setSipYears] = useState(10);
  const sipMonths = Math.max(1, sipYears * 12);
  const sipR = sipRate / 100 / 12;
  const sipFuture =
    sipR === 0 ? sipMonthly * sipMonths : sipMonthly * (((Math.pow(1 + sipR, sipMonths) - 1) / sipR) * (1 + sipR));
  const sipInvested = sipMonthly * sipMonths;

  // 2. Loan EMI Calculator
  const [emiPrincipal, setEmiPrincipal] = useState(500000);
  const [emiRate, setEmiRate] = useState(9.5);
  const [emiYears, setEmiYears] = useState(5);
  const emiMonths = Math.max(1, emiYears * 12);
  const emiR = emiRate / 12 / 100;
  const monthlyEmi =
    emiR === 0
      ? emiPrincipal / emiMonths
      : (emiPrincipal * emiR * Math.pow(1 + emiR, emiMonths)) / (Math.pow(1 + emiR, emiMonths) - 1);
  const emiTotal = monthlyEmi * emiMonths;

  // 3. Retirement Corpus Estimator
  const [retAge, setRetAge] = useState(34);
  const [retTargetAge, setRetTargetAge] = useState(60);
  const [retExpense, setRetExpense] = useState(28000);
  const [retInflation, setRetInflation] = useState(6);
  const yearsToRetire = Math.max(1, retTargetAge - retAge);
  const futureMonthlyExpense = retExpense * Math.pow(1 + retInflation / 100, yearsToRetire);
  const retirementCorpus = futureMonthlyExpense * 12 * 25;

  // 4. Goal-Based Monthly Savings Calculator
  const [goalTarget, setGoalTarget] = useState(150000);
  const [goalSaved, setGoalSaved] = useState(30000);
  const [goalMonths, setGoalMonths] = useState(18);
  const requiredMonthlyGoal = Math.max(0, goalTarget - goalSaved) / Math.max(1, goalMonths);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Financial Planning Calculators</h1>
        <p className="text-sm text-slate-500">
          Simple calculators for monthly deposits, loan EMIs, retirement planning, and goal timelines. {disclaimer}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">1. SIP / Recurring Deposit Calculator</h2>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Monthly (₹)</label>
              <input
                type="number"
                min={100}
                value={sipMonthly}
                onChange={(e) => setSipMonthly(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Return (% p.a.)</label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={sipRate}
                onChange={(e) => setSipRate(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Years</label>
              <input
                type="number"
                min={1}
                value={sipYears}
                onChange={(e) => setSipYears(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-sm space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-600">Total Invested</span>
              <span className="font-mono-num font-semibold">{formatINR(sipInvested)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Estimated Gain</span>
              <span className="font-mono-num font-semibold text-emerald-700">{formatINR(sipFuture - sipInvested)}</span>
            </div>
            <div className="flex justify-between pt-1 border-t border-slate-200">
              <span className="font-semibold text-slate-900">Maturity Value</span>
              <span className="font-mono-num font-bold text-slate-900">{formatINR(sipFuture)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">2. Loan EMI Calculator</h2>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Loan (₹)</label>
              <input
                type="number"
                min={1000}
                value={emiPrincipal}
                onChange={(e) => setEmiPrincipal(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Interest (% p.a.)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={emiRate}
                onChange={(e) => setEmiRate(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Tenure (Years)</label>
              <input
                type="number"
                min={1}
                value={emiYears}
                onChange={(e) => setEmiYears(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-sm space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span className="font-semibold text-slate-900">Monthly EMI</span>
              <span className="font-mono-num font-bold text-red-700">{formatINR(monthlyEmi)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Total Interest</span>
              <span className="font-mono-num font-semibold">{formatINR(emiTotal - emiPrincipal)}</span>
            </div>
            <div className="flex justify-between pt-1 border-t border-slate-200">
              <span className="text-slate-600">Total Payable</span>
              <span className="font-mono-num font-semibold">{formatINR(emiTotal)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">3. Retirement Corpus Estimator</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Age</label>
              <input
                type="number"
                value={retAge}
                onChange={(e) => setRetAge(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Retire Age</label>
              <input
                type="number"
                value={retTargetAge}
                onChange={(e) => setRetTargetAge(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Expense/mo (₹)</label>
              <input
                type="number"
                value={retExpense}
                onChange={(e) => setRetExpense(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Inflation (%)</label>
              <input
                type="number"
                step={0.5}
                value={retInflation}
                onChange={(e) => setRetInflation(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-sm space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-600">Est. Monthly Expense at {retTargetAge}</span>
              <span className="font-mono-num font-semibold">{formatINR(futureMonthlyExpense)}</span>
            </div>
            <div className="flex justify-between pt-1 border-t border-slate-200">
              <span className="font-semibold text-slate-900">Suggested Corpus (25x annual)</span>
              <span className="font-mono-num font-bold text-teal-700">{formatINR(retirementCorpus)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">4. Goal-Based Monthly Savings Calculator</h2>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Target (₹)</label>
              <input
                type="number"
                min={0}
                value={goalTarget}
                onChange={(e) => setGoalTarget(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Saved Already (₹)</label>
              <input
                type="number"
                min={0}
                value={goalSaved}
                onChange={(e) => setGoalSaved(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Months Left</label>
              <input
                type="number"
                min={1}
                value={goalMonths}
                onChange={(e) => setGoalMonths(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-sm flex justify-between items-center tabular-nums">
            <span className="font-semibold text-slate-900">Monthly Saving Required</span>
            <span className="font-mono-num text-lg font-bold text-teal-700">{formatINR(requiredMonthlyGoal)}/mo</span>
          </div>
        </div>
      </div>
    </div>
  );
}
