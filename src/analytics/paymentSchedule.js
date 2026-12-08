/**
 * Agenda de Vencimentos (Secao 5.3 do GEMINI.md).
 * Consolida duplicatas (cobr/dup) como DUPLICATA e notas sem duplicatas
 * pelos registros de pagamentos (pag/detPag na dataEmissao) como PAGAMENTO_SEM_DUPLICATA.
 */

export const ORIGEM_DUPLICATA = 'DUPLICATA';
export const ORIGEM_PAGAMENTO_SEM_DUPLICATA = 'PAGAMENTO_SEM_DUPLICATA';

function round2(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

/**
 * Gera a agenda consolidada de vencimentos a partir das NF-es.
 * @param {Array<object>} nfes
 */
export function buildPaymentSchedule(nfes) {
  const list = Array.isArray(nfes) ? nfes : [];
  const lancamentos = [];

  for (const nfe of list) {
    const emit = nfe.emitente || {};
    const fornecedor = emit.fantasia || emit.nome || 'Fornecedor não identificado';
    const fornecedorRazao = emit.nome || 'Fornecedor não identificado';
    const duplicatas = Array.isArray(nfe.duplicatas) ? nfe.duplicatas : [];
    const pagamentos = Array.isArray(nfe.pagamentos) ? nfe.pagamentos : [];

    if (duplicatas.length > 0) {
      const meioRef =
        pagamentos.length > 0
          ? pagamentos.map((p) => p.descricaoPagamento).filter(Boolean).join(', ')
          : 'Boleto / Fatura';

      duplicatas.forEach((dup, idx) => {
        lancamentos.push({
          dataVencimento: dup.dVenc || nfe.dataEmissao || '',
          numeroNf: nfe.numero || '',
          chaveNf: nfe.chave || '',
          fornecedor,
          fornecedorRazao,
          parcela: dup.nDup || String(idx + 1).padStart(3, '0'),
          valor: round2(dup.vDup),
          tipoOrigem: ORIGEM_DUPLICATA,
          meioPagamento: meioRef,
        });
      });
    } else if (pagamentos.length > 0) {
      pagamentos.forEach((pag, idx) => {
        const desc = pag.descricaoPagamento || 'Outros';
        const parcelaLabel =
          pagamentos.length > 1 ? `${desc} (${idx + 1}/${pagamentos.length})` : desc;
        lancamentos.push({
          dataVencimento: nfe.dataEmissao || '',
          numeroNf: nfe.numero || '',
          chaveNf: nfe.chave || '',
          fornecedor,
          fornecedorRazao,
          parcela: parcelaLabel,
          valor: round2(pag.vPag),
          tipoOrigem: ORIGEM_PAGAMENTO_SEM_DUPLICATA,
          meioPagamento: desc,
        });
      });
    } else {
      // Fallback para que nenhuma nota sem dup e sem detPag desapareca da visao financeira
      lancamentos.push({
        dataVencimento: nfe.dataEmissao || '',
        numeroNf: nfe.numero || '',
        chaveNf: nfe.chave || '',
        fornecedor,
        fornecedorRazao,
        parcela: 'À vista',
        valor: round2(nfe.totais?.vNF || 0),
        tipoOrigem: ORIGEM_PAGAMENTO_SEM_DUPLICATA,
        meioPagamento: 'Não informado',
      });
    }
  }

  // Ordenacao cronologica
  lancamentos.sort((a, b) => {
    const dateCmp = String(a.dataVencimento).localeCompare(String(b.dataVencimento));
    if (dateCmp !== 0) return dateCmp;
    const nfCmp = String(a.numeroNf).localeCompare(String(b.numeroNf), undefined, { numeric: true });
    if (nfCmp !== 0) return nfCmp;
    return String(a.parcela).localeCompare(String(b.parcela));
  });

  const dateMap = new Map();
  const monthMap = new Map();

  let geral = 0;
  let totalDuplicatas = 0;
  let totalPagamentosSemDuplicata = 0;
  let quantidadeDuplicatas = 0;
  let quantidadePagamentosSemDuplicata = 0;

  for (const item of lancamentos) {
    const val = item.valor;
    const isDup = item.tipoOrigem === ORIGEM_DUPLICATA;
    geral += val;

    if (isDup) {
      totalDuplicatas += val;
      quantidadeDuplicatas += 1;
    } else {
      totalPagamentosSemDuplicata += val;
      quantidadePagamentosSemDuplicata += 1;
    }

    const dataKey = item.dataVencimento || 'Sem data';
    if (!dateMap.has(dataKey)) {
      dateMap.set(dataKey, {
        data: dataKey,
        total: 0,
        duplicatas: 0,
        pagamentosSemDuplicata: 0,
        quantidade: 0,
      });
    }
    const dEntry = dateMap.get(dataKey);
    dEntry.total += val;
    dEntry.quantidade += 1;
    if (isDup) dEntry.duplicatas += val;
    else dEntry.pagamentosSemDuplicata += val;

    const monthKey = dataKey.length >= 7 ? dataKey.slice(0, 7) : 'Sem data';
    if (!monthMap.has(monthKey)) {
      monthMap.set(monthKey, {
        mes: monthKey,
        total: 0,
        duplicatas: 0,
        pagamentosSemDuplicata: 0,
        quantidade: 0,
      });
    }
    const mEntry = monthMap.get(monthKey);
    mEntry.total += val;
    mEntry.quantidade += 1;
    if (isDup) mEntry.duplicatas += val;
    else mEntry.pagamentosSemDuplicata += val;
  }

  const porData = Array.from(dateMap.values())
    .sort((a, b) => a.data.localeCompare(b.data))
    .map((d) => ({
      ...d,
      total: round2(d.total),
      duplicatas: round2(d.duplicatas),
      pagamentosSemDuplicata: round2(d.pagamentosSemDuplicata),
    }));

  const porMes = Array.from(monthMap.values())
    .sort((a, b) => a.mes.localeCompare(b.mes))
    .map((m) => ({
      ...m,
      total: round2(m.total),
      duplicatas: round2(m.duplicatas),
      pagamentosSemDuplicata: round2(m.pagamentosSemDuplicata),
    }));

  return {
    lancamentos,
    porData,
    porMes,
    totais: {
      geral: round2(geral),
      totalDuplicatas: round2(totalDuplicatas),
      totalPagamentosSemDuplicata: round2(totalPagamentosSemDuplicata),
      quantidadeLancamentos: lancamentos.length,
      quantidadeDuplicatas,
      quantidadePagamentosSemDuplicata,
    },
  };
}
