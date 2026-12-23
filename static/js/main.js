function formatINR(value) {
  const num = Math.round(Number(value) || 0);
  const abs = Math.abs(num);
  const formatted = abs.toLocaleString("en-IN");
  return num < 0 ? "-₹" + formatted : "₹" + formatted;
}

function initDashboardCharts(catLabels, catValues, trendLabels, trendIncome, trendExpense) {
  const pieCanvas = document.getElementById("expensePieChart");
  if (pieCanvas && typeof Chart !== "undefined") {
    new Chart(pieCanvas, {
      type: "doughnut",
      data: {
        labels: catLabels.length ? catLabels : ["No Expenses Logged"],
        datasets: [
          {
            data: catValues.length ? catValues : [1],
            backgroundColor: catValues.length
              ? ["#0f766e", "#2563eb", "#d97706", "#dc2626", "#7c3aed", "#0891b2", "#4f46e5", "#64748b"]
              : ["#cbd5e1"],
          },
        ],
      },
      options: {
        responsive: true,
        plugins: { legend: { position: "bottom" } },
      },
    });
  }

  const trendCanvas = document.getElementById("incomeExpenseTrendChart");
  if (trendCanvas && typeof Chart !== "undefined") {
    new Chart(trendCanvas, {
      type: "bar",
      data: {
        labels: trendLabels,
        datasets: [
          { label: "Income (₹)", data: trendIncome, backgroundColor: "#0f766e", borderRadius: 4 },
          { label: "Expenses (₹)", data: trendExpense, backgroundColor: "#f59e0b", borderRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        scales: { y: { beginAtZero: true } },
        plugins: { legend: { position: "bottom" } },
      },
    });
  }
}

function calculateSIP() {
  const monthly = Number(document.getElementById("sipMonthly").value) || 0;
  const rate = (Number(document.getElementById("sipRate").value) || 0) / 100 / 12;
  const years = Number(document.getElementById("sipYears").value) || 0;
  const months = years * 12;
  let future = 0;
  if (rate === 0) {
    future = monthly * months;
  } else {
    future = monthly * (((Math.pow(1 + rate, months) - 1) / rate) * (1 + rate));
  }
  const invested = monthly * months;
  document.getElementById("sipInvested").textContent = formatINR(invested);
  document.getElementById("sipGain").textContent = formatINR(future - invested);
  document.getElementById("sipTotal").textContent = formatINR(future);
}

function calculateEMI() {
  const principal = Number(document.getElementById("emiPrincipal").value) || 0;
  const annualRate = Number(document.getElementById("emiRate").value) || 0;
  const months = (Number(document.getElementById("emiYears").value) || 0) * 12;
  const r = annualRate / 12 / 100;
  let emi = 0;
  if (months > 0) {
    emi = r === 0 ? principal / months : (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  }
  const totalPayable = emi * months;
  document.getElementById("emiMonthly").textContent = formatINR(emi);
  document.getElementById("emiInterest").textContent = formatINR(totalPayable - principal);
  document.getElementById("emiTotal").textContent = formatINR(totalPayable);
}

function calculateRetirement() {
  const currentAge = Number(document.getElementById("retAge").value) || 30;
  const retireAge = Number(document.getElementById("retTargetAge").value) || 60;
  const monthlyExpense = Number(document.getElementById("retExpense").value) || 25000;
  const inflation = (Number(document.getElementById("retInflation").value) || 6) / 100;
  const years = Math.max(1, retireAge - currentAge);
  const futureMonthly = monthlyExpense * Math.pow(1 + inflation, years);
  const corpusNeeded = futureMonthly * 12 * 25;
  document.getElementById("retFutureExpense").textContent = formatINR(futureMonthly);
  document.getElementById("retCorpus").textContent = formatINR(corpusNeeded);
}

function calculateGoalMonthly() {
  const target = Number(document.getElementById("goalCalcTarget").value) || 0;
  const current = Number(document.getElementById("goalCalcCurrent").value) || 0;
  const months = Math.max(1, Number(document.getElementById("goalCalcMonths").value) || 12);
  const needed = Math.max(0, target - current);
  document.getElementById("goalCalcMonthly").textContent = formatINR(needed / months);
}
