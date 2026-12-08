import { sessionStore } from './state/sessionStore.js';
import { loadBatchFiles, processXmlEntries } from './parsers/batchLoader.js';
import { generateSampleNfeBatch } from './data/sampleNfeBatch.js';
import { calculateKpis } from './analytics/kpiCalculator.js';
import { calculatePriceRadar } from './analytics/priceRadar.js';
import { buildPaymentSchedule } from './analytics/paymentSchedule.js';
import { exportDatasetToCsv, exportToXlsx } from './exporters/reportExporter.js';
import { formatMonthBR, renderBatchStatus, renderKpis } from './ui/renderKpis.js';
import { destroyAllCharts, renderOverviewCharts, renderPaymentsChart } from './ui/renderCharts.js';
import {
  renderNotesTable,
  renderPaymentsTable,
  renderPriceRadarTable,
} from './ui/renderTables.js';
import { renderDrawer } from './ui/renderDrawer.js';

const dom = {
  btnLoadSample: document.getElementById('btn-load-sample'),
  btnLoadSampleInline: document.getElementById('btn-load-sample-inline'),
  btnResetSession: document.getElementById('btn-reset-session'),
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('file-input'),
  batchStatusContainer: document.getElementById('batch-status-container'),
  emptyState: document.getElementById('empty-state'),
  dashboardContent: document.getElementById('dashboard-content'),
  filterSupplier: document.getElementById('filter-supplier'),
  filterMonth: document.getElementById('filter-month'),
  btnClearFilters: document.getElementById('btn-clear-filters'),
  csvDatasetSelect: document.getElementById('csv-dataset-select'),
  btnExportCsv: document.getElementById('btn-export-csv'),
  btnExportXlsx: document.getElementById('btn-export-xlsx'),
  kpiContainer: document.getElementById('kpi-container'),
  tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
  tabPanels: {
    'visao-geral': document.getElementById('tab-visao-geral'),
    'radar-precos': document.getElementById('tab-radar-precos'),
    vencimentos: document.getElementById('tab-vencimentos'),
    'notas-itens': document.getElementById('tab-notas-itens'),
  },
  monthlyCanvas: document.getElementById('chart-monthly'),
  suppliersCanvas: document.getElementById('chart-suppliers'),
  taxCanvas: document.getElementById('chart-tax'),
  taxLegendEl: document.getElementById('tax-legend'),
  paymentsCanvas: document.getElementById('chart-payments'),
  radarSearch: document.getElementById('radar-search'),
  radarFilter: document.getElementById('radar-filter'),
  radarCounter: document.getElementById('radar-counter'),
  radarTbody: document.getElementById('radar-tbody'),
  paymentsSummary: document.getElementById('payments-summary'),
  paymentsOrigemFilter: document.getElementById('payments-origem-filter'),
  paymentsTbody: document.getElementById('payments-tbody'),
  notesSearch: document.getElementById('notes-search'),
  notesCounter: document.getElementById('notes-counter'),
  notesTbody: document.getElementById('notes-tbody'),
  drawerOverlay: document.getElementById('drawer-overlay'),
  drawerBackdrop: document.getElementById('drawer-backdrop'),
  drawerPanel: document.getElementById('drawer-panel'),
  drawerContent: document.getElementById('drawer-content'),
};

let latestComputed = {
  filteredNfes: [],
  kpis: null,
  radar: [],
  schedule: { lancamentos: [], porData: [], porMes: [], totais: {} },
};

function syncSelectOptions(selectEl, options, currentValue, defaultLabel) {
  if (!selectEl) return;
  selectEl.replaceChildren();

  const defaultOpt = document.createElement('option');
  defaultOpt.value = '';
  defaultOpt.textContent = defaultLabel;
  selectEl.appendChild(defaultOpt);

  for (const opt of options) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    selectEl.appendChild(o);
  }
  selectEl.value = currentValue || '';
}

