/**
 * Parser deterministico de XML de NF-e (padrao SEFAZ 4.00).
 * Suporta <nfeProc><NFe><infNFe> e <NFe><infNFe> ignorando namespaces.
 */

export const EVENT_ROOT_TAGS = new Set([
  'procEventoNFe',
  'evento',
  'resEvento',
  'inutNFe',
  'procInutNFe',
]);

const NFSE_ROOT_TAGS = new Set([
  'NFSe',
  'Nfse',
  'CompNfse',
  'ListaNfse',
  'ConsultarNfseResposta',
  'ConsultarNfseRpsResposta',
  'ConsultarNfseServicoPrestadoResposta',
  'ConsultarNfseServicoTomadoResposta',
  'EnviarLoteRpsResposta',
  'GerarNfseResposta',
  'Rps',
]);

export const PAYMENT_METHOD_MAP = Object.freeze({
  '01': 'Dinheiro',
  '02': 'Cheque',
  '03': 'Cartão de Crédito',
  '04': 'Cartão de Débito',
  '05': 'Crédito Loja',
  '10': 'Vale Alimentação',
  '11': 'Vale Refeição',
  '15': 'Boleto Bancário',
  '16': 'Depósito Bancário',
  '17': 'PIX',
  '18': 'Transferência Bancária',
  '90': 'Sem Pagamento',
  '99': 'Outros',
});

/**
 * Retorna a descricao oficial do meio de pagamento (tPag SEFAZ).
 * @param {string} code
 * @returns {string}
 */
export function getPaymentMethodLabel(code) {
  const normalized = String(code ?? '').trim().padStart(2, '0');
  return PAYMENT_METHOD_MAP[normalized] || 'Outros';
}

function getElements(parent, tagName) {
  if (!parent) return [];
  const byNs = parent.getElementsByTagNameNS('*', tagName);
  if (byNs && byNs.length > 0) return Array.from(byNs);
  return Array.from(parent.getElementsByTagName(tagName));
}

function getFirstElement(parent, tagName) {
  const list = getElements(parent, tagName);
  return list.length > 0 ? list[0] : null;
}

function getTagText(parent, tagName) {
  const el = getFirstElement(parent, tagName);
  return el && typeof el.textContent === 'string' ? el.textContent.trim() : '';
}

