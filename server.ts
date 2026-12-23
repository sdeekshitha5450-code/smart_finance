import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DB_PATH = path.join(__dirname, 'homefinance_preview.db');
const FIREBASE_CONFIG_PATH = path.join(__dirname, 'firebase-applet-config.json');

const FIREBASE_PROJECT_ID: string = (() => {
  try {
    if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8')) as { projectId?: string };
      return String(parsed.projectId || '').trim();
    }
  } catch {
    // Ignore parse failures
  }
  return '';
})();

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    age INTEGER DEFAULT 30,
    state TEXT DEFAULT 'Karnataka',
    monthly_income REAL DEFAULT 0,
    family_size INTEGER DEFAULT 4,
    occupation TEXT DEFAULT 'salaried',
    gender TEXT DEFAULT 'Female',
    social_category TEXT DEFAULT 'General',
    is_bpl INTEGER DEFAULT 0,
    is_admin INTEGER DEFAULT 0,
    preferred_lang TEXT DEFAULT 'en',
    photo_url TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'expense',
    scope TEXT NOT NULL DEFAULT 'personal',
    is_default INTEGER DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    category_id INTEGER NOT NULL,
    tx_type TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT 'personal',
    amount REAL NOT NULL,
    tx_date TEXT NOT NULL,
    note TEXT DEFAULT '',
    payment_mode TEXT DEFAULT 'UPI',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    category_id INTEGER NOT NULL,
    month_key TEXT NOT NULL,
    monthly_limit REAL NOT NULL,
    UNIQUE(user_id, category_id, month_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS savings_goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    target_amount REAL NOT NULL,
    current_amount REAL NOT NULL DEFAULT 0,
    target_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    goal_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    contributed_on TEXT NOT NULL,
    note TEXT DEFAULT '',
    FOREIGN KEY (goal_id) REFERENCES savings_goals(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const SESSION_SECRET: string = (() => {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  const existing = db.prepare("SELECT value FROM app_settings WHERE key = 'session_secret'").get() as
    | { value: string }
    | undefined;
  if (existing?.value) {
    return existing.value;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare("INSERT INTO app_settings (key, value) VALUES ('session_secret', ?)").run(generated);
  return generated;
})();

try {
  db.exec("ALTER TABLE users ADD COLUMN photo_url TEXT DEFAULT ''");
} catch {
  // Column already exists
}

try {
  db.exec("ALTER TABLE users ADD COLUMN auth_provider TEXT DEFAULT 'local'");
} catch {
  // Column already exists
}

try {
  db.exec("ALTER TABLE categories ADD COLUMN scope TEXT NOT NULL DEFAULT 'personal'");
} catch {
  // Column already exists
}

try {
  db.exec("ALTER TABLE transactions ADD COLUMN scope TEXT NOT NULL DEFAULT 'personal'");
} catch {
  // Column already exists
}

try {
  db.exec("ALTER TABLE users ADD COLUMN account_type TEXT DEFAULT 'family'");
} catch {
  // Column already exists
}

try {
  db.exec("ALTER TABLE users ADD COLUMN business_name TEXT DEFAULT ''");
} catch {
  // Column already exists
}

try {
  db.exec("ALTER TABLE users ADD COLUMN business_sector TEXT DEFAULT ''");
} catch {
  // Column already exists
}

try {
  db.exec("ALTER TABLE users ADD COLUMN gst_type TEXT DEFAULT 'Unregistered / Small Shop'");
} catch {
  // Column already exists
}

try {
  db.exec("ALTER TABLE users ADD COLUMN gstin TEXT DEFAULT ''");
} catch {
  // Column already exists
}

try {
  db.exec('ALTER TABLE users ADD COLUMN staff_count INTEGER DEFAULT 1');
} catch {
  // Column already exists
}

try {
  db.exec('ALTER TABLE users ADD COLUMN monthly_business_revenue REAL DEFAULT 0');
} catch {
  // Column already exists
}

type TrackerScope = 'personal' | 'business';

function normalizeScope(raw: unknown): TrackerScope {
  return raw === 'business' ? 'business' : 'personal';
}

const DEFAULT_PERSONAL_CATEGORIES: Array<[string, string]> = [
  ['Groceries', 'expense'],
  ['Rent', 'expense'],
  ['Utilities', 'expense'],
  ['Transport', 'expense'],
  ['Education', 'expense'],
  ['Healthcare', 'expense'],
  ['EMI/Loans', 'expense'],
  ['Entertainment', 'expense'],
  ['Savings', 'expense'],
  ['Other', 'expense'],
  ['Salary / Wages', 'income'],
  ['Family / Other Income', 'income'],
];

const DEFAULT_BUSINESS_CATEGORIES: Array<[string, string]> = [
  ['Shop / Office Rent', 'expense'],
  ['Inventory & Raw Materials', 'expense'],
  ['Staff Salaries & Wages', 'expense'],
  ['Logistics & Transport', 'expense'],
  ['Business Utilities & Internet', 'expense'],
  ['Marketing & Advertising', 'expense'],
  ['Equipment & Maintenance', 'expense'],
  ['GST & Professional Fees', 'expense'],
  ['Business Loan EMI', 'expense'],
  ['Other Business Expense', 'expense'],
  ['Product Sales', 'income'],
  ['Service Revenue', 'income'],
  ['Client Retainer / Contract', 'income'],
  ['Other Business Income', 'income'],
];

function ensureUserDefaultCategories(userId: number) {
  const personalCount = db
    .prepare("SELECT COUNT(*) as cnt FROM categories WHERE user_id = ? AND scope = 'personal'")
    .get(userId) as unknown as { cnt: number };
  const insertCat = db.prepare(
    'INSERT INTO categories (user_id, name, kind, scope, is_default) VALUES (?, ?, ?, ?, 1)'
  );
  if (!personalCount || personalCount.cnt === 0) {
    for (const [cname, kind] of DEFAULT_PERSONAL_CATEGORIES) {
      insertCat.run(userId, cname, kind, 'personal');
    }
  }
  const businessCount = db
    .prepare("SELECT COUNT(*) as cnt FROM categories WHERE user_id = ? AND scope = 'business'")
    .get(userId) as unknown as { cnt: number };
  if (!businessCount || businessCount.cnt === 0) {
    for (const [cname, kind] of DEFAULT_BUSINESS_CATEGORIES) {
      insertCat.run(userId, cname, kind, 'business');
    }
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function signToken(userId: number): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + 7 * 24 * 3600 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as { uid: number; exp: number };
    if (Date.now() > parsed.exp) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && cachedFirebaseCerts && Date.now() < cachedFirebaseCerts.expiresAt) {
    return cachedFirebaseCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase public certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  cachedFirebaseCerts = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

interface FirebaseTokenClaims {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<FirebaseTokenClaims> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Firebase project ID is not configured.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid Firebase token header.');
  }

  let certs = await getFirebasePublicCerts();
  let cert = certs[header.kid];
  if (!cert) {
    certs = await getFirebasePublicCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error('Unknown Firebase signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64, 'base64url');
  if (!verifier.verify(cert, sigBuf)) {
    throw new Error('Invalid Firebase token signature.');
  }

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== expectedIssuer ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 600
  ) {
    throw new Error('Firebase token claims validation failed.');
  }

  const email = String(payload.email || '').trim().toLowerCase();
  if (!email || payload.email_verified !== true) {
    throw new Error('A verified Google email address is required.');
  }

  return {
    sub: payload.sub,
    email,
    email_verified: true,
    name: payload.name,
    picture: payload.picture,
  };
}

const USER_SELECT_COLS =
  'id, email, name, age, state, monthly_income, family_size, occupation, gender, social_category, is_bpl, is_admin, preferred_lang, photo_url, account_type, business_name, business_sector, gst_type, gstin, staff_count, monthly_business_revenue';

interface UserRow {
  id: number;
  email: string;
  name: string;
  age: number;
  state: string;
  monthly_income: number;
  family_size: number;
  occupation: string;
  gender: string;
  social_category: string;
  is_bpl: number;
  is_admin: number;
  preferred_lang: string;
  photo_url?: string;
  account_type?: string;
  business_name?: string;
  business_sector?: string;
  gst_type?: string;
  gstin?: string;
  staff_count?: number;
  monthly_business_revenue?: number;
}

function formatINR(amount: number): string {
  const rounded = Math.round(amount || 0);
  const abs = Math.abs(rounded).toLocaleString('en-IN');
  return rounded < 0 ? `-₹${abs}` : `₹${abs}`;
}

function seedDemoUser() {
  const demoEmail = 'asha@homefinance.in';
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(demoEmail) as { id: number } | undefined;
  if (existing) {
    ensureUserDefaultCategories(existing.id);
    return;
  }

  const res = db
    .prepare(
      `INSERT INTO users (email, password_hash, name, age, state, monthly_income, family_size, occupation, gender, social_category, is_bpl, is_admin, preferred_lang)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(demoEmail, hashPassword('Demo@1234'), 'Asha Kulkarni', 34, 'Karnataka', 38000, 4, 'self-employed', 'Female', 'General', 0, 1, 'en');
  const userId = Number(res.lastInsertRowid);

  ensureUserDefaultCategories(userId);
  const userCats = db
    .prepare('SELECT id, name, scope FROM categories WHERE user_id = ?')
    .all(userId) as unknown as Array<{ id: number; name: string; scope: string }>;
  const personalCatMap: Record<string, number> = {};
  for (const c of userCats) {
    if (c.scope === 'personal') personalCatMap[c.name] = c.id;
  }

  const today = new Date();
  const insertTx = db.prepare(
    "INSERT INTO transactions (user_id, category_id, tx_type, scope, amount, tx_date, note, payment_mode) VALUES (?, ?, ?, 'personal', ?, ?, ?, ?)"
  );
  for (let offset = 0; offset < 6; offset++) {
    const d = new Date(today.getFullYear(), today.getMonth() - offset, 2);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    insertTx.run(userId, personalCatMap['Salary / Wages'], 'income', 38000, `${ym}-02`, 'Monthly household earnings', 'Bank Transfer');
    const expenses: Array<[string, number, string, string, string]> = [
      ['Groceries', 8200 + (offset % 2) * 350, 'Ration & fresh vegetables', 'UPI', '05'],
      ['Rent', 9500, 'House rent', 'Bank Transfer', '06'],
      ['Utilities', 1800 + (offset % 3) * 150, 'Electricity, water & LPG', 'UPI', '10'],
      ['Transport', 2100, 'Bus & auto commute', 'Cash', '12'],
      ['Education', 3500, 'School fees & books', 'UPI', '15'],
      ['Healthcare', 1400, 'Clinic & medicines', 'Cash', '18'],
      ['Entertainment', 1200, 'Family outing', 'UPI', '22'],
    ];
    for (const [cname, amt, note, mode, dayStr] of expenses) {
      insertTx.run(userId, personalCatMap[cname], 'expense', amt, `${ym}-${dayStr}`, note, mode);
    }
  }

  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const insertBudget = db.prepare('INSERT INTO budgets (user_id, category_id, month_key, monthly_limit) VALUES (?, ?, ?, ?)');
  const defaultBudgets: Array<[string, number]> = [
    ['Groceries', 9000],
    ['Rent', 9500],
    ['Utilities', 2500],
    ['Transport', 2500],
    ['Entertainment', 1500],
  ];
  for (const [cname, lim] of defaultBudgets) {
    insertBudget.run(userId, personalCatMap[cname], currentMonth, lim);
  }

  const nextYear = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate()).toISOString().slice(0, 10);
  const twoYears = new Date(today.getFullYear() + 2, today.getMonth(), today.getDate()).toISOString().slice(0, 10);
  const g1 = db
    .prepare('INSERT INTO savings_goals (user_id, name, target_amount, current_amount, target_date) VALUES (?, ?, ?, ?, ?)')
    .run(userId, 'Family Emergency Fund', 165000, 92000, nextYear);
  db.prepare('INSERT INTO savings_goals (user_id, name, target_amount, current_amount, target_date) VALUES (?, ?, ?, ?, ?)').run(
    userId,
    'Child Higher Education Fund',
    250000,
    65000,
    twoYears
  );
  db.prepare('INSERT INTO contributions (goal_id, user_id, amount, contributed_on, note) VALUES (?, ?, ?, ?, ?)').run(
    Number(g1.lastInsertRowid),
    userId,
    10000,
    today.toISOString().slice(0, 10),
    'Monthly surplus transfer'
  );
}

seedDemoUser();

function getLastNMonths(n: number): string[] {
  const today = new Date();
  const months: string[] = [];
  let y = today.getFullYear();
  let m = today.getMonth() + 1;
  for (let i = 0; i < n; i++) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return months.reverse();
}

function computeEmergencySummary(userId: number) {
  const months = getLastNMonths(6);
  const startStr = `${months[0]}-01`;
  const personalRows = db
    .prepare(
      "SELECT substr(tx_date, 1, 7) as mk, SUM(amount) as total FROM transactions WHERE user_id = ? AND scope = 'personal' AND tx_type = 'expense' AND tx_date >= ? GROUP BY mk"
    )
    .all(userId, startStr) as Array<{ mk: string; total: number }>;

  const rows =
    personalRows.length > 0
      ? personalRows
      : (db
          .prepare(
            "SELECT substr(tx_date, 1, 7) as mk, SUM(amount) as total FROM transactions WHERE user_id = ? AND tx_type = 'expense' AND tx_date >= ? GROUP BY mk"
          )
          .all(userId, startStr) as Array<{ mk: string; total: number }>);

  const avgMonthlyExpense = rows.length > 0 ? rows.reduce((s, r) => s + r.total, 0) / rows.length : 0;
  const targetEmergency = avgMonthlyExpense * 6;
  const goals = db.prepare('SELECT name, current_amount FROM savings_goals WHERE user_id = ?').all(userId) as Array<{
    name: string;
    current_amount: number;
  }>;
  const emergencySaved = goals.filter((g) => g.name.toLowerCase().includes('emergency')).reduce((s, g) => s + g.current_amount, 0);
  const monthsCovered = avgMonthlyExpense > 0 ? emergencySaved / avgMonthlyExpense : 0;

  return {
    avg_monthly_expense: avgMonthlyExpense,
    target_emergency: targetEmergency,
    emergency_saved: emergencySaved,
    months_covered: monthsCovered,
  };
}

async function getAdvisorReply(message: string, userContext: Record<string, unknown>): Promise<string> {
  const provider = (process.env.LLM_PROVIDER || '').trim().toLowerCase();
  const apiKey = (process.env.LLM_API_KEY || '').trim();

  if (provider === 'openai' && apiKey) {
    try {
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content:
                'You are HomeFinance Guide, a friendly financial literacy assistant for Indian families and small business owners. Use ₹ formatting, keep answers concise, and note this is educational guidance only. Context: ' +
                JSON.stringify(userContext),
            },
            { role: 'user', content: message },
          ],
          max_tokens: 350,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { choices: Array<{ message: { content: string } }> };
        if (data.choices?.[0]?.message?.content) return data.choices[0].message.content;
      }
    } catch {
      // Fallback gracefully to deterministic FAQ engine
    }
  }

  const q = message.toLowerCase();
  const name = String(userContext.name || 'Friend');
  const income = Number(userContext.monthly_income || 0);
  const expenses = Number(userContext.monthly_expenses || 0);
  const emergencyMonths = Number(userContext.emergency_months || 0);
  const businessIncome = Number(userContext.business_income || 0);
  const businessExpenses = Number(userContext.business_expenses || 0);

  if (['business', 'shop', 'vendor', 'inventory', 'staff', 'logistics', 'profit', 'margin', 'separate', 'client'].some((k) => q.includes(k))) {
    const netProfit = businessIncome - businessExpenses;
    return (
      `Hi ${name}, separating Personal Family and Business cashflows keeps both your household and business healthy:\n` +
      `• Keep Shop / Office Rent, Inventory & Raw Materials, Staff Salaries, Logistics & Transport, Marketing, and GST fees strictly in the Business Tracker.\n` +
      `• Pay yourself a steady monthly household draw/salary into Personal Family instead of mixing daily till cash.\n` +
      `• Your logged business totals this month: Revenue ${formatINR(businessIncome)}, Operating Expenses ${formatINR(businessExpenses)}, Net Profit ${formatINR(netProfit)}.`
    );
  }

  if (['budget', '50/30/20', '60/30/10', 'spend', 'expense', 'track'].some((k) => q.includes(k))) {
    const fixedTarget = income * 0.1;
    return (
      `Hi ${name}, for family usage this app follows a fixed 10% monthly savings rule (60/30/10):\n` +
      `• 10% Fixed Monthly Savings first (emergency fund, RD, PPF, SIP)\n` +
      `• 60% for Family Needs (groceries, rent, school fees, utilities, EMIs)\n` +
      `• 30% for Discretionary Wants (eating out, shopping, entertainment)\n` +
      `Your logged personal income is ${formatINR(income)} (10% monthly savings target: ${formatINR(fixedTarget)}) and expenses are ${formatINR(expenses)}. ` +
      `Set monthly limits per category on the Personal Family or Business Tracker page to get alerts at 80% usage.`
    );
  }

  if (['emergency', 'rainy', 'medical', 'urgent'].some((k) => q.includes(k))) {
    return (
      `An emergency fund protects your family against sudden income dips or medical bills without taking high-interest loans. ` +
      `We recommend saving 6 months of average personal expenses in a safe bank savings account or sweep-in FD. ` +
      `Your current emergency coverage is ${emergencyMonths.toFixed(1)} months. Even ₹500–₹2,000 a month builds safety steadily.`
    );
  }

  if (['sip', 'mutual', 'ppf', 'rd', 'invest', 'save', 'goal'].some((k) => q.includes(k))) {
    return (
      `Good saving options depend on when you need the money:\n` +
      `• Short-term (1–3 years): Bank or Post Office Recurring Deposit (RD) or Fixed Deposit for capital safety.\n` +
      `• Long-term safe (15 years): Public Provident Fund (PPF) for tax-free compounding.\n` +
      `• Long-term wealth (5+ years): Low-cost Mutual Fund SIPs via SEBI-registered platforms.\n` +
      `Test exact numbers using our SIP/RD and Goal Calculators in the Planners tab.`
    );
  }

  if (['insurance', 'life', 'term', 'health', 'cover'].some((k) => q.includes(k))) {
    return (
      `Every earning member and business owner should keep two basic protections in place:\n` +
      `1. Health Insurance: A family floater health policy protects household savings from unexpected hospital bills.\n` +
      `2. Pure Term Life Insurance: Provides affordable income replacement for dependents without mixing insurance and investment.`
    );
  }

  if (['tax', '80c', 'itr', 'deduction', 'gst', 'pan'].some((k) => q.includes(k))) {
    return (
      `Basic Indian Income Tax & GST reminders:\n` +
      `• Keep personal deductions (Section 80C for PPF/ELSS and 80D for health insurance) cleanly separated from business operating invoices.\n` +
      `• Log business rent, logistics, vendor purchases, and GST & Professional Fees inside Business Tracker so profit & expense reports stay audit-ready.`
    );
  }

  if (['loan', 'emi', 'debt', 'interest', 'credit'].some((k) => q.includes(k))) {
    return (
      `Try to keep total personal loan EMIs under 30%–35% of monthly take-home income, and track Business Loan EMIs separately under Business Tracker. ` +
      `Pay off high-interest credit card dues first, and check total interest using our Loan EMI Calculator in Planners before borrowing.`
    );
  }

  return (
    `Hello ${name}! I can help with separating Personal Family & Business finances, 50/30/20 budgeting, emergency funds, safe savings (PPF, RD, SIP), ` +
    `insurance planning, loans/EMIs, and tax basics. ` +
    `Try asking: "How should I separate business and personal expenses?" or "How does the 50/30/20 budget work?"\n\n` +
    `Note: Educational guidance only, not professional financial advice.`
  );
}

interface AuthedRequest extends Request {
  user?: UserRow;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const uid = verifyToken(authHeader.slice(7));
  if (!uid) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }
  const user = db
    .prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
    .get(uid) as unknown as UserRow | undefined;
  if (!user) {
    res.status(401).json({ error: 'User not found' });
    return;
  }
  req.user = user;
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Auth routes
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || '').trim();
    if (!email || !name || password.length < 6) {
      res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required.' });
      return;
    }
    const exists = db
      .prepare('SELECT id, auth_provider FROM users WHERE lower(trim(email)) = ?')
      .get(email) as { id: number; auth_provider?: string } | undefined;
    if (exists) {
      if (exists.auth_provider === 'google') {
        res.status(409).json({
          error: "This email is already linked to Google Sign-In. Please click 'Sign in with Google' above.",
        });
        return;
      }
      res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
      return;
    }
    const accountType = body.account_type === 'business' ? 'business' : 'family';
    const businessName = String(body.business_name || '').trim().slice(0, 120);
    const businessSector = String(body.business_sector || '').trim().slice(0, 80);
    const gstType = String(body.gst_type || 'Unregistered / Small Shop').trim().slice(0, 60);
    const gstin = String(body.gstin || '').trim().toUpperCase().slice(0, 15);
    const staffCount = Math.max(1, Math.min(5000, Number(body.staff_count || 1)));
    const monthlyBusinessRevenue = Math.max(0, Number(body.monthly_business_revenue || 0));

    if (accountType === 'business' && !businessName) {
      res.status(400).json({ error: 'Business name is required for a business account.' });
      return;
    }

    const age = Math.max(1, Math.min(110, Number(body.age || 30)));
    const monthlyIncome = Math.max(0, Number(body.monthly_income || 0));
    const familySize = Math.max(1, Math.min(30, Number(body.family_size || 4)));

    const result = db
      .prepare(
        `INSERT INTO users (email, password_hash, name, age, state, monthly_income, family_size, occupation, gender, social_category, is_bpl, is_admin, auth_provider, account_type, business_name, business_sector, gst_type, gstin, staff_count, monthly_business_revenue)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'local', ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        email,
        hashPassword(password),
        name,
        age,
        String(body.state || 'Karnataka'),
        monthlyIncome,
        familySize,
        accountType === 'business' ? 'business' : String(body.occupation || 'salaried'),
        String(body.gender || 'Female'),
        String(body.social_category || 'General'),
        body.is_bpl ? 1 : 0,
        accountType,
        businessName,
        businessSector,
        gstType,
        gstin,
        staffCount,
        monthlyBusinessRevenue
      );
    const userId = Number(result.lastInsertRowid);
    ensureUserDefaultCategories(userId);

    const user = db
      .prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
      .get(userId) as unknown as UserRow;
    res.json({ token: signToken(userId), user });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const user = db.prepare('SELECT * FROM users WHERE lower(trim(email)) = ?').get(email) as unknown as
      | (UserRow & { password_hash: string; auth_provider?: string })
      | undefined;
    if (!user) {
      res.status(401).json({
        error: 'No account found for this email on this server, or password is incorrect. If you have not created an account here yet, please create a Family or Business account first.',
      });
      return;
    }
    if (!verifyPassword(password, user.password_hash)) {
      if (user.auth_provider === 'google') {
        res.status(401).json({
          error: "This email uses Google Sign-In. Please click 'Sign in with Google' above.",
        });
        return;
      }
      res.status(401).json({ error: 'Incorrect password. Please check your password and try again.' });
      return;
    }
    ensureUserDefaultCategories(user.id);
    const { password_hash: _, ...safeUser } = user;
    res.json({
      token: signToken(user.id),
      user: {
        ...safeUser,
        account_type: safeUser.account_type === 'business' ? 'business' : 'family',
      },
    });
  });

  app.post('/api/auth/firebase', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const idToken = String(body.idToken || '').trim();
    if (!idToken) {
      res.status(400).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    try {
      const claims = await verifyFirebaseIdToken(idToken);
      const photoUrl = String(claims.picture || '').trim().slice(0, 500);
      const displayName = String(claims.name || claims.email.split('@')[0] || 'Household Member')
        .trim()
        .slice(0, 100);

      const existing = db.prepare('SELECT id, name, photo_url FROM users WHERE lower(trim(email)) = ?').get(claims.email) as
        | { id: number; name: string; photo_url?: string }
        | undefined;

      let userId: number;
      if (existing) {
        userId = existing.id;
        if (photoUrl && photoUrl !== existing.photo_url) {
          db.prepare('UPDATE users SET photo_url = ? WHERE id = ?').run(photoUrl, userId);
        }
      } else {
        const unreachableHash = hashPassword(crypto.randomBytes(32).toString('hex'));
        const inserted = db
          .prepare(
            `INSERT INTO users (email, password_hash, name, age, state, monthly_income, family_size, occupation, gender, social_category, is_bpl, is_admin, photo_url, auth_provider)
             VALUES (?, ?, ?, 30, 'Karnataka', 0, 4, 'salaried', 'Female', 'General', 0, 0, ?, 'google')`
          )
          .run(claims.email, unreachableHash, displayName, photoUrl);
        userId = Number(inserted.lastInsertRowid);
      }

      ensureUserDefaultCategories(userId);

      const user = db
        .prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
        .get(userId) as unknown as UserRow;
      res.json({ token: signToken(userId), user });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Firebase authentication failed.',
      });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.user });
  });

  app.put('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const name = String(body.name || user.name).trim();
    if (!name) {
      res.status(400).json({ error: 'Name is required.' });
      return;
    }
    const lang = ['en', 'hi', 'kn'].includes(String(body.preferred_lang)) ? String(body.preferred_lang) : user.preferred_lang;
    const accountType =
      body.account_type === 'business' || body.account_type === 'family'
        ? String(body.account_type)
        : user.account_type || 'family';
    const businessName =
      body.business_name !== undefined
        ? String(body.business_name || '').trim().slice(0, 120)
        : user.business_name || '';
    const businessSector =
      body.business_sector !== undefined
        ? String(body.business_sector || '').trim().slice(0, 80)
        : user.business_sector || '';
    const gstType =
      body.gst_type !== undefined
        ? String(body.gst_type || 'Unregistered / Small Shop').trim().slice(0, 60)
        : user.gst_type || 'Unregistered / Small Shop';
    const gstin =
      body.gstin !== undefined
        ? String(body.gstin || '').trim().toUpperCase().slice(0, 15)
        : user.gstin || '';
    const staffCount = Math.max(1, Math.min(5000, Number(body.staff_count ?? user.staff_count ?? 1)));
    const monthlyBusinessRevenue = Math.max(
      0,
      Number(body.monthly_business_revenue ?? user.monthly_business_revenue ?? 0)
    );

    db.prepare(
      `UPDATE users SET name = ?, age = ?, state = ?, monthly_income = ?, family_size = ?, occupation = ?, gender = ?, social_category = ?, is_bpl = ?, preferred_lang = ?, account_type = ?, business_name = ?, business_sector = ?, gst_type = ?, gstin = ?, staff_count = ?, monthly_business_revenue = ? WHERE id = ?`
    ).run(
      name,
      Math.max(1, Math.min(110, Number(body.age ?? user.age))),
      String(body.state ?? user.state),
      Math.max(0, Number(body.monthly_income ?? user.monthly_income)),
      Math.max(1, Math.min(30, Number(body.family_size ?? user.family_size))),
      String(body.occupation ?? user.occupation),
      String(body.gender ?? user.gender),
      String(body.social_category ?? user.social_category),
      body.is_bpl ? 1 : 0,
      lang,
      accountType,
      businessName,
      businessSector,
      gstType,
      gstin,
      staffCount,
      monthlyBusinessRevenue,
      user.id
    );
    const updated = db
      .prepare(`SELECT ${USER_SELECT_COLS} FROM users WHERE id = ?`)
      .get(user.id);
    res.json({ user: updated });
  });

  // Dashboard summary
  function computeScopeSummary(userId: number, monthKey: string, months: string[], scope: TrackerScope) {
    const monthTxs = db
      .prepare(
        `SELECT t.*, c.name as category_name FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         WHERE t.user_id = ? AND t.scope = ? AND substr(t.tx_date, 1, 7) = ?`
      )
      .all(userId, scope, monthKey) as Array<{ tx_type: string; amount: number; category_name: string }>;

    const totalIncome = monthTxs.filter((t) => t.tx_type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExpenses = monthTxs.filter((t) => t.tx_type === 'expense').reduce((s, t) => s + t.amount, 0);
    const netSavings = totalIncome - totalExpenses;
    const savingsRate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;

    const catSpend: Record<string, number> = {};
    for (const t of monthTxs) {
      if (t.tx_type === 'expense') {
        const cname = t.category_name || 'Other';
        catSpend[cname] = (catSpend[cname] || 0) + t.amount;
      }
    }
    const catEntries = Object.entries(catSpend).sort((a, b) => b[1] - a[1]);

    const trendIncome: number[] = [];
    const trendExpense: number[] = [];
    for (const mk of months) {
      const row = db
        .prepare(
          `SELECT
            COALESCE(SUM(CASE WHEN tx_type='income' THEN amount ELSE 0 END), 0) as inc,
            COALESCE(SUM(CASE WHEN tx_type='expense' THEN amount ELSE 0 END), 0) as exp
           FROM transactions WHERE user_id = ? AND scope = ? AND substr(tx_date, 1, 7) = ?`
        )
        .get(userId, scope, mk) as { inc: number; exp: number };
      trendIncome.push(row.inc);
      trendExpense.push(row.exp);
    }

    return {
      total_income: totalIncome,
      total_expenses: totalExpenses,
      net_savings: netSavings,
      savings_rate: savingsRate,
      expense_breakdown: catEntries.map(([name, amount]) => ({ name, amount })),
      trend: { labels: months, income: trendIncome, expense: trendExpense },
    };
  }

  app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    ensureUserDefaultCategories(user.id);
    const today = new Date();
    const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    const months = getLastNMonths(6);

    const personal = computeScopeSummary(user.id, monthKey, months, 'personal');
    const business = computeScopeSummary(user.id, monthKey, months, 'business');

    const totalIncome = personal.total_income + business.total_income;
    const totalExpenses = personal.total_expenses + business.total_expenses;
    const netSavings = totalIncome - totalExpenses;
    const savingsRate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;

    const combinedBreakdownMap: Record<string, number> = {};
    for (const item of personal.expense_breakdown) {
      combinedBreakdownMap[item.name] = (combinedBreakdownMap[item.name] || 0) + item.amount;
    }
    for (const item of business.expense_breakdown) {
      combinedBreakdownMap[item.name] = (combinedBreakdownMap[item.name] || 0) + item.amount;
    }
    const combinedBreakdown = Object.entries(combinedBreakdownMap)
      .sort((a, b) => b[1] - a[1])
      .map(([name, amount]) => ({ name, amount }));

    const trendIncome = months.map((_, i) => personal.trend.income[i] + business.trend.income[i]);
    const trendExpense = months.map((_, i) => personal.trend.expense[i] + business.trend.expense[i]);

    const goals = db.prepare('SELECT * FROM savings_goals WHERE user_id = ? ORDER BY target_date ASC LIMIT 3').all(user.id);
    const emergency = computeEmergencySummary(user.id);

    const effectivePersonalIncome = personal.total_income || user.monthly_income || 0;
    const familySavingsTarget = effectivePersonalIncome * 0.1;
    const personalSavingsCatSpend =
      personal.expense_breakdown.find((item) => item.name.toLowerCase() === 'savings')?.amount || 0;
    const personalNonSavingsExpense = Math.max(0, personal.total_expenses - personalSavingsCatSpend);
    const personalSavingsActual =
      personal.total_income > 0
        ? personal.total_income - personalNonSavingsExpense
        : Math.max(0, effectivePersonalIncome - personalNonSavingsExpense);

    const personalWithTarget = {
      ...personal,
      savings_target_pct: 10,
      savings_target_amount: familySavingsTarget,
      savings_actual: personalSavingsActual,
    };

    const tips: Array<{ title: string; level: string; message: string }> = [];
    if (effectivePersonalIncome > 0) {
      const sr = (personalSavingsActual / effectivePersonalIncome) * 100;
      const shortfall = Math.max(0, familySavingsTarget - personalSavingsActual);
      if (sr < 10) {
        tips.push({
          title: 'Fixed 10% monthly family savings target',
          level: 'warning',
          message: `Family savings rate is ${sr.toFixed(1)}% (${formatINR(personalSavingsActual)}). Save ${formatINR(shortfall)} more this month to meet your fixed 10% target of ${formatINR(familySavingsTarget)}.`,
        });
      } else {
        tips.push({
          title: '10% monthly family savings goal met',
          level: 'success',
          message: `Well done! You saved ${sr.toFixed(1)}% (${formatINR(personalSavingsActual)}) this month, hitting your fixed 10% family target (${formatINR(familySavingsTarget)}).`,
        });
      }
    } else {
      tips.push({
        title: 'Automate your fixed 10% family savings',
        level: 'info',
        message: 'Log your monthly family income in Personal Family to calculate your fixed 10% savings goal automatically every month.',
      });
    }

    if (personal.expense_breakdown.length > 0 && personal.total_expenses > 0) {
      const topPersonal = personal.expense_breakdown.find((c) => c.name.toLowerCase() !== 'savings') || personal.expense_breakdown[0];
      const share = (topPersonal.amount / personal.total_expenses) * 100;
      if (share >= 25) {
        tips.push({
          title: `Watch personal ${topPersonal.name} spending`,
          level: 'warning',
          message: `${topPersonal.name} makes up ${share.toFixed(0)}% (${formatINR(topPersonal.amount)}) of family expenses. Set a monthly category budget to get 80% alerts.`,
        });
      } else {
        tips.push({
          title: 'Balanced family expense mix',
          level: 'success',
          message: `No single household category exceeds 25% of spending. Keep reviewing recurring bills monthly to protect your 10% savings rule.`,
        });
      }
    } else {
      tips.push({
        title: 'Pay yourself 10% first on payday',
        level: 'info',
        message: 'Transfer 10% of household income into a separate savings account or RD on salary day before discretionary spending.',
      });
    }

    if (business.total_income > 0 || business.total_expenses > 0) {
      const margin = business.total_income > 0 ? (business.net_savings / business.total_income) * 100 : 0;
      const topBizCost = business.expense_breakdown[0];
      if (business.net_savings < 0) {
        tips.push({
          title: 'Business expenses exceed revenue this month',
          level: 'warning',
          message: `Business net cashflow is ${formatINR(business.net_savings)}. Review Shop / Office Rent, Inventory, and Logistics costs in Business Tracker.`,
        });
      } else {
        tips.push({
          title: 'Business operating margin check',
          level: margin >= 20 ? 'success' : 'info',
          message: topBizCost
            ? `Business net profit is ${formatINR(business.net_savings)} (${margin.toFixed(1)}% margin). Largest cost sector: ${topBizCost.name} (${formatINR(topBizCost.amount)}).`
            : `Business net profit is ${formatINR(business.net_savings)} (${margin.toFixed(1)}% margin).`,
        });
      }
    } else {
      tips.push({
        title: 'Separate Business & Family expenses',
        level: 'info',
        message: 'Log Shop / Office Rent, Inventory, Staff Salaries, and Logistics in Business Tracker to keep business profit separate from household cashflow.',
      });
    }

    if (emergency.months_covered < 3) {
      tips.push({
        title: 'Build your 6-month emergency cushion',
        level: 'warning',
        message: `Emergency savings cover ${emergency.months_covered.toFixed(1)} months of average family expenses. Direct part of your monthly 10% family savings here first.`,
      });
    } else if (emergency.months_covered < 6) {
      tips.push({
        title: 'Emergency fund halfway ready',
        level: 'info',
        message: `You have ${emergency.months_covered.toFixed(1)} months of emergency expenses covered toward your 6-month target.`,
      });
    } else {
      tips.push({
        title: '6-month emergency fund complete',
        level: 'success',
        message: 'Your household emergency fund covers 6+ months of expenses. Channel new monthly 10% savings toward long-term goals like PPF or SIPs.',
      });
    }

    tips.push({
      title: 'Keep EMIs under 30% & clear costly debt',
      level: 'info',
      message: 'Avoid revolving credit card balances, keep family EMIs below 30% of monthly income, and audit unused UPI auto-pay subscriptions every quarter.',
    });

    res.json({
      month_key: monthKey,
      total_income: totalIncome,
      total_expenses: totalExpenses,
      net_savings: netSavings,
      savings_rate: savingsRate,
      expense_breakdown: combinedBreakdown,
      trend: { labels: months, income: trendIncome, expense: trendExpense },
      personal: personalWithTarget,
      business,
      goals,
      emergency,
      tips,
    });
  });

  // Budget & Transactions (Personal Family & Business)
  app.get('/api/budget', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    ensureUserDefaultCategories(user.id);
    const scope = normalizeScope(req.query.scope);
    const today = new Date();
    const defaultMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    const monthKey = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : defaultMonth;

    const categories = db
      .prepare('SELECT * FROM categories WHERE user_id = ? AND scope = ? ORDER BY kind, name')
      .all(user.id, scope) as Array<{
      id: number;
      name: string;
      kind: string;
      scope: TrackerScope;
    }>;
    const transactions = db
      .prepare(
        `SELECT t.*, c.name as category_name FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
         WHERE t.user_id = ? AND t.scope = ? AND substr(t.tx_date, 1, 7) = ?
         ORDER BY t.tx_date DESC, t.id DESC`
      )
      .all(user.id, scope, monthKey) as Array<{
      id: number;
      category_id: number;
      category_name: string;
      tx_type: string;
      scope: TrackerScope;
      amount: number;
      tx_date: string;
      note: string;
      payment_mode: string;
    }>;

    const totalIncome = transactions.filter((t) => t.tx_type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExpenses = transactions.filter((t) => t.tx_type === 'expense').reduce((s, t) => s + t.amount, 0);
    const effectiveIncome = totalIncome || (scope === 'personal' ? user.monthly_income || 0 : 0);
    const fixedFamilySavingsTarget = scope === 'personal' ? effectiveIncome * 0.1 : 0;

    const budgets = db
      .prepare('SELECT category_id, monthly_limit FROM budgets WHERE user_id = ? AND month_key = ?')
      .all(user.id, monthKey) as Array<{ category_id: number; monthly_limit: number }>;
    const budgetMap = new Map(budgets.map((b) => [b.category_id, b.monthly_limit]));
    const spentMap = new Map<number, number>();
    let savingsCategorySpent = 0;
    for (const tx of transactions) {
      if (tx.tx_type === 'expense') {
        spentMap.set(tx.category_id, (spentMap.get(tx.category_id) || 0) + tx.amount);
        if ((tx.category_name || '').toLowerCase() === 'savings') {
          savingsCategorySpent += tx.amount;
        }
      }
    }

    const budgetRows = categories
      .filter((c) => c.kind === 'expense')
      .map((c) => {
        const storedLimit = budgetMap.get(c.id) || 0;
        const limit =
          scope === 'personal' && c.name.toLowerCase() === 'savings' && storedLimit === 0
            ? fixedFamilySavingsTarget
            : storedLimit;
        const spent = spentMap.get(c.id) || 0;
        const pct = limit > 0 ? (spent / limit) * 100 : 0;
        return { category: c, limit, spent, pct };
      });

    const netSavings = totalIncome - totalExpenses;
    const savingsActual =
      scope === 'personal'
        ? totalIncome > 0
          ? totalIncome - Math.max(0, totalExpenses - savingsCategorySpent)
          : Math.max(0, netSavings + savingsCategorySpent)
        : netSavings;

    res.json({
      month_key: monthKey,
      scope,
      categories,
      transactions,
      budget_rows: budgetRows,
      summary: {
        total_income: totalIncome,
        total_expenses: totalExpenses,
        net_savings: netSavings,
        savings_rate: totalIncome > 0 ? (savingsActual / totalIncome) * 100 : 0,
        savings_target_pct: scope === 'personal' ? 10 : undefined,
        savings_target_amount: scope === 'personal' ? fixedFamilySavingsTarget : undefined,
        savings_actual: scope === 'personal' ? savingsActual : undefined,
      },
    });
  });

  app.post('/api/budget/transactions', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const txType = body.tx_type === 'income' ? 'income' : 'expense';
    const scope = normalizeScope(body.scope);
    const amount = Number(body.amount);
    const categoryId = Number(body.category_id);
    const txDate = String(body.tx_date || new Date().toISOString().slice(0, 10));
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Amount must be positive.' });
      return;
    }
    const cat = db
      .prepare('SELECT id FROM categories WHERE id = ? AND user_id = ? AND scope = ?')
      .get(categoryId, user.id, scope);
    if (!cat) {
      res.status(400).json({ error: 'Invalid category for this tracker.' });
      return;
    }
    const result = db
      .prepare(
        'INSERT INTO transactions (user_id, category_id, tx_type, scope, amount, tx_date, note, payment_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(user.id, categoryId, txType, scope, amount, txDate, String(body.note || '').slice(0, 200), String(body.payment_mode || 'UPI').slice(0, 30));
    res.status(201).json({ id: Number(result.lastInsertRowid) });
  });

  app.put('/api/budget/transactions/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const txId = Number(req.params.id);
    const existing = db.prepare('SELECT id, scope FROM transactions WHERE id = ? AND user_id = ?').get(txId, user.id) as
      | { id: number; scope: TrackerScope }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const txType = body.tx_type === 'income' ? 'income' : 'expense';
    const scope = body.scope ? normalizeScope(body.scope) : existing.scope;
    const amount = Number(body.amount);
    const categoryId = Number(body.category_id);
    const txDate = String(body.tx_date || '');
    if (!Number.isFinite(amount) || amount <= 0 || !txDate) {
      res.status(400).json({ error: 'Invalid transaction values.' });
      return;
    }
    const cat = db
      .prepare('SELECT id FROM categories WHERE id = ? AND user_id = ? AND scope = ?')
      .get(categoryId, user.id, scope);
    if (!cat) {
      res.status(400).json({ error: 'Invalid category for this tracker.' });
      return;
    }
    db.prepare(
      'UPDATE transactions SET category_id = ?, tx_type = ?, scope = ?, amount = ?, tx_date = ?, note = ?, payment_mode = ? WHERE id = ? AND user_id = ?'
    ).run(
      categoryId,
      txType,
      scope,
      amount,
      txDate,
      String(body.note || '').slice(0, 200),
      String(body.payment_mode || 'UPI').slice(0, 30),
      txId,
      user.id
    );
    res.json({ ok: true });
  });

  app.delete('/api/budget/transactions/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const txId = Number(req.params.id);
    const info = db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?').run(txId, user.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/budget/categories', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const name = String(body.name || '').trim().slice(0, 60);
    const kind = body.kind === 'income' ? 'income' : 'expense';
    const scope = normalizeScope(body.scope);
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const dup = db
      .prepare('SELECT id FROM categories WHERE user_id = ? AND scope = ? AND lower(name) = lower(?) AND kind = ?')
      .get(user.id, scope, name, kind);
    if (dup) {
      res.status(409).json({ error: 'Category already exists.' });
      return;
    }
    const info = db
      .prepare('INSERT INTO categories (user_id, name, kind, scope, is_default) VALUES (?, ?, ?, ?, 0)')
      .run(user.id, name, kind, scope);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  app.post('/api/budget/limits', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const categoryId = Number(body.category_id);
    const monthKey = String(body.month_key || '');
    const limit = Number(body.monthly_limit);
    if (!/^\d{4}-\d{2}$/.test(monthKey) || !Number.isFinite(limit) || limit < 0) {
      res.status(400).json({ error: 'Invalid month or limit.' });
      return;
    }
    const cat = db.prepare('SELECT id FROM categories WHERE id = ? AND user_id = ?').get(categoryId, user.id);
    if (!cat) {
      res.status(400).json({ error: 'Invalid category.' });
      return;
    }
    db.prepare(
      `INSERT INTO budgets (user_id, category_id, month_key, monthly_limit) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, category_id, month_key) DO UPDATE SET monthly_limit = excluded.monthly_limit`
    ).run(user.id, categoryId, monthKey, limit);
    res.json({ ok: true });
  });

  app.get('/api/budget/export.csv', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const hasScope = req.query.scope === 'personal' || req.query.scope === 'business';
    const scope = normalizeScope(req.query.scope);
    const txs = (hasScope
      ? db
          .prepare(
            `SELECT t.tx_date, t.scope, t.tx_type, c.name as category_name, t.amount, t.payment_mode, t.note
             FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
             WHERE t.user_id = ? AND t.scope = ? ORDER BY t.tx_date DESC`
          )
          .all(user.id, scope)
      : db
          .prepare(
            `SELECT t.tx_date, t.scope, t.tx_type, c.name as category_name, t.amount, t.payment_mode, t.note
             FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
             WHERE t.user_id = ? ORDER BY t.tx_date DESC`
          )
          .all(user.id)) as Array<{
      tx_date: string;
      scope: string;
      tx_type: string;
      category_name: string;
      amount: number;
      payment_mode: string;
      note: string;
    }>;

    const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = ['Date,Tracker,Type,Category,Amount (INR),Payment Mode,Note'];
    for (const r of txs) {
      lines.push(
        [r.tx_date, r.scope || 'personal', r.tx_type, esc(r.category_name || 'Other'), r.amount.toFixed(2), esc(r.payment_mode), esc(r.note)].join(',')
      );
    }
    const filename = hasScope
      ? scope === 'business'
        ? 'business_transactions.csv'
        : 'personal_family_transactions.csv'
      : 'homefinance_transactions.csv';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(lines.join('\n'));
  });

  // Savings Goals
  app.get('/api/savings', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const goals = db.prepare('SELECT * FROM savings_goals WHERE user_id = ? ORDER BY target_date ASC').all(user.id) as Array<{
      id: number;
      name: string;
      target_amount: number;
      current_amount: number;
      target_date: string;
    }>;
    const enriched = goals.map((g) => {
      const contribs = db
        .prepare('SELECT * FROM contributions WHERE goal_id = ? AND user_id = ? ORDER BY contributed_on DESC, id DESC LIMIT 5')
        .all(g.id, user.id);
      return { ...g, contributions: contribs };
    });
    res.json({ goals: enriched, emergency: computeEmergencySummary(user.id) });
  });

  app.post('/api/savings/goals', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const name = String(body.name || '').trim().slice(0, 100);
    const targetAmount = Number(body.target_amount);
    const currentAmount = Math.max(0, Number(body.current_amount || 0));
    const targetDate = String(body.target_date || '');
    if (!name || !Number.isFinite(targetAmount) || targetAmount <= 0 || !targetDate) {
      res.status(400).json({ error: 'Name, positive target amount, and target date are required.' });
      return;
    }
    const info = db
      .prepare('INSERT INTO savings_goals (user_id, name, target_amount, current_amount, target_date) VALUES (?, ?, ?, ?, ?)')
      .run(user.id, name, targetAmount, currentAmount, targetDate);
    const goalId = Number(info.lastInsertRowid);
    if (currentAmount > 0) {
      db.prepare('INSERT INTO contributions (goal_id, user_id, amount, contributed_on, note) VALUES (?, ?, ?, ?, ?)').run(
        goalId,
        user.id,
        currentAmount,
        new Date().toISOString().slice(0, 10),
        'Initial balance'
      );
    }
    res.status(201).json({ id: goalId });
  });

  app.post('/api/savings/goals/:id/contribute', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const goalId = Number(req.params.id);
    const goal = db.prepare('SELECT id FROM savings_goals WHERE id = ? AND user_id = ?').get(goalId, user.id);
    if (!goal) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Contribution must be positive.' });
      return;
    }
    db.prepare('UPDATE savings_goals SET current_amount = current_amount + ? WHERE id = ? AND user_id = ?').run(amount, goalId, user.id);
    db.prepare('INSERT INTO contributions (goal_id, user_id, amount, contributed_on, note) VALUES (?, ?, ?, ?, ?)').run(
      goalId,
      user.id,
      amount,
      new Date().toISOString().slice(0, 10),
      String(body.note || 'Monthly deposit').slice(0, 160)
    );
    res.json({ ok: true });
  });

  app.delete('/api/savings/goals/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const goalId = Number(req.params.id);
    const info = db.prepare('DELETE FROM savings_goals WHERE id = ? AND user_id = ?').run(goalId, user.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Advisor chat endpoint
  app.post('/api/advisor/ask', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const message = String(body.message || '').trim();
    if (!message) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }

    const today = new Date();
    const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    const personalTotals = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN tx_type='income' THEN amount ELSE 0 END), 0) as inc,
          COALESCE(SUM(CASE WHEN tx_type='expense' THEN amount ELSE 0 END), 0) as exp
         FROM transactions WHERE user_id = ? AND scope = 'personal' AND substr(tx_date, 1, 7) = ?`
      )
      .get(user.id, monthKey) as { inc: number; exp: number };
    const businessTotals = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN tx_type='income' THEN amount ELSE 0 END), 0) as inc,
          COALESCE(SUM(CASE WHEN tx_type='expense' THEN amount ELSE 0 END), 0) as exp
         FROM transactions WHERE user_id = ? AND scope = 'business' AND substr(tx_date, 1, 7) = ?`
      )
      .get(user.id, monthKey) as { inc: number; exp: number };
    const emergency = computeEmergencySummary(user.id);
    const reply = await getAdvisorReply(message, {
      name: user.name,
      age: user.age,
      state: user.state,
      occupation: user.occupation,
      monthly_income: personalTotals.inc || user.monthly_income,
      monthly_expenses: personalTotals.exp,
      business_income: businessTotals.inc,
      business_expenses: businessTotals.exp,
      emergency_months: emergency.months_covered,
    });
    res.json({ reply });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'An unexpected server error occurred.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HomeFinance Guide server running on http://localhost:${PORT}`);
  });
}

startServer();