function updateTabStyles(activeTab) {
  for (const btn of dom.tabButtons) {
    const isActive = btn.dataset.tab === activeTab;
    btn.className = isActive
      ? 'tab-btn rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-4 py-2 text-sm font-semibold text-emerald-300 transition'
      : 'tab-btn rounded-lg border border-transparent px-4 py-2 text-sm font-semibold text-slate-400 transition hover:bg-slate-900 hover:text-slate-200';
    btn.setAttribute('aria-selected', String(isActive));
  }

  for (const [tabId, panel] of Object.entries(dom.tabPanels)) {
    if (!panel) continue;
    if (tabId === activeTab) {
      panel.classList.remove('hidden');
    } else {
      panel.classList.add('hidden');
    }
  }
}

function renderApp(state) {
  renderBatchStatus(dom.batchStatusContainer, state.lastBatchReport);

  const hasData = state.nfes.length > 0;
  dom.emptyState?.classList.toggle('hidden', hasData);
  dom.dashboardContent?.classList.toggle('hidden', !hasData);
  dom.btnResetSession?.classList.toggle('hidden', !hasData);

  if (!hasData) {
    destroyAllCharts();
    renderDrawer(
      {
        overlayEl: dom.drawerOverlay,
        panelEl: dom.drawerPanel,
        contentEl: dom.drawerContent,
      },
      null
    );
    return;
  }

  // Sincroniza opcoes dos filtros globais
  syncSelectOptions(
    dom.filterSupplier,
    sessionStore.getAvailableSuppliers().map((s) => ({ value: s.documento, label: s.nome })),
    state.filters.fornecedor,
    'Todos os fornecedores'
  );
  syncSelectOptions(
    dom.filterMonth,
    sessionStore.getAvailableMonths().map((m) => ({ value: m, label: formatMonthBR(m) })),
    state.filters.mes,
    'Todos os meses'
  );

  // Sincroniza controles locais
  if (dom.radarSearch && dom.radarSearch.value !== state.filters.radarQuery) {
    dom.radarSearch.value = state.filters.radarQuery;
  }
  if (dom.radarFilter) dom.radarFilter.value = state.filters.radarFilter;
  if (dom.paymentsOrigemFilter) dom.paymentsOrigemFilter.value = state.filters.vencimentosOrigem;
  if (dom.notesSearch && dom.notesSearch.value !== state.filters.notasQuery) {
    dom.notesSearch.value = state.filters.notasQuery;
  }

  // Recalcula analytics sobre as NF-es filtradas
  const filteredNfes = sessionStore.getFilteredNfes();
  const kpis = calculateKpis(filteredNfes);
  const radar = calculatePriceRadar(filteredNfes);
  const schedule = buildPaymentSchedule(filteredNfes);
  latestComputed = { filteredNfes, kpis, radar, schedule };

  renderKpis(dom.kpiContainer, kpis);
  updateTabStyles(state.activeTab);

  // Renderiza graficos e tabelas da aba ativa (e atualiza tabelas sempre leve)
  if (state.activeTab === 'visao-geral') {
    renderOverviewCharts(
      {
        monthlyCanvas: dom.monthlyCanvas,
        suppliersCanvas: dom.suppliersCanvas,
        taxCanvas: dom.taxCanvas,
        taxLegendEl: dom.taxLegendEl,
      },
      kpis
    );
  } else if (state.activeTab === 'vencimentos') {
    renderPaymentsChart(dom.paymentsCanvas, schedule);
  }

  renderPriceRadarTable(dom.radarTbody, dom.radarCounter, radar, {
    query: state.filters.radarQuery,
    filter: state.filters.radarFilter,
  });

  renderPaymentsTable(dom.paymentsTbody, dom.paymentsSummary, schedule, {
    origem: state.filters.vencimentosOrigem,
    onSelectNFe: (chave) => sessionStore.selectNFe(chave),
  });

  renderNotesTable(dom.notesTbody, dom.notesCounter, filteredNfes, {
    query: state.filters.notasQuery,
    onSelectNFe: (chave) => sessionStore.selectNFe(chave),
  });

  renderDrawer(
    {
      overlayEl: dom.drawerOverlay,
      panelEl: dom.drawerPanel,
      contentEl: dom.drawerContent,
    },
    sessionStore.getSelectedNFe(),
    () => sessionStore.closeDrawer()
  );
}

