import {
  formatChaveAcesso,
  formatCurrency,
  formatDateBR,
  formatDocument,
  formatNumber,
} from './renderKpis.js';

/**
 * Drawer lateral (slide-over) com o Raio-X completo da NF-e selecionada.
 * Todos os dados do XML sao renderizados via textContent (protecao XSS).
 */

function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function buildInfoCell(label, value, mono = false) {
  const box = el('div', 'rounded-lg border border-slate-800 bg-slate-900/70 p-3');
  box.appendChild(el('div', 'text-[11px] uppercase tracking-wider text-slate-400', label));
  box.appendChild(
    el('div', `mt-1 break-words text-sm text-slate-100 ${mono ? 'font-mono' : 'font-medium'}`, value || '—')
  );
  return box;
}

export function renderDrawer({ overlayEl, panelEl, contentEl }, nfe, onClose) {
  if (!overlayEl || !panelEl || !contentEl) return;

  if (!nfe) {
    overlayEl.classList.add('hidden');
    panelEl.classList.remove('drawer-open');
    document.body.classList.remove('overflow-hidden');
    return;
  }

  overlayEl.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
  requestAnimationFrame(() => {
    panelEl.classList.add('drawer-open');
  });

  contentEl.replaceChildren();

  // Header
  const header = el('div', 'sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-800 bg-slate-950/95 px-6 py-4 backdrop-blur');
  const titleBox = el('div');
  titleBox.appendChild(
    el('div', 'text-xs font-semibold uppercase tracking-wider text-cyan-400', 'Raio-X da NF-e (SEFAZ 4.00)')
  );
  titleBox.appendChild(
    el('h2', 'mt-0.5 text-lg font-bold text-white', `Nota Fiscal nº ${nfe.numero} · Série ${nfe.serie || '—'}`)
  );
  titleBox.appendChild(
    el('p', 'mt-1 font-mono text-[11px] text-slate-400', formatChaveAcesso(nfe.chave))
  );

  const closeBtn = el(
    'button',
    'rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700',
    'Fechar ✕'
  );
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => {
    if (typeof onClose === 'function') onClose();
  });

  header.append(titleBox, closeBtn);
  contentEl.appendChild(header);

  const body = el('div', 'space-y-6 p-6');

  // Avisos / Conferencia Matematica (Secao 6)
  if (Array.isArray(nfe.avisos) && nfe.avisos.length > 0) {
    const alertBox = el('div', 'rounded-xl border border-amber-500/50 bg-amber-950/40 p-4');
    alertBox.appendChild(
      el('div', 'text-xs font-bold uppercase tracking-wider text-amber-300', '⚠ Alertas de Conferência da Nota')
    );
    const ul = el('ul', 'mt-2 list-disc space-y-1 pl-5 text-xs text-amber-100');
    for (const aviso of nfe.avisos) {
      ul.appendChild(el('li', '', aviso));
    }
    alertBox.appendChild(ul);
    body.appendChild(alertBox);
  }

  // Dados Gerais e Emitente
  const metaGrid = el('div', 'grid grid-cols-1 gap-3 sm:grid-cols-2');
  metaGrid.append(
    buildInfoCell('Emitente (Razão Social)', nfe.emitente?.nome),
    buildInfoCell('Nome Fantasia / UF', `${nfe.emitente?.fantasia || '—'} · ${nfe.emitente?.uf || '—'}`),
    buildInfoCell('CNPJ / CPF', formatDocument(nfe.emitente?.documento), true),
    buildInfoCell('Data de Emissão', formatDateBR(nfe.dataEmissao), true),
    buildInfoCell('Natureza da Operação', nfe.naturezaOperacao),
    buildInfoCell('Arquivo de Origem', nfe.arquivoOrigem, true)
  );
  body.appendChild(metaGrid);

  // Totais e Tributos
  const totalsSection = el('section');
  totalsSection.appendChild(
    el('h3', 'mb-3 text-xs font-bold uppercase tracking-wider text-slate-400', 'Totais e Composição Tributária')
  );
  const t = nfe.totais || {};
  const totalsGrid = el('div', 'grid grid-cols-2 gap-2.5 sm:grid-cols-3');
  const metricPairs = [
    ['Total Produtos (vProd)', formatCurrency(t.vProd)],
    ['Total da Nota (vNF)', formatCurrency(t.vNF)],
    ['Impostos Destacados', formatCurrency(t.totalImpostosDestacados)],
    ['Descontos (vDesc)', formatCurrency(t.vDesc)],
    ['Frete (vFrete)', formatCurrency(t.vFrete)],
    ['ICMS', formatCurrency(t.vICMS)],
    ['ICMS-ST', formatCurrency(t.vST)],
    ['IPI', formatCurrency(t.vIPI)],
    ['PIS / COFINS', `${formatCurrency(t.vPIS)} / ${formatCurrency(t.vCOFINS)}`],
  ];
  for (const [label, val] of metricPairs) {
    totalsGrid.appendChild(buildInfoCell(label, val, true));
  }
  totalsSection.appendChild(totalsGrid);
  body.appendChild(totalsSection);

  // Duplicatas e Pagamentos
  const finSection = el('section', 'grid grid-cols-1 gap-4 sm:grid-cols-2');

  const dupCard = el('div', 'rounded-xl border border-slate-800 bg-slate-900/60 p-4');
  dupCard.appendChild(el('h3', 'text-xs font-bold uppercase tracking-wider text-violet-300', 'Duplicatas (cobr/dup)'));
  if (Array.isArray(nfe.duplicatas) && nfe.duplicatas.length > 0) {
    const list = el('ul', 'mt-2.5 space-y-1.5 text-xs');
    for (const d of nfe.duplicatas) {
      const li = el('li', 'flex items-center justify-between border-b border-slate-800/80 pb-1.5 last:border-0');
      li.appendChild(el('span', 'text-slate-300', `Parc. ${d.nDup || '—'} · ${formatDateBR(d.dVenc)}`));
      li.appendChild(el('span', 'font-mono font-semibold text-white', formatCurrency(d.vDup)));
      list.appendChild(li);
    }
    dupCard.appendChild(list);
  } else {
    dupCard.appendChild(el('p', 'mt-2 text-xs text-slate-400', 'Nota sem duplicatas (lançada na agenda via pagamento).'));
  }

  const pagCard = el('div', 'rounded-xl border border-slate-800 bg-slate-900/60 p-4');
  pagCard.appendChild(el('h3', 'text-xs font-bold uppercase tracking-wider text-emerald-300', 'Pagamentos (pag/detPag)'));
  if (Array.isArray(nfe.pagamentos) && nfe.pagamentos.length > 0) {
    const list = el('ul', 'mt-2.5 space-y-1.5 text-xs');
    for (const p of nfe.pagamentos) {
      const li = el('li', 'flex items-center justify-between border-b border-slate-800/80 pb-1.5 last:border-0');
      li.appendChild(el('span', 'text-slate-300', `[${p.tPag}] ${p.descricaoPagamento}`));
      li.appendChild(el('span', 'font-mono font-semibold text-white', formatCurrency(p.vPag)));
      list.appendChild(li);
    }
    pagCard.appendChild(list);
  } else {
    pagCard.appendChild(el('p', 'mt-2 text-xs text-slate-400', 'Nenhum detalhe de pagamento informado.'));
  }

  finSection.append(dupCard, pagCard);
  body.appendChild(finSection);

  // Itens da NF-e
  const itemsSection = el('section');
  itemsSection.appendChild(
    el('h3', 'mb-3 text-xs font-bold uppercase tracking-wider text-slate-400', `Itens da Nota (${nfe.itens?.length || 0})`)
  );

  const tableWrap = el('div', 'overflow-x-auto rounded-xl border border-slate-800');
  const table = el('table', 'min-w-full text-left text-xs');
  const thead = el('thead', 'bg-slate-900 text-[11px] uppercase text-slate-400');
  const headRow = el('tr');
  for (const h of ['#', 'Produto / Cód.', 'NCM / CFOP', 'Un.', 'Qtd.', 'V. Unit.', 'V. Total']) {
    headRow.appendChild(el('th', 'px-3 py-2.5 font-semibold', h));
  }
  thead.appendChild(headRow);

  const tbody = el('tbody', 'divide-y divide-slate-800/80 bg-slate-950/60');
  for (const item of nfe.itens || []) {
    const tr = el('tr');
    tr.appendChild(el('td', 'px-3 py-2.5 font-mono text-slate-400', String(item.nItem)));

    const tdProd = el('td', 'px-3 py-2.5');
    tdProd.appendChild(el('div', 'font-medium text-slate-100', item.xProd));
    tdProd.appendChild(
      el('div', 'font-mono text-[10px] text-slate-400', `Cód: ${item.cProd || '—'} · EAN: ${item.cEAN || '—'}`)
    );
    tr.appendChild(tdProd);

    tr.appendChild(
      el('td', 'px-3 py-2.5 font-mono text-slate-300', `${item.ncm || '—'} / ${item.cfop || '—'}`)
    );
    tr.appendChild(el('td', 'px-3 py-2.5 font-mono text-slate-300', item.uCom || '—'));
    tr.appendChild(el('td', 'px-3 py-2.5 font-mono text-slate-200', formatNumber(item.qCom)));
    tr.appendChild(el('td', 'px-3 py-2.5 font-mono text-slate-200', formatCurrency(item.vUnCom)));
    tr.appendChild(el('td', 'px-3 py-2.5 font-mono font-semibold text-white', formatCurrency(item.vProd)));
    tbody.appendChild(tr);
  }

  table.append(thead, tbody);
  tableWrap.appendChild(table);
  itemsSection.appendChild(tableWrap);
  body.appendChild(itemsSection);

  contentEl.appendChild(body);
}
