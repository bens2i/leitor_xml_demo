/**
 * Radar de Variacao de Precos (Secao 5.2 do GEMINI.md).
 * Agrupa itens por EAN (8-14 digitos) ou FORN:<doc>|PROD:<cProd>,
 * filtra ocorrencias >= 2, calcula variacao percentual cronologica
 * e sinaliza divergencia de unidade (uCom).
 */

function round2(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

function compareNoteNumber(a, b) {
  const numA = Number(a);
  const numB = Number(b);
  if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
    return numA - numB;
  }
  return String(a ?? '').localeCompare(String(b ?? ''));
}

/**
 * Monta a chave deterministica de agrupamento do produto conforme Secao 5.2.
 * @param {object} item
 * @param {object} emitente
 * @returns {string}
 */
export function buildProductKey(item, emitente) {
  const rawEan = String(item?.cEAN ?? '').trim();
  const isValidEan =
    rawEan.length > 0 &&
    rawEan.toUpperCase() !== 'SEM GTIN' &&
    /^\d{8,14}$/.test(rawEan);

  if (isValidEan) {
    return `EAN:${rawEan}`;
  }

  const doc = String(emitente?.documento ?? '').replace(/\D/g, '');
  const cProd = String(item?.cProd ?? '').trim().toUpperCase();
  return `FORN:${doc}|PROD:${cProd}`;
}

/**
 * Calcula o Radar de Variacao de Precos sobre um conjunto de NF-es.
 * @param {Array<object>} nfes
 * @returns {Array<object>}
 */
export function calculatePriceRadar(nfes) {
  const list = Array.isArray(nfes) ? nfes : [];
  const groups = new Map();

  for (const nfe of list) {
    const emit = nfe.emitente || {};
    const itens = Array.isArray(nfe.itens) ? nfe.itens : [];

    for (const item of itens) {
      const chaveProduto = buildProductKey(item, emit);
      if (!groups.has(chaveProduto)) {
        groups.set(chaveProduto, []);
      }

      groups.get(chaveProduto).push({
        dataEmissao: nfe.dataEmissao || '',
        numeroNota: nfe.numero || '',
        chaveNota: nfe.chave || '',
        nItem: item.nItem || 0,
        descricao: item.xProd || '',
        fornecedor: emit.fantasia || emit.nome || 'Fornecedor não identificado',
        fornecedorRazao: emit.nome || 'Fornecedor não identificado',
        fornecedorDocumento: emit.documento || '',
        uCom: String(item.uCom || '').trim().toUpperCase(),
        qCom: Number(item.qCom || 0),
        vUnCom: Number(item.vUnCom || 0),
        vProd: Number(item.vProd || 0),
      });
    }
  }

  const results = [];

  for (const [chaveProduto, entries] of groups.entries()) {
    if (entries.length < 2) continue;

    // Ordenacao cronologica obrigatoria: dataEmissao e depois numero (Secao 5.2)
    entries.sort((a, b) => {
      const dateCmp = String(a.dataEmissao).localeCompare(String(b.dataEmissao));
      if (dateCmp !== 0) return dateCmp;
      const numCmp = compareNoteNumber(a.numeroNota, b.numeroNota);
      if (numCmp !== 0) return numCmp;
      return (a.nItem || 0) - (b.nItem || 0);
    });

    const primeiro = entries[0];
    const ultimo = entries[entries.length - 1];
    const precos = entries.map((e) => e.vUnCom);
    const menorPreco = round2(Math.min(...precos));
    const maiorPreco = round2(Math.max(...precos));
    const primeiroPreco = round2(primeiro.vUnCom);
    const ultimoPreco = round2(ultimo.vUnCom);

    const variacaoPct =
      primeiroPreco > 0
        ? round2(((ultimoPreco - primeiroPreco) / primeiroPreco) * 100)
        : 0;

    const unidadesSet = new Set(entries.map((e) => e.uCom).filter(Boolean));
    const unidades = Array.from(unidadesSet);
    const alertaUnidadeDivergente = unidades.length > 1;
    const unidade = unidades.join(' / ');

    const fornecedoresSet = new Set(entries.map((e) => e.fornecedor));
    const fornecedores = Array.from(fornecedoresSet);
    const fornecedor = fornecedores.length === 1 ? fornecedores[0] : fornecedores.join(', ');

    results.push({
      chaveProduto,
      descricao: ultimo.descricao || primeiro.descricao,
      fornecedor,
      fornecedores,
      unidade,
      unidades,
      ocorrencias: entries.length,
      menorPreco,
      maiorPreco,
      primeiroPreco,
      ultimoPreco,
      variacaoPct,
      alertaUnidadeDivergente,
      historico: entries.map((e) => ({
        dataEmissao: e.dataEmissao,
        numeroNota: e.numeroNota,
        chaveNota: e.chaveNota,
        fornecedor: e.fornecedor,
        uCom: e.uCom,
        qCom: e.qCom,
        vUnCom: round2(e.vUnCom),
        vProd: round2(e.vProd),
      })),
    });
  }

  // Ordena por maior variacao percentual decrescente (altas criticas no topo)
  results.sort((a, b) => {
    if (b.variacaoPct !== a.variacaoPct) return b.variacaoPct - a.variacaoPct;
    if (b.ocorrencias !== a.ocorrencias) return b.ocorrencias - a.ocorrencias;
    return a.descricao.localeCompare(b.descricao);
  });

  return results;
}
