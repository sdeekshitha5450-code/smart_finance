import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Download, Lightbulb, Search } from 'lucide-react';
import {
  createCategory,
  exportTransactionsCsv,
  fetchBudgetData,
  removeTransaction,
  saveBudgetLimit,
  saveTransaction,
  type SessionState,
} from '../lib/dataClient';
import {
  formatINR,
  type BudgetRow,
  type CategoryItem,
  type DashboardData,
  type TransactionItem,
  type UserProfile,
} from '../types';
import { ExpenseBreakdownChart, IncomeExpenseTrendChart } from './Charts';

interface BusinessViewProps {
  session: SessionState;
  user: UserProfile;
  dashboardData: DashboardData | null;
  onDataChanged: () => void;
  onNavigate: (tab: 'tips' | 'planners' | 'advisor' | 'profile') => void;
}

const BUSINESS_PAYMENT_MODES = [
  'UPI',
  'Bank Transfer',
  'NEFT / RTGS',
  'Cash',
  'Debit Card',
  'Credit Card',
  'Cheque',
];

export function BusinessView({ session, user, dashboardData, onDataChanged, onNavigate }: BusinessViewProps) {
  const [monthKey, setMonthKey] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [budgetRows, setBudgetRows] = useState<BudgetRow[]>([]);
  const [summary, setSummary] = useState<{
    total_income: number;
    total_expenses: number;
    net_savings: number;
    savings_rate: number;
  }>({ total_income: 0, total_expenses: 0, net_savings: 0, savings_rate: 0 });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Form states
  const [editingTx, setEditingTx] = useState<TransactionItem | null>(null);
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<number>(0);
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [note, setNote] = useState('');

  const [newCatName, setNewCatName] = useState('');
  const [newCatKind, setNewCatKind] = useState<'expense' | 'income'>('expense');
  const [limitInputs, setLimitInputs] = useState<Record<number, string>>({});

  // Ledger filters
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.kind === txType),
    [categories, txType]
  );

  useEffect(() => {
    if (visibleCategories.length === 0) return;
    if (!visibleCategories.some((c) => c.id === categoryId)) {
      setCategoryId(visibleCategories[0].id);
    }
  }, [visibleCategories, categoryId]);

  async function loadBusiness(mk = monthKey) {
    setLoading(true);
    try {
      const data = await fetchBudgetData(session, mk, 'business');
      setCategories(data.categories);
      setTransactions(data.transactions);
      setBudgetRows(data.budget_rows);
      setSummary(data.summary);
      const matchingCats = (data.categories as CategoryItem[]).filter((c) => c.kind === txType);
      if (matchingCats.length > 0 && !matchingCats.some((c) => c.id === categoryId)) {
        setCategoryId(matchingCats[0].id);
      }
      const limMap: Record<number, string> = {};
      for (const r of data.budget_rows as BudgetRow[]) {
        limMap[r.category.id] = r.limit > 0 ? String(Math.round(r.limit)) : '';
      }
      setLimitInputs(limMap);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setEditingTx(null);
    setAmount('');
    setNote('');
    setMessage('');
    setErrorMsg('');
    loadBusiness(monthKey);
  }, [monthKey, session]);

  async function handleSaveTransaction(e: FormEvent) {
    e.preventDefault();
    setMessage('');
    setErrorMsg('');
    const numAmt = Number(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      setErrorMsg('Please enter a positive amount.');
      return;
    }
    try {
      await saveTransaction(session, {
        id: editingTx?.id,
        tx_type: txType,
        scope: 'business',
        amount: numAmt,
        category_id: categoryId,
        tx_date: txDate,
        payment_mode: paymentMode,
        note,
      });
      setAmount('');
      setNote('');
      setEditingTx(null);
      setMessage(editingTx ? 'Business entry updated.' : 'Business entry recorded.');
      const nextMonth = txDate.slice(0, 7);
      await loadBusiness(nextMonth);
      setMonthKey(nextMonth);
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save business entry.');
    }
  }

  async function handleDeleteTx(id: number) {
    await removeTransaction(session, id);
    await loadBusiness(monthKey);
    onDataChanged();
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setMessage('');
    setErrorMsg('');
    try {
      await createCategory(session, newCatName.trim(), newCatKind, 'business');
      setNewCatName('');
      setMessage('Business sector added.');
      await loadBusiness(monthKey);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add business sector.');
    }
  }

  async function handleSaveLimit(catId: number) {
    const val = Number(limitInputs[catId] || 0);
    await saveBudgetLimit(session, catId, monthKey, val);
    setMessage('Business sector budget limit saved.');
    await loadBusiness(monthKey);
  }

  async function handleExportCSV() {
    const blob = await exportTransactionsCsv(session, 'business');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `business_ledger_${monthKey}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function startEdit(tx: TransactionItem) {
    setEditingTx(tx);
    setTxType(tx.tx_type);
    setAmount(String(tx.amount));
    setCategoryId(tx.category_id);
    setTxDate(tx.tx_date);
    setPaymentMode(tx.payment_mode);
    setNote(tx.note || '');
  }

  const sectorBreakdown = useMemo(
    () =>
      budgetRows
        .filter((r) => r.spent > 0)
        .map((r) => ({ name: r.category.name, amount: r.spent }))
        .sort((a, b) => b.amount - a.amount),
    [budgetRows]
  );

  const topSector = sectorBreakdown[0] || null;

  const filteredTransactions = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (ledgerTypeFilter !== 'all' && tx.tx_type !== ledgerTypeFilter) return false;
      if (!q) return true;
      return (
        (tx.category_name || '').toLowerCase().includes(q) ||
        (tx.note || '').toLowerCase().includes(q) ||
        (tx.payment_mode || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, ledgerTypeFilter, ledgerSearch]);

  const trendLabels = dashboardData?.business.trend.labels || [];
  const trendIncome = dashboardData?.business.trend.income || [];
  const trendExpense = dashboardData?.business.trend.expense || [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {user.business_name ? user.business_name : 'Business Financial Hub'}
          </h1>
          {(user.business_name || user.business_sector || user.gst_type) && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 tabular-nums">
              {user.business_sector && <span className="font-medium text-slate-800">{user.business_sector}</span>}
              {user.business_sector && user.gst_type && <span aria-hidden="true">·</span>}
              {user.gst_type && <span>{user.gst_type}</span>}
              {user.gstin && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">GSTIN: {user.gstin}</span>
                </>
              )}
              {(user.staff_count || 0) > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Team: {user.staff_count}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="text-teal-700 font-medium hover:underline cursor-pointer"
              >
                Edit Business Profile
              </button>
            </div>
          )}
          <p className="text-sm text-slate-500 max-w-2xl">
            Dedicated workspace for business revenue, sector expenses (Shop / Office Rent, Logistics &amp; Transport,
            Inventory, Staff Salaries, GST), and net profit tracking.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
          />
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download size={14} />
            <span>Export Business CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('tips')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lightbulb size={14} />
            <span>Business Tips</span>
          </button>
        </div>
      </div>

      {message && (
        <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-sm flex justify-between">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage('')} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Business KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Business Revenue ({monthKey})</div>
          <div className="text-xl font-bold font-mono-num text-emerald-700 mt-1">
            {formatINR(summary.total_income)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {(user.monthly_business_revenue || 0) > 0
              ? `Target: ${formatINR(user.monthly_business_revenue)}/mo`
              : 'Gross inflows logged'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Operating Expenses</div>
          <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">
            {formatINR(summary.total_expenses)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            {topSector ? `Top: ${topSector.name}` : 'No sector spends yet'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Net Business Profit</div>
          <div
            className={`text-xl font-bold font-mono-num mt-1 ${
              summary.net_savings >= 0 ? 'text-teal-700' : 'text-red-600'
            }`}
          >
            {formatINR(summary.net_savings)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Revenue minus operating costs</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Net Profit Margin</div>
          <div className="text-xl font-bold font-mono-num text-slate-900 mt-1">
            {summary.savings_rate.toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summary.total_income > 0
              ? summary.savings_rate >= 20
                ? 'Healthy operating margin'
                : 'Watch fixed sector costs'
              : 'Log revenue to calculate'}
          </div>
        </div>
      </div>

      {/* Business Visual Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Sector Expense Breakdown
              </h2>
              <p className="text-xs text-slate-500">Distribution across business sectors ({monthKey})</p>
            </div>
          </div>
          <ExpenseBreakdownChart data={sectorBreakdown} />
        </div>
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                6-Month Business Revenue vs Operating Expenses
              </h2>
              <p className="text-xs text-slate-500">Monthly cashflow trend across your business operations</p>
            </div>
          </div>
          <IncomeExpenseTrendChart labels={trendLabels} income={trendIncome} expense={trendExpense} />
        </div>
      </div>

      {/* Main Business Operations Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
              {editingTx ? 'Edit Business Entry' : 'Record Business Revenue / Expense'}
            </h2>
            <form onSubmit={handleSaveTransaction} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Entry Type</label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as 'expense' | 'income')}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="expense">Operating Expense</option>
                    <option value="income">Business Revenue</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="2500"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Business Sector</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(Number(e.target.value))}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  {visibleCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {BUSINESS_PAYMENT_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Vendor / Invoice Note</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Shop rent, transport freight, supplier bill #42"
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2 px-4 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer"
                >
                  {editingTx ? 'Update Entry' : 'Save Business Entry'}
                </button>
                {editingTx && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTx(null);
                      setAmount('');
                      setNote('');
                    }}
                    className="py-2 px-3 rounded-lg border border-slate-300 text-sm text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-3">
              Add Custom Business Sector
            </h2>
            <form onSubmit={handleAddCategory} className="flex gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="e.g. Packaging & Courier"
                required
                className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
              <select
                value={newCatKind}
                onChange={(e) => setNewCatKind(e.target.value as 'expense' | 'income')}
                className="px-2 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="expense">Expense</option>
                <option value="income">Revenue</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
              >
                Add
              </button>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-3">
              Business Sector Monthly Budgets
            </h2>
            <div className="space-y-4">
              {budgetRows.map((row) => {
                const barColor =
                  row.pct >= 100 ? 'bg-red-600' : row.pct >= 80 ? 'bg-amber-500' : 'bg-teal-600';
                return (
                  <div key={row.category.id} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-800">{row.category.name}</span>
                      <span className="font-mono-num text-slate-600">
                        {formatINR(row.spent)} / {formatINR(row.limit)}
                      </span>
                    </div>
                    {row.limit > 0 && (
                      <>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className={`h-full ${barColor}`} style={{ width: `${Math.min(100, row.pct)}%` }} />
                        </div>
                        {row.pct >= 100 && (
                          <div className="text-[11px] font-medium text-red-700">
                            Over sector budget ({row.pct.toFixed(0)}% used)
                          </div>
                        )}
                        {row.pct >= 80 && row.pct < 100 && (
                          <div className="text-[11px] font-medium text-amber-700">
                            Warning: 80%+ used ({row.pct.toFixed(0)}%)
                          </div>
                        )}
                      </>
                    )}
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min={0}
                        placeholder="Limit ₹"
                        value={limitInputs[row.category.id] ?? ''}
                        onChange={(e) => setLimitInputs({ ...limitInputs, [row.category.id]: e.target.value })}
                        className="flex-1 min-w-0 px-2 py-1 border border-slate-300 rounded-md text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveLimit(row.category.id)}
                        className="px-2.5 py-1 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Set
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Business Ledger ({monthKey})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'income', label: 'Revenue' },
                      { id: 'expense', label: 'Expenses' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLedgerTypeFilter(opt.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        ledgerTypeFilter === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Filter sector or note"
                    className="pl-7 pr-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white w-44"
                  />
                </div>
              </div>
            </div>

            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : filteredTransactions.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                {transactions.length === 0
                  ? `No business transactions logged for ${monthKey}. Record your shop rent, logistics, inventory, or sales revenue on the left.`
                  : 'No business transactions match your current filter.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">Business Sector</th>
                      <th className="py-2 pr-3 font-medium">Vendor / Note · Mode</th>
                      <th className="py-2 pr-3 font-medium text-right">Amount</th>
                      <th className="py-2 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-mono-num text-xs text-slate-600 whitespace-nowrap">
                          {tx.tx_date}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-slate-800">{tx.category_name || 'Other'}</td>
                        <td className="py-2.5 pr-3 text-xs text-slate-500">
                          {tx.note || '—'} · {tx.payment_mode}
                        </td>
                        <td
                          className={`py-2.5 pr-3 text-right font-mono-num font-semibold whitespace-nowrap ${
                            tx.tx_type === 'income' ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {tx.tx_type === 'income' ? '+' : '-'}
                          {formatINR(tx.amount)}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => startEdit(tx)}
                            className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTx(tx.id)}
                            className="text-xs font-medium text-red-600 hover:text-red-800 cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Business Guidance & Quick Tools */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Business Cashflow Discipline
              </h2>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('planners')}
                  className="font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  Loan EMI Planner
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('tips')}
                  className="font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  All Financial Tips &rarr;
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-semibold text-slate-900">Fixed Owner Draw</div>
                <p className="text-slate-600 leading-relaxed">
                  Transfer a fixed monthly salary from business profit to Personal Family so household spending stays predictable.
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-semibold text-slate-900">Control Core Overheads</div>
                <p className="text-slate-600 leading-relaxed">
                  Watch Shop / Office Rent, Logistics &amp; Transport, and Inventory ratios before taking on new fixed commitments.
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-semibold text-slate-900">Reserve GST &amp; Buffer</div>
                <p className="text-slate-600 leading-relaxed">
                  Ring-fence GST &amp; professional fees monthly and hold 2–3 months of fixed operating expenses as working capital.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