async function handleFilesUpload(fileList) {
  if (!fileList || fileList.length === 0) return;
  const result = await loadBatchFiles(fileList, {
    existingKeys: sessionStore.getExistingKeys(),
  });
  sessionStore.addBatchResult(result);
}

function handleLoadSample() {
  sessionStore.resetSession();
  const entries = generateSampleNfeBatch();
  const result = processXmlEntries(entries, new Set());
  sessionStore.addBatchResult(result);
}

function bindEvents() {
  dom.btnLoadSample?.addEventListener('click', handleLoadSample);
  dom.btnLoadSampleInline?.addEventListener('click', handleLoadSample);

  dom.btnResetSession?.addEventListener('click', () => {
    sessionStore.resetSession();
  });

  dom.fileInput?.addEventListener('change', async (e) => {
    await handleFilesUpload(e.target.files);
    e.target.value = '';
  });

  // Drag & Drop resiliente
  if (dom.dropzone) {
    const prevent = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    ['dragenter', 'dragover'].forEach((evt) => {
      dom.dropzone.addEventListener(evt, (e) => {
        prevent(e);
        dom.dropzone.classList.add('dropzone-active');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dom.dropzone.addEventListener(evt, (e) => {
        prevent(e);
        dom.dropzone.classList.remove('dropzone-active');
      });
    });
    dom.dropzone.addEventListener('drop', async (e) => {
      await handleFilesUpload(e.dataTransfer?.files);
    });
    dom.dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dom.fileInput?.click();
      }
    });
  }

  // Abas
  for (const btn of dom.tabButtons) {
    btn.addEventListener('click', () => {
      sessionStore.setActiveTab(btn.dataset.tab);
    });
  }

  // Filtros globais
  dom.filterSupplier?.addEventListener('change', (e) => {
    sessionStore.setFilter('fornecedor', e.target.value);
  });
  dom.filterMonth?.addEventListener('change', (e) => {
    sessionStore.setFilter('mes', e.target.value);
  });
  dom.btnClearFilters?.addEventListener('click', () => {
    sessionStore.resetFilters();
  });

  // Filtros das abas
  dom.radarSearch?.addEventListener('input', (e) => {
    sessionStore.setFilter('radarQuery', e.target.value);
  });
  dom.radarFilter?.addEventListener('change', (e) => {
    sessionStore.setFilter('radarFilter', e.target.value);
  });
  dom.paymentsOrigemFilter?.addEventListener('change', (e) => {
    sessionStore.setFilter('vencimentosOrigem', e.target.value);
  });
  dom.notesSearch?.addEventListener('input', (e) => {
    sessionStore.setFilter('notasQuery', e.target.value);
  });

  // Exportacoes
  dom.btnExportXlsx?.addEventListener('click', () => {
    if (latestComputed.filteredNfes.length === 0) return;
    exportToXlsx({
      nfes: latestComputed.filteredNfes,
      radar: latestComputed.radar,
      schedule: latestComputed.schedule,
    });
  });

  dom.btnExportCsv?.addEventListener('click', () => {
    if (latestComputed.filteredNfes.length === 0) return;
    const datasetName = dom.csvDatasetSelect?.value || 'Notas';
    exportDatasetToCsv(datasetName, {
      nfes: latestComputed.filteredNfes,
      radar: latestComputed.radar,
      schedule: latestComputed.schedule,
    });
  });

  // Fechar Drawer (backdrop e tecla ESC)
  dom.drawerBackdrop?.addEventListener('click', () => sessionStore.closeDrawer());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      sessionStore.closeDrawer();
    }
  });
}

// Bootstrap
sessionStore.subscribe(renderApp);
bindEvents();
renderApp(sessionStore.getState());
