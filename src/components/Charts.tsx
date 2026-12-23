import { useEffect, useRef } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { formatINR } from '../types';

Chart.register(ArcElement, DoughnutController, BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

export function ExpenseBreakdownChart({ data }: { data: Array<{ name: string; amount: number }> }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const hasData = data.length > 0;
    const chart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: hasData ? data.map((d) => d.name) : ['No Expenses'],
        datasets: [
          {
            data: hasData ? data.map((d) => d.amount) : [1],
            backgroundColor: hasData
              ? ['#0f766e', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#4f46e5', '#64748b']
              : ['#e2e8f0'],
            borderWidth: 1,
            borderColor: '#ffffff',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 12 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => (hasData ? ` ${ctx.label}: ${formatINR(Number(ctx.raw))}` : ' No expenses recorded'),
            },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [data]);

  return (
    <div className="h-64 w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}

export function IncomeExpenseTrendChart({
  labels,
  income,
  expense,
}: {
  labels: string[];
  income: number[];
  expense: number[];
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const chart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Income (₹)', data: income, backgroundColor: '#0f766e', borderRadius: 4 },
          { label: 'Expenses (₹)', data: expense, backgroundColor: '#d97706', borderRadius: 4 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              callback: (val) => formatINR(Number(val)),
            },
          },
        },
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 12 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: ${formatINR(Number(ctx.raw))}`,
            },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [labels, income, expense]);

  return (
    <div className="h-64 w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