function parseNumber(value) {
  if (value === null || value === undefined || value === '') return 0;
  const normalized = String(value).trim().replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeDate(rawDate) {
  if (!rawDate) return '';
  const str = String(rawDate).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900) return '';
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function extractDigits(value) {
  return String(value ?? '').replace(/\D/g, '');
}

function extractChaveAcesso(doc, infNFeEl) {
  const idAttr = infNFeEl.getAttribute('Id') || infNFeEl.getAttribute('id') || '';
  const cleanedFromId = extractDigits(idAttr.replace(/^NFe/i, ''));
  if (cleanedFromId.length === 44) {
    return cleanedFromId;
  }

  const protNFeEl = getFirstElement(doc, 'protNFe');
  const chNFe = getTagText(protNFeEl, 'chNFe');
  const cleanedFromProt = extractDigits(chNFe);
  if (cleanedFromProt.length === 44) {
    return cleanedFromProt;
  }

  return cleanedFromId || cleanedFromProt || '';
}

function hasParserError(doc) {
  if (!doc || !doc.documentElement) return true;
  if (doc.documentElement.localName === 'parsererror' || doc.documentElement.nodeName === 'parsererror') {
    return true;
  }
  const errByNs = doc.getElementsByTagNameNS('*', 'parsererror');
  if (errByNs && errByNs.length > 0) return true;
  const errByTag = doc.getElementsByTagName('parsererror');
  return Boolean(errByTag && errByTag.length > 0);
}

/**
 * Faz o parse deterministico de uma string XML de NF-e (SEFAZ 4.00).
 * @param {string} xmlString
 * @param {string} [arquivoOrigem='']
 * @returns {{ status: 'OK', nfe: object } | { status: 'EVENT', rootTag: string, arquivoOrigem: string } | { status: 'INVALID', reason: string, arquivoOrigem: string }}
 */
export function parseNFeXml(xmlString, arquivoOrigem = '') {
  if (typeof xmlString !== 'string' || xmlString.trim().length === 0) {
    return {
      status: 'INVALID',
      reason: 'Conteúdo XML vazio ou inválido.',
      arquivoOrigem,
    };
  }

  const sanitizedXml = xmlString.replace(/^\uFEFF/, '').trim();
  const parser = new DOMParser();
  let doc;

  try {
    doc = parser.parseFromString(sanitizedXml, 'application/xml');
  } catch (err) {
    return {
      status: 'INVALID',
      reason: `Erro ao interpretar XML: ${err?.message || 'formato inválido'}.`,
      arquivoOrigem,
    };
  }

  if (hasParserError(doc)) {
    return {
      status: 'INVALID',
      reason: 'XML malformado ou corrompido.',
      arquivoOrigem,
    };
  }

  const rootTag = doc.documentElement.localName || doc.documentElement.nodeName;
  if (EVENT_ROOT_TAGS.has(rootTag)) {
    return {
      status: 'EVENT',
      rootTag,
      arquivoOrigem,
    };
  }

  const infNFeEl = getFirstElement(doc, 'infNFe');
  if (!infNFeEl) {
    const isNfse =
      NFSE_ROOT_TAGS.has(rootTag) ||
      Boolean(getFirstElement(doc, 'InfNfse') || getFirstElement(doc, 'infNFSe') || getFirstElement(doc, 'CompNfse'));

    if (isNfse) {
      return {
        status: 'INVALID',
        reason: 'XML de NFS-e (serviços) não suportado. Aceita apenas NF-e de produtos/mercadorias (SEFAZ 4.00).',
        arquivoOrigem,
      };
    }

    return {
      status: 'INVALID',
      reason: `XML não corresponde a uma NF-e de produtos válida (tag <infNFe> ausente; raiz <${rootTag}>). Aceita apenas NF-e de mercadorias (SEFAZ 4.00), não NFS-e de serviços.`,
      arquivoOrigem,
    };
  }

  // Identificacao (ide)
  const ideEl = getFirstElement(infNFeEl, 'ide');
  const numero = getTagText(ideEl, 'nNF');
  const serie = getTagText(ideEl, 'serie');
  const rawDate = getTagText(ideEl, 'dhEmi') || getTagText(ideEl, 'dEmi');
  const dataEmissao = normalizeDate(rawDate);
  const naturezaOperacao = getTagText(ideEl, 'natOp');

  // Chave de acesso
  const chave = extractChaveAcesso(doc, infNFeEl);

  // Emitente (emit)
  const emitEl = getFirstElement(infNFeEl, 'emit');
  const documento = extractDigits(getTagText(emitEl, 'CNPJ') || getTagText(emitEl, 'CPF'));
  const nome = getTagText(emitEl, 'xNome');
  const fantasiaRaw = getTagText(emitEl, 'xFant');
  const fantasia = fantasiaRaw ? fantasiaRaw : null;
  const enderEmitEl = getFirstElement(emitEl, 'enderEmit');
  const uf = getTagText(enderEmitEl, 'UF').toUpperCase();

  // Validacao de campos obrigatorios (Secao 6)
  const missingFields = [];
  if (!chave || chave.length !== 44) missingFields.push('chave (44 dígitos)');
  if (!numero) missingFields.push('numero (nNF)');
  if (!dataEmissao) missingFields.push('dataEmissao (dhEmi/dEmi)');
  if (!nome) missingFields.push('emitente.nome (xNome)');

  if (missingFields.length > 0) {
    return {
      status: 'INVALID',
      reason: `Campos obrigatórios ausentes ou inválidos: ${missingFields.join(', ')}.`,
      arquivoOrigem,
    };
  }

  // Itens (det)
  const detElements = getElements(infNFeEl, 'det');
  const itens = detElements.map((detEl, index) => {
    const prodEl = getFirstElement(detEl, 'prod');
    const nItemAttr = Number.parseInt(detEl.getAttribute('nItem') || '', 10);
    const nItem = Number.isFinite(nItemAttr) && nItemAttr > 0 ? nItemAttr : index + 1;

    return {
      nItem,
      cProd: getTagText(prodEl, 'cProd'),
      cEAN: getTagText(prodEl, 'cEAN'),
      xProd: getTagText(prodEl, 'xProd'),
      ncm: getTagText(prodEl, 'NCM'),
      cfop: getTagText(prodEl, 'CFOP'),
      uCom: getTagText(prodEl, 'uCom').toUpperCase(),
      qCom: parseNumber(getTagText(prodEl, 'qCom')),
      vUnCom: parseNumber(getTagText(prodEl, 'vUnCom')),
      vProd: parseNumber(getTagText(prodEl, 'vProd')),
    };
  });

  // Totais (total/ICMSTot)
  const totalEl = getFirstElement(infNFeEl, 'total');
  const icmsTotEl = getFirstElement(totalEl, 'ICMSTot');

  const vProd = parseNumber(getTagText(icmsTotEl, 'vProd'));
  const vNF = parseNumber(getTagText(icmsTotEl, 'vNF'));
  const vDesc = parseNumber(getTagText(icmsTotEl, 'vDesc'));
  const vFrete = parseNumber(getTagText(icmsTotEl, 'vFrete'));
  const vICMS = parseNumber(getTagText(icmsTotEl, 'vICMS'));
  const vST = parseNumber(getTagText(icmsTotEl, 'vST'));
  const vIPI = parseNumber(getTagText(icmsTotEl, 'vIPI'));
  const vPIS = parseNumber(getTagText(icmsTotEl, 'vPIS'));
  const vCOFINS = parseNumber(getTagText(icmsTotEl, 'vCOFINS'));
  const vTotTribRaw = getTagText(icmsTotEl, 'vTotTrib');
  const totalImpostosDestacados = round2(vICMS + vST + vIPI + vPIS + vCOFINS);

  const totais = {
    vProd,
    vNF,
    vDesc,
    vFrete,
    vICMS,
    vST,
    vIPI,
    vPIS,
    vCOFINS,
    ...(vTotTribRaw !== '' ? { vTotTrib: parseNumber(vTotTribRaw) } : {}),
    totalImpostosDestacados,
  };

  // Cobranca (cobr/dup)
  const cobrEl = getFirstElement(infNFeEl, 'cobr');
  const dupElements = getElements(cobrEl, 'dup');
  const duplicatas = dupElements.map((dupEl) => ({
    nDup: getTagText(dupEl, 'nDup'),
    dVenc: normalizeDate(getTagText(dupEl, 'dVenc')),
    vDup: parseNumber(getTagText(dupEl, 'vDup')),
  }));

  // Pagamento (pag/detPag)
  const pagEl = getFirstElement(infNFeEl, 'pag');
  const detPagElements = getElements(pagEl, 'detPag');
  const pagamentos = [];

  if (detPagElements.length > 0) {
    for (const detPagEl of detPagElements) {
      const tPagRaw = getTagText(detPagEl, 'tPag');
      const tPag = tPagRaw ? tPagRaw.padStart(2, '0') : '99';
      pagamentos.push({
        tPag,
        descricaoPagamento: getPaymentMethodLabel(tPag),
        vPag: parseNumber(getTagText(detPagEl, 'vPag')),
      });
    }
  } else if (pagEl) {
    const tPagRaw = getTagText(pagEl, 'tPag');
    if (tPagRaw) {
      const tPag = tPagRaw.padStart(2, '0');
      pagamentos.push({
        tPag,
        descricaoPagamento: getPaymentMethodLabel(tPag),
        vPag: parseNumber(getTagText(pagEl, 'vPag')),
      });
    }
  }

  // Conferencia matematica da nota (Secao 6)
  const avisos = [];
  const somaItensVProd = round2(itens.reduce((acc, item) => acc + item.vProd, 0));
  const diff = round2(Math.abs(somaItensVProd - totais.vProd));
  if (diff > 0.05) {
    avisos.push(
      `Divergência matemática: soma dos itens (${somaItensVProd.toFixed(2)}) difere de totais.vProd (${totais.vProd.toFixed(2)}) em ${diff.toFixed(2)}.`
    );
  }

  return {
    status: 'OK',
    nfe: {
      chave,
      numero,
      serie,
      dataEmissao,
      naturezaOperacao,
      emitente: {
        documento,
        nome,
        fantasia,
        uf,
      },
      totais,
      itens,
      duplicatas,
      pagamentos,
      avisos,
      arquivoOrigem,
    },
  };
}
