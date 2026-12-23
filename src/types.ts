export type LangCode = 'en' | 'hi' | 'kn';

export type TrackerScope = 'personal' | 'business';

export type AccountType = 'family' | 'business';

export const BUSINESS_SECTORS = [
  'Retail & Shop',
  'Transport & Logistics',
  'Wholesale & Distribution',
  'Manufacturing & Workshop',
  'Food & Catering',
  'Services & Consulting',
  'IT & Freelance Agency',
  'Healthcare & Pharmacy',
  'Agriculture & Trading',
  'Other Business',
] as const;

export const GST_TYPES = [
  'Unregistered / Small Shop',
  'GST Registered (Regular)',
  'GST Composition Scheme',
  'MSME / Udyam Registered',
] as const;

export interface UserProfile {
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
  preferred_lang: LangCode;
  photo_url?: string;
  account_type?: AccountType;
  business_name?: string;
  business_sector?: string;
  gst_type?: string;
  gstin?: string;
  staff_count?: number;
  monthly_business_revenue?: number;
}

export interface CategoryItem {
  id: number;
  name: string;
  kind: 'expense' | 'income';
  scope: TrackerScope;
  is_default: number;
}

export interface TransactionItem {
  id: number;
  category_id: number;
  category_name: string;
  tx_type: 'income' | 'expense';
  scope: TrackerScope;
  amount: number;
  tx_date: string;
  note: string;
  payment_mode: string;
}

export interface BudgetRow {
  category: CategoryItem;
  limit: number;
  spent: number;
  pct: number;
}

export interface ContributionItem {
  id: number;
  amount: number;
  contributed_on: string;
  note: string;
}

export interface SavingsGoalItem {
  id: number;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string;
  contributions?: ContributionItem[];
}

export interface EmergencySummary {
  avg_monthly_expense: number;
  target_emergency: number;
  emergency_saved: number;
  months_covered: number;
}

export interface AdvisorTip {
  title: string;
  level: 'success' | 'warning' | 'info';
  message: string;
}

export interface ScopeSummary {
  total_income: number;
  total_expenses: number;
  net_savings: number;
  savings_rate: number;
  savings_target_pct?: number;
  savings_target_amount?: number;
  savings_actual?: number;
  expense_breakdown: Array<{ name: string; amount: number }>;
  trend: { labels: string[]; income: number[]; expense: number[] };
}

export interface DashboardData {
  month_key: string;
  total_income: number;
  total_expenses: number;
  net_savings: number;
  savings_rate: number;
  expense_breakdown: Array<{ name: string; amount: number }>;
  trend: { labels: string[]; income: number[]; expense: number[] };
  personal: ScopeSummary;
  business: ScopeSummary;
  goals: SavingsGoalItem[];
  emergency: EmergencySummary;
  tips: AdvisorTip[];
}

export const INDIAN_STATES = [
  'Karnataka',
  'Maharashtra',
  'Tamil Nadu',
  'Kerala',
  'Telangana',
  'Andhra Pradesh',
  'Delhi',
  'Uttar Pradesh',
  'Gujarat',
  'Rajasthan',
  'West Bengal',
  'Bihar',
  'Madhya Pradesh',
  'Odisha',
  'Punjab',
  'Haryana',
  'Assam',
  'Jharkhand',
  'Chhattisgarh',
  'Uttarakhand',
  'Himachal Pradesh',
  'Goa',
  'Other',
];

export function formatINR(value: number | null | undefined): string {
  const num = Math.round(Number(value) || 0);
  const abs = Math.abs(num).toLocaleString('en-IN');
  return num < 0 ? `-₹${abs}` : `₹${abs}`;
}

export const UI_LABELS: Record<LangCode, Record<string, string>> = {
  en: {
    appName: 'HomeFinance Guide',
    dashboard: 'Dashboard',
    personal: 'Personal Family',
    business: 'Business Hub',
    savings: 'Savings Goals',
    tips: 'Financial Tips',
    planners: 'Planners',
    advisor: 'Ask Advisor',
    profile: 'Profile',
    logout: 'Logout',
    monthlyIncome: "This Month's Income",
    monthlyExpenses: "This Month's Expenses",
    netSavings: 'Net Balance',
    savingsRate: 'Savings / Margin',
    emergencyFund: 'Emergency Fund',
    advisorTips: 'Personalised Financial Tips',
    advisorDisclaimer: 'Educational guidance only — this is not professional financial advice.',
  },
  hi: {
    appName: 'होमफाइनेंस गाइड',
    dashboard: 'डैशबोर्ड',
    personal: 'व्यक्तिगत परिवार',
    business: 'व्यापार हब',
    savings: 'बचत लक्ष्य',
    tips: 'वित्तीय सुझाव',
    planners: 'कैलकुलेटर',
    advisor: 'सलाहकार से पूछें',
    profile: 'प्रोफ़ाइल',
    logout: 'लॉग आउट',
    monthlyIncome: 'इस महीने की आय',
    monthlyExpenses: 'इस महीने का खर्च',
    netSavings: 'शुद्ध शेष',
    savingsRate: 'बचत / मार्जिन दर',
    emergencyFund: 'आपातकालीन निधि',
    advisorTips: 'व्यक्तिगत वित्तीय सुझाव',
    advisorDisclaimer: 'यह केवल शैक्षिक मार्गदर्शन है, पेशेवर वित्तीय सलाह नहीं है।',
  },
  kn: {
    appName: 'ಹೋಮ್‌ಫೈನಾನ್ಸ್ ಗೈಡ್',
    dashboard: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    personal: 'ವೈಯಕ್ತಿಕ ಕುಟುಂಬ',
    business: 'ವ್ಯಾಪಾರ ಕೇಂದ್ರ',
    savings: 'ಉಳಿತಾಯ ಗುರಿಗಳು',
    tips: 'ಆರ್ಥಿಕ ಸಲಹೆಗಳು',
    planners: 'ಕ್ಯಾಲ್ಕುಲೇಟರ್‌ಗಳು',
    advisor: 'ಸಲಹೆಗಾರರನ್ನು ಕೇಳಿ',
    profile: 'ಪ್ರೊಫೈಲ್',
    logout: 'ಲಾಗ್ ಔಟ್',
    monthlyIncome: 'ಈ ತಿಂಗಳ ಆದಾಯ',
    monthlyExpenses: 'ಈ ತಿಂಗಳ ವೆಚ್ಚ',
    netSavings: 'ನಿವ್ವಳ ಉಳಿತಾಯ',
    savingsRate: 'ಉಳಿತಾಯ / ಲಾಭ ದರ',
    emergencyFund: 'ತುರ್ತು ನಿಧಿ',
    advisorTips: 'ವೈಯಕ್ತಿಕ ಆರ್ಥಿಕ ಸಲಹೆಗಳು',
    advisorDisclaimer: 'ಇದು ಕೇವಲ ಶೈಕ್ಷಣಿಕ ಮಾರ್ಗದರ್ಶನವಾಗಿದೆ, ವೃತ್ತಿಪರ ಹಣಕಾಸು ಸಲಹೆಯಲ್ಲ.',
  },
};
