# HomeFinance Guide

A household budget, savings goal, Indian government scheme eligibility matcher, and financial literacy planning assistant built for Indian families.

## Tech Stack
- **Python / Flask Reference App** (`app.py`, `models.py`, `routes/`, `templates/`, `static/`, `data/schemes.json`): Flask, Flask-SQLAlchemy, Flask-Login, Flask-WTF, SQLite, Bootstrap 5, Chart.js.
- **Interactive Web Preview** (`server.ts`, `src/`): Express + Node built-in SQLite (`node:sqlite`) + React + Tailwind CSS + Chart.js.

## Features
- **Authentication & Household Profile**: Password hashing, CSRF protection, per-user isolated records, state/age/income/occupation/BPL profile for scheme matching, and English / Hindi / Kannada language switcher.
- **Budget & Expense Tracker**: Income & expense CRUD, default + custom categories, per-category monthly limits with 80% and 100% warnings, Chart.js pie & 6-month trend charts, and CSV export.
- **Savings Goals & Emergency Fund**: Goal tracking with required monthly saving calculation and an automatic 6-month average expense Emergency Fund tracker.
- **Government Schemes Module**: 22 real Indian Central and Karnataka schemes seeded from `data/schemes.json`, keyword/category/state filters, rule-based **Schemes for Me** eligibility matcher, and admin management syncing back to `data/schemes.json`.
- **Financial Planners & Advisor**: SIP/RD calculator, Loan EMI calculator, Retirement corpus estimator, Goal savings calculator, personalised dashboard tips (50/30/20, top spend, emergency cushion), and an educational **Ask the Advisor** bot with `get_advisor_reply(message, user_context)` ready for LLM integration via env vars.

## Demo Household Credentials
- **Email**: `asha@homefinance.in`
- **Password**: `Demo@1234`

## Local Flask Run Instructions
```bash
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py
```
Open `http://127.0.0.1:5000` in your browser.

## Screenshots
- Dashboard: Monthly ₹ summary cards, expense doughnut chart, 6-month trend, goals, top 3 eligible schemes, and financial tips.
- Schemes for Me: Profile-matched badges (`Eligible`, `Possibly eligible`, `Not eligible`) with clear one-line explanations.
- Planners & Ask the Advisor: Interactive SIP, EMI, Retirement, Goal calculators and FAQ chat.
