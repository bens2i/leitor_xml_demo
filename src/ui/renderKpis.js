/**
 * Renderizacao dos 4 cards de KPI, banner de status do lote e helpers
 * de formatacao pt-BR (todos os dados de XML inseridos via textContent).
 */

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const numberFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 4,
});

export function formatCurrency(value) {
  return currencyFormatter.format(Number(value || 0));
}

export function formatNumber(value) {
  return numberFormatter.format(Number(value || 0));
}

export function formatPercent(value, withSign = false) {
  const num = Number(value || 0);
  const formatted = Math.abs(num).toFixed(2).replace('.', ',');
  if (withSign) {
    if (num > 0) return `+${formatted}%`;
    if (num < 0) return `-${formatted}%`;
    return `0,00%`;
  }
  return `${num < 0 ? '-' : ''}${formatted}%`;
}

export function formatDateBR(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '—';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatMonthBR(isoMonth) {
  if (!isoMonth || typeof isoMonth !== 'string') return '—';
  const match = isoMonth.match(/^(\d{4})-(\d{2})/);
  if (!match) return isoMonth;
  const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const idx = Number(match[2]) - 1;
  return `${meses[idx] || match[2]}/${match[1]}`;
}

export function formatDocument(doc) {
  const digits = String(doc || '').replace(/\D/g, '');
  if (digits.length === 14) {
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
  if (digits.length === 11) {
    return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  }
  return digits || '—';
}

export function formatChaveAcesso(chave) {
  const digits = String(chave || '').replace(/\D/g, '');
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

/**
 * Renderiza os 4 cards de KPI no container especificado.
 */
export function renderKpis(container, kpis) {
  if (!container) return;
  container.replaceChildren();

  const resumo = kpis?.resumo || {
    quantidadeNotas: 0,
    quantidadeFornecedores: 0,
    totalItens: 0,
    notasComAvisos: 0,
    totalCompras: 0,
    totalProdutos: 0,
    totalDescontos: 0,
    totalFrete: 0,
    ticketMedio: 0,
    totalImpostosDestacados: 0,
    cargaTributariaPct: 0,
    topFornecedor: null,
  };

  const cards = [
    {
      label: 'Total em Compras (vNF)',
      value: formatCurrency(resumo.totalCompras),
      sub: `Produtos: ${formatCurrency(resumo.totalProdutos)} · Frete: ${formatCurrency(resumo.totalFrete)}`,
      accent: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
      badge: 'vNF',
    },
    {
      label: 'NF-es Analisadas',
      value: String(resumo.quantidadeNotas),
      sub: `Ticket médio: ${formatCurrency(resumo.ticketMedio)} · ${resumo.totalItens} itens`,
      accent: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-400',
      badge: resumo.notasComAvisos > 0 ? `${resumo.notasComAvisos} alerta(s)` : 'SEFAZ 4.00',
    },
    {
      label: 'Impostos Destacados',
      value: formatCurrency(resumo.totalImpostosDestacados),
      sub: `Carga tributária efetiva: ${formatPercent(resumo.cargaTributariaPct)} sobre vNF`,
      accent: 'border-amber-500/30 bg-amber-500/10 text-amber-400',
      badge: formatPercent(resumo.cargaTributariaPct),
    },
    {
      label: 'Fornecedores Ativos',
      value: String(resumo.quantidadeFornecedores),
      sub: resumo.topFornecedor
        ? `Líder: ${resumo.topFornecedor.fantasia || resumo.topFornecedor.nome} (${formatPercent(resumo.topFornecedor.participacaoPct)})`
        : 'Nenhum fornecedor carregado',
      accent: 'border-violet-500/30 bg-violet-500/10 text-violet-400',
      badge: 'Top Emitentes',
    },
  ];

  for (const card of cards) {
    const article = el(
      'article',
      'rounded-xl border border-slate-800 bg-slate-900/80 p-5 shadow-sm transition hover:border-slate-700'
    );

    const topRow = el('div', 'flex items-center justify-between gap-2');
    topRow.appendChild(el('span', 'text-xs font-medium uppercase tracking-wider text-slate-400', card.label));
    topRow.appendChild(
      el('span', `rounded-full border px-2 py-0.5 text-[11px] font-semibold ${card.accent}`, card.badge)
    );

    const valueEl = el('p', 'mt-3 text-2xl font-bold tracking-tight text-white', card.value);
    const subEl = el('p', 'mt-1.5 truncate text-xs text-slate-400', card.sub);
    subEl.title = card.sub;

    article.append(topRow, valueEl, subEl);
    container.appendChild(article);
  }
}

/**
 * Renderiza o banner de status do ultimo lote processado (Secao 6).
 */
export function renderBatchStatus(container, report) {
  if (!container) return;
  container.replaceChildren();

  if (!report) {
    container.classList.add('hidden');
    return;
  }

  container.classList.remove('hidden');

  const hasIssues = (report.arquivosInvalidos?.length || 0) > 0;
  const wrapperClass = hasIssues
    ? 'rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 text-sm text-amber-100'
    : 'rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-4 text-sm text-emerald-100';

  const wrapper = el('div', wrapperClass);
  const header = el('div', 'flex flex-wrap items-center justify-between gap-2');

  const left = el('div', 'flex items-center gap-2 font-medium');
  const dot = el(
    'span',
    `inline-block h-2.5 w-2.5 rounded-full ${hasIssues ? 'bg-amber-400' : 'bg-emerald-400'}`
  );
  left.append(dot, el('span', '', report.resumoTexto));
  header.appendChild(left);

  wrapper.appendChild(header);

  if (hasIssues) {
    const details = el('details', 'mt-2.5 text-xs text-amber-200/90');
    const summary = el(
      'summary',
      'cursor-pointer font-medium hover:text-white select-none',
      `Ver detalhes dos ${report.arquivosInvalidos.length} arquivo(s) inválido(s)`
    );
    const list = el('ul', 'mt-2 space-y-1 border-t border-amber-500/20 pt-2');

    for (const inv of report.arquivosInvalidos) {
      const li = el('li', 'flex flex-wrap gap-1.5');
      li.appendChild(el('strong', 'font-mono text-amber-200', inv.nome));
      li.appendChild(el('span', 'text-amber-200/80', `— ${inv.motivo}`));
      list.appendChild(li);
    }

    details.append(summary, list);
    wrapper.appendChild(details);
  }

  container.appendChild(wrapper);
}
