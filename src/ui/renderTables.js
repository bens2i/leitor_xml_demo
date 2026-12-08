import { formatCurrency, formatDateBR, formatPercent } from './renderKpis.js';
import { ORIGEM_DUPLICATA } from '../analytics/paymentSchedule.js';

/**
 * Renderizacao das tabelas interativas (Radar de Precos, Vencimentos e Notas & Itens).
 * Seguranca XSS: todos os dados originados de XML sao inseridos via textContent.
 */

function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function renderEmptyRow(tbody, colSpan, message) {
  const tr = el('tr');
  const td = el('td', 'px-4 py-10 text-center text-sm text-slate-400', message);
  td.colSpan = colSpan;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

/**
 * Tabela do Radar de Precos (aba radar-precos).
 */
export function renderPriceRadarTable(tbody, counterEl, radarItems, { query = '', filter = 'todos' } = {}) {
  if (!tbody) return;
  tbody.replaceChildren();

  const q = String(query || '').trim().toLowerCase();
  const filtered = (radarItems || []).filter((item) => {
    if (filter === 'altas' && !(item.variacaoPct > 0 && !item.alertaUnidadeDivergente)) return false;
    if (filter === 'quedas' && !(item.variacaoPct < 0 && !item.alertaUnidadeDivergente)) return false;
    if (filter === 'unidade-divergente' && !item.alertaUnidadeDivergente) return false;

    if (!q) return true;
    return (
      item.descricao.toLowerCase().includes(q) ||
      item.chaveProduto.toLowerCase().includes(q) ||
      item.fornecedor.toLowerCase().includes(q)
    );
  });

  if (counterEl) {
    counterEl.textContent = `${filtered.length} de ${(radarItems || []).length} produto(s) recorrente(s)`;
  }

  if (filtered.length === 0) {
    renderEmptyRow(
      tbody,
      8,
      'Nenhum produto recorrente (2+ ocorrências) corresponde aos filtros selecionados.'
    );
    return;
  }

  for (const item of filtered) {
    const tr = el('tr', 'border-t border-slate-800/80 transition hover:bg-slate-800/40');

    // Produto + Chave
    const tdProd = el('td', 'px-4 py-3');
    tdProd.appendChild(el('div', 'font-medium text-slate-100', item.descricao));
    tdProd.appendChild(el('div', 'mt-0.5 font-mono text-[11px] text-slate-400', item.chaveProduto));

    // Fornecedor
    const tdForn = el('td', 'px-4 py-3 text-slate-300', item.fornecedor);

    // Unidade + Selo de unidade divergente
    const tdUnit = el('td', 'px-4 py-3');
    const unitWrap = el('div', 'flex flex-col items-start gap-1');
    unitWrap.appendChild(el('span', 'font-mono text-xs text-slate-200', item.unidade || '—'));
    if (item.alertaUnidadeDivergente) {
      const warnBadge = el(
        'span',
        'inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300',
        '⚠ Unidade Divergente'
      );
      warnBadge.title = `Unidades distintas encontradas (${item.unidades.join(', ')}). Compare com cautela.`;
      unitWrap.appendChild(warnBadge);
    }
    tdUnit.appendChild(unitWrap);

    // Ocorrencias
    const tdOcor = el('td', 'px-4 py-3 text-center font-mono text-slate-200', `${item.ocorrencias}x`);

    // Primeiro preco
    const tdPrim = el('td', 'px-4 py-3 text-right font-mono text-slate-300', formatCurrency(item.primeiroPreco));

    // Ultimo preco
    const tdUlt = el('td', 'px-4 py-3 text-right font-mono font-semibold text-white', formatCurrency(item.ultimoPreco));

    // Min / Max
    const tdRange = el('td', 'px-4 py-3 text-right font-mono text-xs text-slate-400');
    tdRange.appendChild(el('div', '', `Min: ${formatCurrency(item.menorPreco)}`));
    tdRange.appendChild(el('div', '', `Max: ${formatCurrency(item.maiorPreco)}`));

    // Variacao Badge
    const tdVar = el('td', 'px-4 py-3 text-right');
    let badgeClass = 'border-slate-600/50 bg-slate-700/40 text-slate-300';
    if (item.alertaUnidadeDivergente) {
      badgeClass = 'border-amber-500/40 bg-amber-500/15 text-amber-300';
    } else if (item.variacaoPct > 0) {
      badgeClass = 'border-rose-500/40 bg-rose-500/15 text-rose-300';
    } else if (item.variacaoPct < 0) {
      badgeClass = 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
    }

    const badge = el(
      'span',
      `inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${badgeClass}`,
      formatPercent(item.variacaoPct, true)
    );
    tdVar.appendChild(badge);

    tr.append(tdProd, tdForn, tdUnit, tdOcor, tdPrim, tdUlt, tdRange, tdVar);
    tbody.appendChild(tr);
  }
}

/**
 * Tabela e resumo financeiro da Agenda de Vencimentos (aba vencimentos).
 */
export function renderPaymentsTable(
  tbody,
  summaryContainer,
  schedule,
  { origem = 'todos', onSelectNFe = null } = {}
) {
  if (summaryContainer) {
    summaryContainer.replaceChildren();
    const t = schedule?.totais || {
      geral: 0,
      totalDuplicatas: 0,
      totalPagamentosSemDuplicata: 0,
      quantidadeLancamentos: 0,
      quantidadeDuplicatas: 0,
      quantidadePagamentosSemDuplicata: 0,
    };

    const items = [
      {
        label: 'Total Compromissado',
        val: formatCurrency(t.geral),
        sub: `${t.quantidadeLancamentos} lançamento(s)`,
        cls: 'text-white',
      },
      {
        label: 'Duplicatas (cobr/dup)',
        val: formatCurrency(t.totalDuplicatas),
        sub: `${t.quantidadeDuplicatas} parcela(s)`,
        cls: 'text-violet-300',
      },
      {
        label: 'Pagamentos s/ Duplicata',
        val: formatCurrency(t.totalPagamentosSemDuplicata),
        sub: `${t.quantidadePagamentosSemDuplicata} registro(s) na data de emissão`,
        cls: 'text-emerald-300',
      },
    ];

    for (const s of items) {
      const box = el('div', 'rounded-xl border border-slate-800 bg-slate-900/70 p-4');
      box.appendChild(el('div', 'text-xs uppercase tracking-wider text-slate-400', s.label));
      box.appendChild(el('div', `mt-1.5 text-xl font-bold ${s.cls}`, s.val));
      box.appendChild(el('div', 'mt-1 text-xs text-slate-400', s.sub));
      summaryContainer.appendChild(box);
    }
  }

  if (!tbody) return;
  tbody.replaceChildren();

  const lancamentos = (schedule?.lancamentos || []).filter((l) =>
    origem === 'todos' ? true : l.tipoOrigem === origem
  );

  if (lancamentos.length === 0) {
    renderEmptyRow(tbody, 6, 'Nenhum lançamento financeiro encontrado para o filtro atual.');
    return;
  }

  for (const item of lancamentos) {
    const tr = el('tr', 'border-t border-slate-800/80 transition hover:bg-slate-800/40');

    tr.appendChild(
      el('td', 'px-4 py-3 font-mono text-xs font-semibold text-slate-200', formatDateBR(item.dataVencimento))
    );

    const tdNf = el('td', 'px-4 py-3');
    const nfBtn = el(
      'button',
      'font-mono text-xs font-semibold text-cyan-400 underline-offset-2 hover:text-cyan-300 hover:underline',
      `NF ${item.numeroNf}`
    );
    nfBtn.type = 'button';
    if (typeof onSelectNFe === 'function') {
      nfBtn.addEventListener('click', () => onSelectNFe(item.chaveNf));
    }
    tdNf.appendChild(nfBtn);
    tr.appendChild(tdNf);

    tr.appendChild(el('td', 'px-4 py-3 text-slate-200', item.fornecedor));
    tr.appendChild(el('td', 'px-4 py-3 text-xs text-slate-300', item.parcela));

    const tdOrigem = el('td', 'px-4 py-3');
    const isDup = item.tipoOrigem === ORIGEM_DUPLICATA;
    tdOrigem.appendChild(
      el(
        'span',
        `inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
          isDup
            ? 'border-violet-500/40 bg-violet-500/15 text-violet-300'
            : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
        }`,
        isDup ? 'DUPLICATA' : 'PAGAMENTO_SEM_DUPLICATA'
      )
    );
    tr.appendChild(tdOrigem);

    tr.appendChild(
      el('td', 'px-4 py-3 text-right font-mono font-semibold text-white', formatCurrency(item.valor))
    );

    tbody.appendChild(tr);
  }
}

/**
 * Tabela de Notas & Itens (aba notas-itens). Clicar na nota abre o Drawer.
 */
export function renderNotesTable(tbody, counterEl, nfes, { query = '', onSelectNFe = null } = {}) {
  if (!tbody) return;
  tbody.replaceChildren();

  const q = String(query || '').trim().toLowerCase();
  const filtered = (nfes || []).filter((nfe) => {
    if (!q) return true;
    const matchHeader =
      String(nfe.numero || '').toLowerCase().includes(q) ||
      String(nfe.chave || '').toLowerCase().includes(q) ||
      String(nfe.emitente?.nome || '').toLowerCase().includes(q) ||
      String(nfe.emitente?.fantasia || '').toLowerCase().includes(q) ||
      String(nfe.emitente?.documento || '').toLowerCase().includes(q);
    if (matchHeader) return true;
    return (nfe.itens || []).some(
      (i) =>
        String(i.xProd || '').toLowerCase().includes(q) ||
        String(i.cProd || '').toLowerCase().includes(q) ||
        String(i.cEAN || '').toLowerCase().includes(q)
    );
  });

  if (counterEl) {
    counterEl.textContent = `${filtered.length} de ${(nfes || []).length} NF-e(s)`;
  }

  if (filtered.length === 0) {
    renderEmptyRow(tbody, 7, 'Nenhuma NF-e encontrada para a busca informada.');
    return;
  }

  for (const nfe of filtered) {
    const tr = el(
      'tr',
      'cursor-pointer border-t border-slate-800/80 transition hover:bg-slate-800/50'
    );
    if (typeof onSelectNFe === 'function') {
      tr.addEventListener('click', () => onSelectNFe(nfe.chave));
    }

    // NF-e Numero / Serie
    const tdNum = el('td', 'px-4 py-3');
    tdNum.appendChild(el('div', 'font-mono font-semibold text-white', `NF ${nfe.numero}`));
    tdNum.appendChild(el('div', 'text-[11px] text-slate-400', `Série ${nfe.serie || '—'}`));

    // Emissao
    const tdDate = el('td', 'px-4 py-3 font-mono text-xs text-slate-300', formatDateBR(nfe.dataEmissao));

    // Emitente
    const tdEmit = el('td', 'px-4 py-3');
    tdEmit.appendChild(el('div', 'font-medium text-slate-100', nfe.emitente?.fantasia || nfe.emitente?.nome));
    tdEmit.appendChild(
      el('div', 'text-[11px] text-slate-400', `${nfe.emitente?.nome || ''} · ${nfe.emitente?.uf || '—'}`)
    );

    // Itens
    const tdItens = el('td', 'px-4 py-3 text-center font-mono text-xs text-slate-300', String(nfe.itens?.length || 0));

    // Impostos
    const tdImp = el(
      'td',
      'px-4 py-3 text-right font-mono text-xs text-amber-300',
      formatCurrency(nfe.totais?.totalImpostosDestacados)
    );

    // Total NF
    const tdTotal = el(
      'td',
      'px-4 py-3 text-right font-mono font-semibold text-emerald-300',
      formatCurrency(nfe.totais?.vNF)
    );

    // Status / Acao
    const tdAction = el('td', 'px-4 py-3 text-right');
    const actionWrap = el('div', 'inline-flex items-center justify-end gap-2');
    if (Array.isArray(nfe.avisos) && nfe.avisos.length > 0) {
      const warnIcon = el(
        'span',
        'inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300',
        `⚠ ${nfe.avisos.length}`
      );
      warnIcon.title = nfe.avisos.join(' | ');
      actionWrap.appendChild(warnIcon);
    }
    const btn = el(
      'button',
      'rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-cyan-300 transition hover:border-cyan-500/50 hover:bg-slate-700',
      'Raio-X'
    );
    btn.type = 'button';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (typeof onSelectNFe === 'function') onSelectNFe(nfe.chave);
    });
    actionWrap.appendChild(btn);
    tdAction.appendChild(actionWrap);

    tr.append(tdNum, tdDate, tdEmit, tdItens, tdImp, tdTotal, tdAction);
    tbody.appendChild(tr);
  }
}
