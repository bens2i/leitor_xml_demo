import { formatCurrency, formatDateBR, formatMonthBR, formatPercent } from './renderKpis.js';

/**
 * Gerencia e renderiza os 4 graficos Chart.js:
 * 1. Evolucao Mensal (barras)
 * 2. Top Fornecedores (barras horizontais)
 * 3. Composicao Tributaria (donut)
 * 4. Agenda de Vencimentos por data (barras empilhadas)
 */

const chartInstances = new Map();

function destroyChart(key) {
  const existing = chartInstances.get(key);
  if (existing && typeof existing.destroy === 'function') {
    existing.destroy();
  }
  chartInstances.delete(key);
}

export function destroyAllCharts() {
  for (const key of Array.from(chartInstances.keys())) {
    destroyChart(key);
  }
}

function getChartConstructor() {
  return globalThis.Chart || null;
}

const DARK_GRID = 'rgba(148, 163, 184, 0.12)';
const DARK_TICK = '#94a3b8';

export function renderOverviewCharts({ monthlyCanvas, suppliersCanvas, taxCanvas, taxLegendEl }, kpis) {
  const ChartLib = getChartConstructor();

  // 1. Evolucao Mensal
  if (monthlyCanvas && ChartLib) {
    destroyChart('monthly');
    const data = kpis?.evolucaoMensal || [];
    chartInstances.set(
      'monthly',
      new ChartLib(monthlyCanvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: data.map((d) => formatMonthBR(d.mes)),
          datasets: [
            {
              label: 'Total NF-e (R$)',
              data: data.map((d) => d.totalNF),
              backgroundColor: 'rgba(16, 185, 129, 0.75)',
              borderColor: '#10b981',
              borderWidth: 1,
              borderRadius: 6,
            },
            {
              label: 'Impostos Destacados (R$)',
              data: data.map((d) => d.totalImpostos),
              backgroundColor: 'rgba(245, 158, 11, 0.75)',
              borderColor: '#f59e0b',
              borderWidth: 1,
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: '#cbd5e1', font: { size: 12 } } },
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}`,
              },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: DARK_TICK } },
            y: {
              grid: { color: DARK_GRID },
              ticks: {
                color: DARK_TICK,
                callback: (val) => formatCurrency(val),
              },
            },
          },
        },
      })
    );
  }

  // 2. Top Fornecedores
  if (suppliersCanvas && ChartLib) {
    destroyChart('suppliers');
    const top = (kpis?.rankingFornecedores || []).slice(0, 8);
    chartInstances.set(
      'suppliers',
      new ChartLib(suppliersCanvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: top.map((s) => {
            const label = s.fantasia || s.nome;
            return label.length > 26 ? `${label.slice(0, 24)}…` : label;
          }),
          datasets: [
            {
              label: 'Total Comprado (R$)',
              data: top.map((s) => s.totalNF),
              backgroundColor: 'rgba(6, 182, 212, 0.78)',
              borderColor: '#06b6d4',
              borderWidth: 1,
              borderRadius: 6,
            },
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const sup = top[ctx.dataIndex];
                  return `${formatCurrency(ctx.parsed.x)} (${formatPercent(sup?.participacaoPct)} · ${sup?.quantidadeNotas} NF-es)`;
                },
              },
            },
          },
          scales: {
            x: {
              grid: { color: DARK_GRID },
              ticks: { color: DARK_TICK, callback: (val) => formatCurrency(val) },
            },
            y: { grid: { display: false }, ticks: { color: '#e2e8f0' } },
          },
        },
      })
    );
  }

  // 3. Donut Tributario
  const tax = kpis?.composicaoTributaria || {
    vICMS: 0,
    vST: 0,
    vIPI: 0,
    vPIS: 0,
    vCOFINS: 0,
    total: 0,
  };

  const taxItems = [
    { label: 'ICMS', value: tax.vICMS, color: '#10b981' },
    { label: 'COFINS', value: tax.vCOFINS, color: '#06b6d4' },
    { label: 'PIS', value: tax.vPIS, color: '#8b5cf6' },
    { label: 'IPI', value: tax.vIPI, color: '#f59e0b' },
    { label: 'ICMS-ST', value: tax.vST, color: '#f43f5e' },
  ];

  if (taxCanvas && ChartLib) {
    destroyChart('tax');
    chartInstances.set(
      'tax',
      new ChartLib(taxCanvas.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: taxItems.map((i) => i.label),
          datasets: [
            {
              data: taxItems.map((i) => i.value),
              backgroundColor: taxItems.map((i) => i.color),
              borderColor: '#0f172a',
              borderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const pct = tax.total > 0 ? (ctx.parsed / tax.total) * 100 : 0;
                  return `${ctx.label}: ${formatCurrency(ctx.parsed)} (${formatPercent(pct)})`;
                },
              },
            },
          },
        },
      })
    );
  }

  if (taxLegendEl) {
    taxLegendEl.replaceChildren();
    for (const item of taxItems) {
      const pct = tax.total > 0 ? (item.value / tax.total) * 100 : 0;
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between gap-2 text-xs';

      const left = document.createElement('div');
      left.className = 'flex items-center gap-2 text-slate-300';
      const swatch = document.createElement('span');
      swatch.className = 'inline-block h-2.5 w-2.5 rounded-sm';
      swatch.style.backgroundColor = item.color;
      const nameSpan = document.createElement('span');
      nameSpan.textContent = item.label;
      left.append(swatch, nameSpan);

      const right = document.createElement('div');
      right.className = 'font-mono text-slate-200';
      right.textContent = `${formatCurrency(item.value)} (${formatPercent(pct)})`;

      row.append(left, right);
      taxLegendEl.appendChild(row);
    }
  }
}

export function renderPaymentsChart(canvas, schedule) {
  const ChartLib = getChartConstructor();
  if (!canvas || !ChartLib) return;

  destroyChart('payments');
  const porData = schedule?.porData || [];

  chartInstances.set(
    'payments',
    new ChartLib(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: porData.map((d) => formatDateBR(d.data)),
        datasets: [
          {
            label: 'Duplicatas (cobr/dup)',
            data: porData.map((d) => d.duplicatas),
            backgroundColor: 'rgba(139, 92, 246, 0.8)',
            borderColor: '#8b5cf6',
            borderWidth: 1,
            borderRadius: 4,
          },
          {
            label: 'Pagamentos s/ Duplicata',
            data: porData.map((d) => d.pagamentosSemDuplicata),
            backgroundColor: 'rgba(16, 185, 129, 0.8)',
            borderColor: '#10b981',
            borderWidth: 1,
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#cbd5e1', font: { size: 12 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}`,
            },
          },
        },
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { color: DARK_TICK } },
          y: {
            stacked: true,
            grid: { color: DARK_GRID },
            ticks: { color: DARK_TICK, callback: (val) => formatCurrency(val) },
          },
        },
      },
    })
  );
}
