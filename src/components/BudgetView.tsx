import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
  type TrackerScope,
  type TransactionItem,
} from '../types';

interface BudgetViewProps {
  scope: TrackerScope;
  session: SessionState;
  onDataChanged: () => void;
}

const SCOPE_COPY: Record<
  TrackerScope,
  {
    title: string;
    subtitle: string;
    incomeLabel: string;
    expenseLabel: string;
    netLabel: string;
    rateLabel: string;
    formTitleAdd: string;
    formTitleEdit: string;
    notePlaceholder: string;
    categoryPlaceholder: string;
    budgetHeading: string;
    exportFilename: string;
    paymentModes: string[];
  }
> = {
  personal: {
    title: 'Personal Family Expense Tracker',
    subtitle:
      'Track household income, family living expenses (groceries, rent, utilities, transport, healthcare), and monthly limits.',
    incomeLabel: 'Family Income',
    expenseLabel: 'Family Expenses',
    netLabel: 'Net Savings',
    rateLabel: 'Savings Rate',
    formTitleAdd: 'Add Personal Income / Expense',
    formTitleEdit: 'Edit Personal Transaction',
    notePlaceholder: 'e.g. Monthly groceries, school fees, house rent',
    categoryPlaceholder: 'e.g. Festival, Childcare',
    budgetHeading: 'Family Category Monthly Budgets',
    exportFilename: 'personal_family_transactions.csv',
    paymentModes: ['UPI', 'Cash', 'Bank Transfer', 'Debit Card', 'Credit Card'],
  },
  business: {
    title: 'Business Expense & Revenue Tracker',
    subtitle:
      'Track business revenue and sector costs including Shop / Office Rent, Logistics & Transport, Inventory & Raw Materials, Staff Salaries, Marketing, Equipment, and GST.',
    incomeLabel: 'Business Revenue',
    expenseLabel: 'Operating Expenses',
    netLabel: 'Net Profit',
    rateLabel: 'Profit Margin',
    formTitleAdd: 'Add Business Revenue / Expense',
    formTitleEdit: 'Edit Business Transaction',
    notePlaceholder: 'e.g. Shop rent, vendor delivery, raw materials invoice',
    categoryPlaceholder: 'e.g. Packaging & Courier',
    budgetHeading: 'Business Sector Monthly Budgets',
    exportFilename: 'business_transactions.csv',
    paymentModes: ['UPI', 'Bank Transfer', 'NEFT / RTGS', 'Cash', 'Debit Card', 'Credit Card', 'Cheque'],
  },
};

