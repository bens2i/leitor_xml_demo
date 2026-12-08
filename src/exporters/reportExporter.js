/**
 * Exportacao consolidada de relatorios em .xlsx (4 abas fixas via SheetJS)
 * e .csv (UTF-8 com BOM), conforme Secao 4.3 do GEMINI.md.
 */

export const XLSX_SHEET_NAMES = Object.freeze([
  'Notas',
  'Itens',
  'Radar_Precos',
  'Vencimentos',
]);

export const RADAR_COLUMNS = Object.freeze([
  'chave_produto',
  'descricao',
  'fornecedor',
  'unidade',
  'ocorrencias',
  'menor_preco',
  'maior_preco',
  'primeiro_preco',
  'ultimo_preco',
  'variacao_pct',
  'alerta_unidade_divergente',
]);

export const VENCIMENTOS_COLUMNS = Object.freeze([
  'data_vencimento',
  'numero_nf',
  'fornecedor',
  'parcela',
  'valor',
  'tipo_origem',
]);

export const NOTAS_COLUMNS = Object.freeze([
  'chave',
  'numero',
  'serie',
  'data_emissao',
  'fornecedor_documento',
  'fornecedor_nome',
  'fornecedor_uf',
  'natureza_operacao',
  'v_prod',
  'v_nf',
  'v_desc',
  'v_frete',
  'v_icms',
  'v_st',
  'v_ipi',
  'v_pis',
  'v_cofins',
  'total_impostos_destacados',
  'qtd_itens',
  'avisos',
  'arquivo_origem',
]);

export const ITENS_COLUMNS = Object.freeze([
  'numero_nf',
  'data_emissao',
  'fornecedor',
  'n_item',
  'c_prod',
  'c_ean',
  'descricao',
  'ncm',
  'cfop',
  'unidade',
  'quantidade',
  'valor_unitario',
  'valor_total',
]);

/**
 * Monta os 4 conjuntos tabulares conforme os contratos da Secao 4.3.
 */
export function buildExportDatasets({ nfes = [], radar = [], schedule = { lancamentos: [] } }) {
  const notasRows = nfes.map((nfe) => ({
    chave: nfe.chave,
    numero: nfe.numero,
    serie: nfe.serie,
    data_emissao: nfe.dataEmissao,
    fornecedor_documento: nfe.emitente?.documento || '',
    fornecedor_nome: nfe.emitente?.nome || '',
    fornecedor_uf: nfe.emitente?.uf || '',
    natureza_operacao: nfe.naturezaOperacao || '',
    v_prod: nfe.totais?.vProd ?? 0,
    v_nf: nfe.totais?.vNF ?? 0,
    v_desc: nfe.totais?.vDesc ?? 0,
    v_frete: nfe.totais?.vFrete ?? 0,
    v_icms: nfe.totais?.vICMS ?? 0,
    v_st: nfe.totais?.vST ?? 0,
    v_ipi: nfe.totais?.vIPI ?? 0,
    v_pis: nfe.totais?.vPIS ?? 0,
    v_cofins: nfe.totais?.vCOFINS ?? 0,
    total_impostos_destacados: nfe.totais?.totalImpostosDestacados ?? 0,
    qtd_itens: Array.isArray(nfe.itens) ? nfe.itens.length : 0,
    avisos: Array.isArray(nfe.avisos) ? nfe.avisos.join(' | ') : '',
    arquivo_origem: nfe.arquivoOrigem || '',
  }));

  const itensRows = [];
  for (const nfe of nfes) {
    const fornecedor = nfe.emitente?.fantasia || nfe.emitente?.nome || '';
    for (const item of nfe.itens || []) {
      itensRows.push({
        numero_nf: nfe.numero,
        data_emissao: nfe.dataEmissao,
        fornecedor,
        n_item: item.nItem,
        c_prod: item.cProd,
        c_ean: item.cEAN,
        descricao: item.xProd,
        ncm: item.ncm,
        cfop: item.cfop,
        unidade: item.uCom,
        quantidade: item.qCom,
        valor_unitario: item.vUnCom,
        valor_total: item.vProd,
      });
    }
  }

  const radarRows = radar.map((item) => ({
    chave_produto: item.chaveProduto,
    descricao: item.descricao,
    fornecedor: item.fornecedor,
    unidade: item.unidade,
    ocorrencias: item.ocorrencias,
    menor_preco: item.menorPreco,
    maior_preco: item.maiorPreco,
    primeiro_preco: item.primeiroPreco,
    ultimo_preco: item.ultimoPreco,
    variacao_pct: item.variacaoPct,
    alerta_unidade_divergente: item.alertaUnidadeDivergente ? 'SIM' : 'NAO',
  }));

  const lancamentos = Array.isArray(schedule?.lancamentos) ? schedule.lancamentos : [];
  const vencimentosRows = lancamentos.map((l) => ({
    data_vencimento: l.dataVencimento,
    numero_nf: l.numeroNf,
    fornecedor: l.fornecedor,
    parcela: l.parcela,
    valor: l.valor,
    tipo_origem: l.tipoOrigem,
  }));

  return {
    Notas: { headers: NOTAS_COLUMNS, rows: notasRows },
    Itens: { headers: ITENS_COLUMNS, rows: itensRows },
    Radar_Precos: { headers: RADAR_COLUMNS, rows: radarRows },
    Vencimentos: { headers: VENCIMENTOS_COLUMNS, rows: vencimentosRows },
  };
}

function escapeCsvCell(value, delimiter = ';') {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (
    str.includes(delimiter) ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r')
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Gera conteudo CSV UTF-8 com BOM (\uFEFF).
 */
export function buildCsvContent(headers, rows, delimiter = ';') {
  const headerLine = headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter);
  const dataLines = rows.map((row) =>
    headers.map((h) => escapeCsvCell(row[h], delimiter)).join(delimiter)
  );
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

function triggerBrowserDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function todayStamp() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Exporta a planilha completa .xlsx com as 4 abas fixas via SheetJS.
 */
export function exportToXlsx(data, options = {}) {
  const xlsxLib = options.xlsxLib || globalThis.XLSX;
  if (!xlsxLib || !xlsxLib.utils) {
    throw new Error('Biblioteca SheetJS (XLSX) não carregada.');
  }

  const datasets = buildExportDatasets(data);
  const workbook = xlsxLib.utils.book_new();

  for (const sheetName of XLSX_SHEET_NAMES) {
    const { headers, rows } = datasets[sheetName];
    const worksheet = xlsxLib.utils.json_to_sheet(rows, { header: [...headers] });
    xlsxLib.utils.book_append_sheet(workbook, worksheet, sheetName);
  }

  const fileName = options.fileName || `analise_nfe_${todayStamp()}.xlsx`;
  if (typeof xlsxLib.writeFile === 'function') {
    xlsxLib.writeFile(workbook, fileName);
  }
  return { fileName, workbook, datasets };
}

/**
 * Exporta um dos 4 datasets (Notas, Itens, Radar_Precos ou Vencimentos) em CSV UTF-8 com BOM.
 */
export function exportDatasetToCsv(datasetName, data, options = {}) {
  const datasets = buildExportDatasets(data);
  const selectedName = datasets[datasetName] ? datasetName : 'Notas';
  const { headers, rows } = datasets[selectedName];
  const csvContent = buildCsvContent(headers, rows, options.delimiter || ';');
  const fileName =
    options.fileName || `nfe_${selectedName.toLowerCase()}_${todayStamp()}.csv`;

  if (typeof document !== 'undefined' && typeof Blob !== 'undefined') {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerBrowserDownload(blob, fileName);
  }

  return { fileName, csvContent };
}
