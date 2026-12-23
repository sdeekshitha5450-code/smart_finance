import { useEffect, useState, type FormEvent } from 'react';
import {
  contributeToGoal,
  createSavingsGoal,
  fetchSavingsData,
  removeSavingsGoal,
  type SessionState,
} from '../lib/dataClient';
import { formatINR, type EmergencySummary, type SavingsGoalItem } from '../types';

interface SavingsViewProps {
  session: SessionState;
  onDataChanged: () => void;
}

function monthsUntil(targetDateStr: string): number {
  const now = new Date();
  const target = new Date(targetDateStr);
  const months = (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth());
  return Math.max(1, months);
}

export function SavingsView({ session, onDataChanged }: SavingsViewProps) {
  const [goals, setGoals] = useState<SavingsGoalItem[]>([]);
  const [emergency, setEmergency] = useState<EmergencySummary>({
    avg_monthly_expense: 0,
    target_emergency: 0,
    emergency_saved: 0,
    months_covered: 0,
  });
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().slice(0, 10);
  });

  const [contribAmount, setContribAmount] = useState<Record<number, string>>({});
  const [contribNote, setContribNote] = useState<Record<number, string>>({});

  async function loadSavings() {
    setLoading(true);
    try {
      const data = await fetchSavingsData(session);
      setGoals(data.goals);
      setEmergency(data.emergency);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSavings();
  }, [session]);

  async function handleCreateGoal(e: FormEvent) {
    e.preventDefault();
    await createSavingsGoal(session, {
      name,
      target_amount: Number(targetAmount),
      current_amount: Number(currentAmount || 0),
      target_date: targetDate,
    });
    setName('');
    setTargetAmount('');
    setCurrentAmount('0');
    await loadSavings();
    onDataChanged();
  }

  async function handleContribute(goalId: number) {
    const amt = Number(contribAmount[goalId] || 0);
    if (!Number.isFinite(amt) || amt <= 0) return;
    await contributeToGoal(session, goalId, amt, contribNote[goalId] || 'Monthly deposit');
    setContribAmount({ ...contribAmount, [goalId]: '' });
    setContribNote({ ...contribNote, [goalId]: '' });
    await loadSavings();
    onDataChanged();
  }

  async function handleDeleteGoal(goalId: number) {
    await removeSavingsGoal(session, goalId);
    await loadSavings();
    onDataChanged();
  }

  const emergencyPct = Math.min(100, (emergency.months_covered / 6) * 100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Savings Goals &amp; Emergency Fund</h1>
        <p className="text-sm text-slate-500">
          Track family milestones and maintain a 6-month emergency cushion based on your average spending.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Emergency Fund Tracker (6 × Average Monthly Expenses)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Average monthly expense: {formatINR(emergency.avg_monthly_expense)} · 6-month target:{' '}
              <span className="font-semibold text-slate-900">{formatINR(emergency.target_emergency)}</span>
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold font-mono-num text-teal-700">
              {emergency.months_covered.toFixed(1)} / 6 mo
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              Saved in Emergency goals: {formatINR(emergency.emergency_saved)}
            </div>
          </div>
        </div>
        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
          <div className="h-full bg-teal-600 rounded-full" style={{ width: `${emergencyPct}%` }} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 h-fit">
          <h2 className="font-display text-base font-semibold text-slate-900 mb-4">Create Savings Goal</h2>
          <form onSubmit={handleCreateGoal} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Goal Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Emergency Fund or Gold"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Amount (₹)</label>
              <input
                type="number"
                min={100}
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Starting Saved Amount (₹)</label>
              <input
                type="number"
                min={0}
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Date</label>
              <input
                type="date"
                required
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 px-4 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer"
            >
              Create Goal
            </button>
          </form>
        </div>

        <div className="lg:col-span-8">
          {loading ? (
            <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ) : goals.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No savings goals yet. Create your first goal (try naming one &ldquo;Emergency Fund&rdquo; to track your 6-month buffer).
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {goals.map((g) => {
                const rawPct = g.target_amount > 0 ? (g.current_amount / g.target_amount) * 100 : 0;
                const remaining = Math.max(0, g.target_amount - g.current_amount);
                const monthsLeft = monthsUntil(g.target_date);
                const reqMonthly = remaining / monthsLeft;

                return (
                  <div key={g.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-semibold text-slate-900">{g.name}</h3>
                          <p className="text-xs text-slate-500">
                            Target: {g.target_date} · {monthsLeft} months left
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(g.id)}
                          className="text-xs text-red-600 hover:text-red-800 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs font-mono-num mb-1">
                          <span className="font-semibold text-teal-700">{formatINR(g.current_amount)} saved</span>
                          <span className="text-slate-600">{formatINR(g.target_amount)}</span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-teal-600 rounded-full" style={{ width: `${Math.min(100, rawPct)}%` }} />
                        </div>
                        <div className="text-xs text-slate-600 mt-2 tabular-nums">
                          <span className="font-semibold text-slate-900">{rawPct.toFixed(1)}% complete</span> · Need{' '}
                          <span className="font-semibold text-slate-900">{formatINR(reqMonthly)}/mo</span> to hit deadline
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex gap-1.5">
                      <input
                        type="number"
                        min={1}
                        placeholder="Add ₹"
                        value={contribAmount[g.id] || ''}
                        onChange={(e) => setContribAmount({ ...contribAmount, [g.id]: e.target.value })}
                        className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Note"
                        value={contribNote[g.id] || ''}
                        onChange={(e) => setContribNote({ ...contribNote, [g.id]: e.target.value })}
                        className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleContribute(g.id)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
