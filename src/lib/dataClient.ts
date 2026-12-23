import {
  type DashboardData,
  type EmergencySummary,
  type SavingsGoalItem,
  type TrackerScope,
  type UserProfile,
} from '../types';

export interface SessionState {
  token: string;
  user: UserProfile;
  authType?: 'firebase' | 'local';
}

export async function fetchDashboard(session: SessionState): Promise<DashboardData> {
  const res = await fetch('/api/dashboard', {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  if (!res.ok) throw new Error('Failed to load dashboard');
  return res.json();
}

export async function fetchBudgetData(session: SessionState, monthKey: string, scope: TrackerScope) {
  const res = await fetch(
    `/api/budget?month=${encodeURIComponent(monthKey)}&scope=${encodeURIComponent(scope)}`,
    {
      headers: { Authorization: `Bearer ${session.token}` },
    }
  );
  if (!res.ok) throw new Error('Failed to load budget');
  return res.json();
}

export async function saveTransaction(
  session: SessionState,
  payload: {
    id?: number;
    tx_type: 'income' | 'expense';
    scope: TrackerScope;
    amount: number;
    category_id: number;
    tx_date: string;
    payment_mode: string;
    note: string;
  }
) {
  const url = payload.id ? `/api/budget/transactions/${payload.id}` : '/api/budget/transactions';
  const res = await fetch(url, {
    method: payload.id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Could not save transaction');
  }
}

export async function removeTransaction(session: SessionState, txId: number) {
  await fetch(`/api/budget/transactions/${txId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.token}` },
  });
}

export async function createCategory(
  session: SessionState,
  name: string,
  kind: 'expense' | 'income',
  scope: TrackerScope
) {
  const res = await fetch('/api/budget/categories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name, kind, scope }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Could not add category');
  }
}

export async function saveBudgetLimit(
  session: SessionState,
  categoryId: number,
  monthKey: string,
  monthlyLimit: number
) {
  await fetch('/api/budget/limits', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ category_id: categoryId, month_key: monthKey, monthly_limit: monthlyLimit }),
  });
}

export async function exportTransactionsCsv(session: SessionState, scope: TrackerScope): Promise<Blob> {
  const res = await fetch(`/api/budget/export.csv?scope=${encodeURIComponent(scope)}`, {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  return res.blob();
}

export async function fetchSavingsData(
  session: SessionState
): Promise<{ goals: SavingsGoalItem[]; emergency: EmergencySummary }> {
  const res = await fetch('/api/savings', {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  return res.json();
}

export async function createSavingsGoal(
  session: SessionState,
  payload: { name: string; target_amount: number; current_amount: number; target_date: string }
) {
  await fetch('/api/savings/goals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    body: JSON.stringify(payload),
  });
}

export async function contributeToGoal(session: SessionState, goalId: number, amount: number, note: string) {
  await fetch(`/api/savings/goals/${goalId}/contribute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ amount, note }),
  });
}

export async function removeSavingsGoal(session: SessionState, goalId: number) {
  await fetch(`/api/savings/goals/${goalId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session.token}` },
  });
}

export async function saveUserProfile(session: SessionState, updates: Partial<UserProfile>): Promise<UserProfile> {
  const res = await fetch('/api/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    body: JSON.stringify(updates),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to update profile');
  return data.user;
}
