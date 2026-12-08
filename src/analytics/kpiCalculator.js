/**
 * Calculo de KPIs globais, evolucao mensal, ranking de fornecedores
 * e composicao tributaria sobre lotes de NF-e (Number puro, datas YYYY-MM-DD).
 */

function round2(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

/**
 * Calcula KPIs globais, evolucao mensal, ranking de fornecedores e composicao tributaria.
 * @param {Array<object>} nfes
 */
export function calculateKpis(nfes) {
  const list = Array.isArray(nfes) ? nfes : [];

  let totalCompras = 0;
  let totalProdutos = 0;
  let totalDescontos = 0;
  let totalFrete = 0;
  let totalImpostosDestacados = 0;
  let totalItens = 0;
  let notasComAvisos = 0;

  let vICMS = 0;
  let vST = 0;
  let vIPI = 0;
  let vPIS = 0;
  let vCOFINS = 0;

  const monthlyMap = new Map();
  const supplierMap = new Map();

  for (const nfe of list) {
    const t = nfe.totais || {};
    const vNF = Number(t.vNF || 0);
    const vProd = Number(t.vProd || 0);
    const vDesc = Number(t.vDesc || 0);
    const vFrt = Number(t.vFrete || 0);
    const icms = Number(t.vICMS || 0);
    const st = Number(t.vST || 0);
    const ipi = Number(t.vIPI || 0);
    const pis = Number(t.vPIS || 0);
    const cofins = Number(t.vCOFINS || 0);
    const imp =
      t.totalImpostosDestacados !== undefined
        ? Number(t.totalImpostosDestacados)
        : round2(icms + st + ipi + pis + cofins);

    totalCompras += vNF;
    totalProdutos += vProd;
    totalDescontos += vDesc;
    totalFrete += vFrt;
    totalImpostosDestacados += imp;
    totalItens += Array.isArray(nfe.itens) ? nfe.itens.length : 0;
    if (Array.isArray(nfe.avisos) && nfe.avisos.length > 0) {
      notasComAvisos += 1;
    }

    vICMS += icms;
    vST += st;
    vIPI += ipi;
    vPIS += pis;
    vCOFINS += cofins;

    // Evolucao mensal (YYYY-MM)
    const mes = typeof nfe.dataEmissao === 'string' ? nfe.dataEmissao.slice(0, 7) : 'Desconhecido';
    if (!monthlyMap.has(mes)) {
      monthlyMap.set(mes, {
        mes,
        totalNF: 0,
        totalProdutos: 0,
        totalImpostos: 0,
        quantidadeNotas: 0,
      });
    }
    const m = monthlyMap.get(mes);
    m.totalNF += vNF;
    m.totalProdutos += vProd;
    m.totalImpostos += imp;
    m.quantidadeNotas += 1;

    // Ranking de fornecedores
    const emit = nfe.emitente || {};
    const supplierKey = emit.documento || emit.nome || 'DESCONHECIDO';
    if (!supplierMap.has(supplierKey)) {
      supplierMap.set(supplierKey, {
        documento: emit.documento || '',
        nome: emit.nome || 'Fornecedor não identificado',
        fantasia: emit.fantasia || null,
        uf: emit.uf || '',
        quantidadeNotas: 0,
        totalNF: 0,
        totalImpostos: 0,
      });
    }
    const s = supplierMap.get(supplierKey);
    s.quantidadeNotas += 1;
    s.totalNF += vNF;
    s.totalImpostos += imp;
  }

  const quantidadeNotas = list.length;
  totalCompras = round2(totalCompras);
  totalProdutos = round2(totalProdutos);
  totalDescontos = round2(totalDescontos);
  totalFrete = round2(totalFrete);
  totalImpostosDestacados = round2(totalImpostosDestacados);

  const ticketMedio = quantidadeNotas > 0 ? round2(totalCompras / quantidadeNotas) : 0;
  const cargaTributariaPct =
    totalCompras > 0 ? round2((totalImpostosDestacados / totalCompras) * 100) : 0;

  const evolucaoMensal = Array.from(monthlyMap.values())
    .sort((a, b) => a.mes.localeCompare(b.mes))
    .map((m) => ({
      mes: m.mes,
      totalNF: round2(m.totalNF),
      totalProdutos: round2(m.totalProdutos),
      totalImpostos: round2(m.totalImpostos),
      quantidadeNotas: m.quantidadeNotas,
    }));

  const rankingFornecedores = Array.from(supplierMap.values())
    .sort((a, b) => b.totalNF - a.totalNF || a.nome.localeCompare(b.nome))
    .map((s) => ({
      ...s,
      totalNF: round2(s.totalNF),
      totalImpostos: round2(s.totalImpostos),
      participacaoPct: totalCompras > 0 ? round2((s.totalNF / totalCompras) * 100) : 0,
    }));

  const composicaoTributaria = {
    vICMS: round2(vICMS),
    vST: round2(vST),
    vIPI: round2(vIPI),
    vPIS: round2(vPIS),
    vCOFINS: round2(vCOFINS),
    total: totalImpostosDestacados,
  };

  return {
    resumo: {
      quantidadeNotas,
      quantidadeFornecedores: rankingFornecedores.length,
      totalItens,
      notasComAvisos,
      totalCompras,
      totalProdutos,
      totalDescontos,
      totalFrete,
      ticketMedio,
      totalImpostosDestacados,
      cargaTributariaPct,
      topFornecedor: rankingFornecedores[0] || null,
    },
    evolucaoMensal,
    rankingFornecedores,
    composicaoTributaria,
  };
}
