import { useState, type FormEvent } from 'react';
import type { SessionState } from '../lib/dataClient';
import type { DashboardData } from '../types';

interface AdvisorViewProps {
  session: SessionState;
  dashboardData: DashboardData | null;
  disclaimer: string;
}

interface ChatMessage {
  sender: 'user' | 'bot';
  text: string;
}

const QUICK_QUESTIONS = [
  'How should I separate business and personal expenses?',
  'How does the 60/30/10 fixed 10% family savings rule work?',
  'How much emergency fund do I need?',
  'How to control business transport and rent costs?',
  'Basic income tax & GST tips',
];

export function AdvisorView({ session, dashboardData, disclaimer }: AdvisorViewProps) {
  const { user, token } = session;
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      sender: 'bot',
      text: `Namaste ${user.name}! Ask me anything about separating Personal Family & Business expenses, the 60/30/10 fixed 10% savings rule, emergency funds, PPF/RD/SIP, loans, or tax basics.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  async function askQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setMessages((prev) => [...prev, { sender: 'user', text: trimmed }]);
    setSending(true);
    try {
      const res = await fetch('/api/advisor/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          message: trimmed,
          user_context: {
            name: user.name,
            age: user.age,
            state: user.state,
            occupation: user.occupation,
            monthly_income: dashboardData?.personal.total_income || user.monthly_income,
            monthly_expenses: dashboardData?.personal.total_expenses || 0,
            business_income: dashboardData?.business.total_income || 0,
            business_expenses: dashboardData?.business.total_expenses || 0,
            emergency_months: dashboardData?.emergency.months_covered || 0,
          },
        }),
      });
      const data = await res.json();
      setMessages((prev) => [...prev, { sender: 'bot', text: data.reply || 'Please try asking again.' }]);
    } catch {
      setMessages((prev) => [...prev, { sender: 'bot', text: 'Unable to reach advisor right now.' }]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const q = input;
    setInput('');
    askQuestion(q);
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Ask the Financial Literacy Advisor</h1>
        <p className="text-xs text-slate-500 mt-0.5">{disclaimer}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => askQuestion(q)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="h-96 overflow-y-auto bg-slate-50 rounded-lg p-4 space-y-3">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-line leading-relaxed ${
                m.sender === 'user'
                  ? 'ml-auto bg-teal-700 text-white'
                  : 'bg-white border border-slate-200 text-slate-800'
              }`}
            >
              {m.text}
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask in plain language (e.g. How do I start saving ₹2,000/month?)"
            className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
          <button
            type="submit"
            disabled={sending}
            className="px-5 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 cursor-pointer disabled:opacity-60"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
