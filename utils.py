"""Shared helpers: Indian currency formatting, scheme matcher, advisor rules, and chatbot."""

from datetime import date
import os
import json
import urllib.request


def format_inr(amount: float | int | None) -> str:
    """Format a number in Indian numbering system with ₹ symbol (e.g., ₹1,25,000)."""
    if amount is None:
        return "₹0"
    negative = amount < 0
    val = round(abs(float(amount)))
    s = str(val)
    if len(s) <= 3:
        formatted = s
    else:
        last_three = s[-3:]
        rest = s[:-3]
        groups = []
        while len(rest) > 2:
            groups.append(rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.append(rest)
        formatted = ",".join(reversed(groups)) + "," + last_three
    return f"-₹{formatted}" if negative else f"₹{formatted}"


def evaluate_scheme_eligibility(user, scheme) -> dict:
    """Compare user profile against scheme rules and return status + one-line reason."""
    reasons = []
    uncertain = False

    # State check
    if scheme.state and scheme.state != "All":
        if not user.state:
            uncertain = True
            reasons.append(f"Applicable to {scheme.state} residents; update your state in Profile.")
        elif user.state.strip().lower() != scheme.state.strip().lower():
            return {
                "status": "Not eligible",
                "badge": "secondary",
                "reason": f"Only available for residents of {scheme.state}.",
            }

    # Gender check
    if scheme.gender and scheme.gender != "All":
        if not user.gender:
            uncertain = True
            reasons.append(f"Targeted at {scheme.gender} beneficiaries.")
        elif user.gender.strip().lower() != scheme.gender.strip().lower():
            return {
                "status": "Not eligible",
                "badge": "secondary",
                "reason": f"Scheme is specifically for {scheme.gender} applicants.",
            }

    # Age check
    age = user.age or 0
    if scheme.min_age is not None and age < scheme.min_age:
        return {
            "status": "Not eligible",
            "badge": "secondary",
            "reason": f"Minimum age required is {scheme.min_age} years (your profile: {age}).",
        }
    if scheme.max_age is not None and age > scheme.max_age:
        return {
            "status": "Not eligible",
            "badge": "secondary",
            "reason": f"Maximum age limit is {scheme.max_age} years (your profile: {age}).",
        }

    # Occupation check
    allowed_occ = [o.strip().lower() for o in (scheme.occupations or "All").split(",") if o.strip()]
    if "all" not in allowed_occ:
        user_occ = (user.occupation or "").strip().lower()
        if not user_occ:
            uncertain = True
            reasons.append("Depends on occupation type; update your profile.")
        elif user_occ not in allowed_occ:
            return {
                "status": "Not eligible",
                "badge": "secondary",
                "reason": f"Intended for {', '.join(allowed_occ)} occupations.",
            }

    # Income check (annual household income = monthly_income * 12)
    annual_income = (user.monthly_income or 0) * 12
    if scheme.max_annual_income is not None:
        if annual_income == 0:
            uncertain = True
            reasons.append(f"Requires annual income up to {format_inr(scheme.max_annual_income)}; confirm income in Profile.")
        elif annual_income > scheme.max_annual_income:
            return {
                "status": "Not eligible",
                "badge": "secondary",
                "reason": f"Annual household income exceeds {format_inr(scheme.max_annual_income)} limit.",
            }

    # BPL check
    if scheme.bpl_required and not user.is_bpl:
        return {
            "status": "Possibly eligible",
            "badge": "warning",
            "reason": "Typically requires BPL / priority ration card status; verify household eligibility on official portal.",
        }

    # Social category / special note (e.g. Stand-Up India allows Women OR SC/ST)
    allowed_cats = [c.strip().lower() for c in (scheme.social_categories or "All").split(",") if c.strip()]
    if "all" not in allowed_cats:
        user_cat = (user.social_category or "General").strip().lower()
        if user_cat not in allowed_cats and not (
            "stand-up india" in scheme.name.lower() and (user.gender or "").lower() == "female"
        ):
            return {
                "status": "Not eligible",
                "badge": "secondary",
                "reason": f"Prioritised for {', '.join(c.upper() for c in allowed_cats)} or eligible women entrepreneurs.",
            }

    if uncertain:
        return {
            "status": "Possibly eligible",
            "badge": "warning",
            "reason": reasons[0],
        }

    return {
        "status": "Eligible",
        "badge": "success",
        "reason": "Matches your age, state, income, and household profile criteria.",
    }


def generate_dashboard_tips(
    monthly_income: float,
    monthly_expenses: float,
    category_spend: dict,
    emergency_months: float,
    eligible_schemes: list,
) -> list[dict]:
    """Produce actionable rule-based tips from the user's actual numbers."""
    tips = []

    # 1. 50/30/20 rule check
    if monthly_income > 0:
        savings_rate = ((monthly_income - monthly_expenses) / monthly_income) * 100
        if savings_rate < 10:
            tips.append({
                "title": "Boost your monthly savings",
                "level": "warning",
                "message": (
                    f"You are currently saving {savings_rate:.1f}% of your income this month. "
                    "Try moving toward the 50/30/20 guide: 50% needs, 30% wants, and at least 20% savings."
                ),
            })
        elif savings_rate >= 20:
            tips.append({
                "title": "Strong 50/30/20 savings discipline",
                "level": "success",
                "message": (
                    f"Great job! Your savings rate is {savings_rate:.1f}% this month, meeting or beating the 20% benchmark."
                ),
            })
        else:
            tips.append({
                "title": "Close to the 20% savings target",
                "level": "info",
                "message": (
                    f"Your savings rate is {savings_rate:.1f}%. Setting aside just a little more into a Recurring Deposit or PPF can take you past 20%."
                ),
            })
    else:
        tips.append({
            "title": "Log your monthly household income",
            "level": "info",
            "message": "Add your salary, business, or farm income in Budget & Expenses so we can calculate your 50/30/20 balance.",
        })

    # 2. Highest expense category alert
    if category_spend and monthly_expenses > 0:
        top_cat, top_amt = max(category_spend.items(), key=lambda x: x[1])
        share = (top_amt / monthly_expenses) * 100
        if share >= 35:
            tips.append({
                "title": f"High spending in {top_cat}",
                "level": "warning",
                "message": (
                    f"{top_cat} makes up {share:.0f}% ({format_inr(top_amt)}) of your expenses this month. "
                    "Consider setting a category cap to stay on track."
                ),
            })

    # 3. Emergency fund status
    if emergency_months < 3:
        tips.append({
            "title": "Build your 6-month emergency cushion",
            "level": "warning",
            "message": (
                f"Your Emergency Fund currently covers {emergency_months:.1f} months of average expenses. "
                "Aim for 3 months first, then 6 months in a safe savings account or sweep-in FD."
            ),
        })
    elif emergency_months < 6:
        tips.append({
            "title": "Emergency fund halfway there",
            "level": "info",
            "message": f"You have {emergency_months:.1f} months of expenses covered. Keep adding steadily to reach the 6-month target.",
        })
    else:
        tips.append({
            "title": "6-month emergency fund ready",
            "level": "success",
            "message": f"Your household has {emergency_months:.1f} months of emergency expenses covered. You can direct surplus savings toward long-term goals.",
        })

    # 4. Scheme recommendation tip
    if eligible_schemes:
        top_names = ", ".join(s.name for s in eligible_schemes[:2])
        tips.append({
            "title": "Government schemes you may qualify for",
            "level": "info",
            "message": f"Based on your profile, check your eligibility for {top_names} on the Schemes for Me page.",
        })

    return tips


def get_advisor_reply(message: str, user_context: dict) -> str:
    """
    Generate an educational financial guidance reply.

    Structured around a single entrypoint so an LLM API (OpenAI / Anthropic)
    can be plugged in via LLM_PROVIDER + LLM_API_KEY environment variables.
    """
    provider = os.environ.get("LLM_PROVIDER", "").strip().lower()
    api_key = os.environ.get("LLM_API_KEY", "").strip()

    if provider == "openai" and api_key:
        try:
            payload = json.dumps({
                "model": "gpt-4o-mini",
                "messages": [
                    {
                        "role": "system",
                        "content": (
                            "You are HomeFinance Guide, a friendly, plain-language financial literacy assistant "
                            "for Indian households. Use ₹ formatting, keep answers concise, and remind users "
                            "this is educational guidance, not SEBI-registered advice. User context: "
                            + json.dumps(user_context)
                        ),
                    },
                    {"role": "user", "content": message},
                ],
                "max_tokens": 350,
            }).encode("utf-8")
            req = urllib.request.Request(
                "https://api.openai.com/v1/chat/completions",
                data=payload,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {api_key}",
                },
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                return data["choices"][0]["message"]["content"]
        except Exception:
            pass  # Fall back cleanly to built-in educational FAQ engine

    q = (message or "").lower()
    name = user_context.get("name", "Friend")
    income = user_context.get("monthly_income", 0)
    expenses = user_context.get("monthly_expenses", 0)
    emergency_months = user_context.get("emergency_months", 0)
    state = user_context.get("state", "India")

    if any(k in q for k in ["budget", "50/30/20", "spend", "expense", "track"]):
        return (
            f"Hi {name}, a simple way to manage household money is the 50/30/20 rule:\n"
            "• 50% for Needs (groceries, rent, school fees, electricity, EMIs)\n"
            "• 30% for Wants (eating out, shopping, festivals, entertainment)\n"
            "• 20% for Savings & Goals (emergency fund, RD, PPF, SIP)\n"
            f"Right now your logged monthly income is {format_inr(income)} and expenses are {format_inr(expenses)}. "
            "Try setting monthly limits per category on the Budget page to get alerts at 80% usage."
        )

    if any(k in q for k in ["emergency", "rainy", "medical", "urgent"]):
        return (
            f"An emergency fund protects your family against sudden job loss or medical bills without taking high-interest loans. "
            f"We recommend saving 6 months of average monthly expenses in a safe bank savings account or sweep-in FD. "
            f"Your current emergency coverage is {emergency_months:.1f} months. Even ₹500–₹2,000 a month builds safety over time."
        )

    if any(k in q for k in ["sip", "mutual", "ppf", "rd", "invest", "save", "sukanya", "goal"]):
        return (
            "Good household saving options depend on when you need the money:\n"
            "• Short-term (1–3 years): Bank or Post Office Recurring Deposit (RD) or Fixed Deposit for capital safety.\n"
            "• Long-term safe (15 years): Public Provident Fund (PPF) or Sukanya Samriddhi Yojana (for a girl child).\n"
            "• Long-term wealth (5+ years): Low-cost Mutual Fund SIPs via SEBI-registered platforms.\n"
            "You can test monthly numbers using our SIP/RD and Goal Calculators in the Planners tab."
        )

    if any(k in q for k in ["insurance", "life", "term", "health", "ayushman", "bima", "pmjjby", "pmsby"]):
        return (
            "Every earning family member should check two basic protections first:\n"
            "1. Health Insurance: Check if your family qualifies for Ayushman Bharat PM-JAY (up to ₹5 lakh hospital cover) or consider a family floater policy.\n"
            "2. Life & Accident Cover: Affordable government options include PM Jeevan Jyoti Bima Yojana (₹2 lakh life cover) and PM Suraksha Bima Yojana (₹2 lakh accident cover), available through your bank account."
        )

    if any(k in q for k in ["scheme", "govt", "government", "yojana", "gruha", "kisan", "pension", "apy", "nps"]):
        return (
            f"You can check personalised matches for {state} and Central Government programmes on the 'Schemes for Me' page! "
            "Popular starter schemes include PM Jan Dhan Yojana (zero-balance bank account), Atal Pension Yojana (guaranteed pension after 60), "
            "PM Kisan (for farmers), and state welfare schemes like Karnataka's Gruha Lakshmi and Gruha Jyothi. "
            "Always verify final rules on the official .gov.in portal before applying."
        )

    if any(k in q for k in ["tax", "80c", "itr", "deduction", "gst", "pan"]):
        return (
            "Basic Indian Income Tax reminders for households:\n"
            "• Compare the New Tax Regime (lower slab rates, fewer exemptions) vs Old Tax Regime (deductions like Section 80C for PPF/ELSS/SSY up to ₹1.5 lakh and 80D for health insurance).\n"
            "• Keep PAN and Aadhaar linked and file an ITR if your annual income crosses the basic exemption limit, or to claim TDS refunds."
        )

    if any(k in q for k in ["loan", "emi", "debt", "interest", "credit"]):
        return (
            "Try to keep total monthly loan EMIs under 30%–35% of your monthly take-home income. "
            "Pay off high-interest credit card dues or informal loans first, and use our Loan EMI Calculator in Planners before borrowing."
        )

    return (
        f"Hello {name}! I can help explain household budgeting (50/30/20), emergency funds, savings options (PPF, RD, SSY, SIP), "
        "affordable insurance (PMJJBY, PMSBY, Ayushman Bharat), loans/EMIs, government schemes, and income tax basics. "
        "Try asking: 'How should I plan my monthly budget?' or 'Which savings schemes are safe for my family?'\n\n"
        "Note: This is educational guidance only, not professional financial advice."
    )