export function BudgetView({ scope, session, onDataChanged }: BudgetViewProps) {
  const copy = SCOPE_COPY[scope];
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
    savings_target_pct?: number;
    savings_target_amount?: number;
    savings_actual?: number;
  }>({ total_income: 0, total_expenses: 0, net_savings: 0, savings_rate: 0 });
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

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

  async function loadBudget(mk = monthKey) {
    setLoading(true);
    try {
      const data = await fetchBudgetData(session, mk, scope);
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
    loadBudget(monthKey);
  }, [monthKey, scope, session]);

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
        scope,
        amount: numAmt,
        category_id: categoryId,
        tx_date: txDate,
        payment_mode: paymentMode,
        note,
      });
      setAmount('');
      setNote('');
      setEditingTx(null);
      setMessage(editingTx ? 'Transaction updated.' : 'Transaction added.');
      const nextMonth = txDate.slice(0, 7);
      await loadBudget(nextMonth);
      setMonthKey(nextMonth);
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save transaction.');
    }
  }

  async function handleDeleteTx(id: number) {
    await removeTransaction(session, id);
    await loadBudget(monthKey);
    onDataChanged();
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setMessage('');
    setErrorMsg('');
    try {
      await createCategory(session, newCatName.trim(), newCatKind, scope);
      setNewCatName('');
      setMessage('Category added.');
      await loadBudget(monthKey);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add category.');
    }
  }

  async function handleSaveLimit(catId: number) {
    const val = Number(limitInputs[catId] || 0);
    await saveBudgetLimit(session, catId, monthKey, val);
    setMessage('Category monthly budget saved.');
    await loadBudget(monthKey);
  }

  async function handleExportCSV() {
    const blob = await exportTransactionsCsv(session, scope);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = copy.exportFilename;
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">{copy.title}</h1>
          <p className="text-sm text-slate-500 max-w-2xl">{copy.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
          />
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            Export CSV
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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">{copy.incomeLabel}</div>
          <div className="text-xl font-bold font-mono-num text-emerald-700">{formatINR(summary.total_income)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">{copy.expenseLabel}</div>
          <div className="text-xl font-bold font-mono-num text-slate-900">{formatINR(summary.total_expenses)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">{copy.netLabel}</div>
          <div
            className={`text-xl font-bold font-mono-num ${
              summary.net_savings >= 0 ? 'text-teal-700' : 'text-red-600'
            }`}
          >
            {formatINR(summary.net_savings)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">{copy.rateLabel}</div>
          <div className="text-xl font-bold font-mono-num text-slate-900">{summary.savings_rate.toFixed(1)}%</div>
        </div>
      </div>

      {scope === 'personal' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Fixed Family Monthly Savings Rule (10% Every Month)
              </h2>
              <p className="text-xs text-slate-500">
                Automatically reserves 10% of monthly family income ({formatINR(summary.savings_target_amount || 0)}) toward household savings.
              </p>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-sm font-bold font-mono-num text-teal-700">
                {formatINR(summary.savings_actual ?? summary.net_savings)} / {formatINR(summary.savings_target_amount || 0)}
              </div>
              <div className="text-[11px] text-slate-500">
                {(summary.savings_target_amount || 0) > 0
                  ? (summary.savings_actual ?? summary.net_savings) >= (summary.savings_target_amount || 0)
                    ? '10% monthly goal met'
                    : `Save ${formatINR(
                        Math.max(0, (summary.savings_target_amount || 0) - (summary.savings_actual ?? summary.net_savings))
                      )} more to reach 10%`
                  : 'Log monthly family income to set 10% amount'}
              </div>
            </div>
          </div>
          {(summary.savings_target_amount || 0) > 0 && (
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  (summary.savings_actual ?? summary.net_savings) >= (summary.savings_target_amount || 0)
                    ? 'bg-emerald-600'
                    : 'bg-teal-600'
                }`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(
                      0,
                      ((summary.savings_actual ?? summary.net_savings) / (summary.savings_target_amount || 1)) * 100
                    )
                  )}%`,
                }}
              />
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
              {editingTx ? copy.formTitleEdit : copy.formTitleAdd}
            </h2>
            <form onSubmit={handleSaveTransaction} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as 'expense' | 'income')}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="expense">Expense</option>
                    <option value="income">{scope === 'business' ? 'Revenue / Income' : 'Income'}</option>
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
                    placeholder="500"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {scope === 'business' ? 'Business Sector / Category' : 'Category'}
                </label>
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {copy.paymentModes.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Note</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={copy.notePlaceholder}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2 px-4 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer"
                >
                  {editingTx ? 'Update' : 'Save Transaction'}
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
              {scope === 'business' ? 'Add Business Sector / Category' : 'Add Custom Category'}
            </h2>
            <form onSubmit={handleAddCategory} className="flex gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder={copy.categoryPlaceholder}
                required
                className="flex-1 min-w-0 px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm"
              />
              <select
                value={newCatKind}
                onChange={(e) => setNewCatKind(e.target.value as 'expense' | 'income')}
                className="px-2 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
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
            <h2 className="font-display text-base font-semibold text-slate-900 mb-3">{copy.budgetHeading}</h2>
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
                            Over budget ({row.pct.toFixed(0)}% used)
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
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-4">
              {scope === 'business' ? `Business Ledger (${monthKey})` : `Family Transactions (${monthKey})`}
            </h2>
            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : transactions.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No {scope === 'business' ? 'business' : 'personal family'} transactions logged for {monthKey}. Use the form on the left to record your first entry.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">{scope === 'business' ? 'Sector' : 'Category'}</th>
                      <th className="py-2 pr-3 font-medium">Note · Mode</th>
                      <th className="py-2 pr-3 font-medium text-right">Amount</th>
                      <th className="py-2 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-mono-num text-xs text-slate-600 whitespace-nowrap">{tx.tx_date}</td>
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

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {scope === 'business' ? 'Business Financial Tips' : 'Family Financial Tips'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {(scope === 'business'
                ? [
                    {
                      title: 'Pay a fixed owner draw',
                      body: 'Transfer a consistent monthly salary from business profit to Personal Family instead of mixing till cash.',
                    },
                    {
                      title: 'Control top sector ratios',
                      body: 'Track Shop / Office Rent, Inventory, and Logistics & Transport monthly so fixed overheads stay predictable.',
                    },
                    {
                      title: 'Reserve GST & tax early',
                      body: 'Set aside GST & professional fee obligations as revenue arrives so quarterly filings stay stress-free.',
                    },
                  ]
                : [
                    {
                      title: 'Save 10% on salary day',
                      body: 'Move your fixed 10% family savings into a dedicated savings account or RD before monthly spending begins.',
                    },
                    {
                      title: 'Cap variable categories',
                      body: 'Set monthly limits for Groceries, Transport, and Entertainment to trigger early 80% budget alerts.',
                    },
                    {
                      title: 'Protect emergency cash',
                      body: 'Build 6 months of core family expenses before locking surplus funds into long-term investments.',
                    },
                  ]
              ).map((tip) => (
                <div key={tip.title} className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-semibold text-slate-900">{tip.title}</div>
                  <p className="text-slate-600 leading-relaxed">{tip.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
