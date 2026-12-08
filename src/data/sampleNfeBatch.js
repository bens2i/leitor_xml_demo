/**
 * Gerador em memoria de 12 XMLs NF-e (padrao SEFAZ 4.00) ficticios e realistas
 * para demonstracao de portfolio em 1 clique.
 *
 * Distribuicao: 3 meses consecutivos (2025-01, 2025-02, 2025-03) e 4 fornecedores ficticios.
 * Inclui propositalmente:
 * - Produtos recorrentes com variacoes de preco (+10% a +20% e 1 queda de -10%)
 * - 1 produto com divergencia de unidade (UN vs CX)
 * - Notas com multiplas duplicatas (<dup>) e notas pagas via PIX/Cartao sem <dup>
 */

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmt(val, decimals = 2) {
  return Number(val).toFixed(decimals);
}

function buildChave(ufCode, aamm, cnpj, numero) {
  const numPadded = String(numero).padStart(9, '0');
  const cnf = String(10000000 + Number(numero)).slice(0, 8);
  // 2 (UF) + 4 (AAMM) + 14 (CNPJ) + 2 (mod 55) + 3 (serie 001) + 9 (nNF) + 1 (tpEmis) + 8 (cNF) + 1 (cDV) = 44 digitos
  return `${ufCode}${aamm}${cnpj}55001${numPadded}1${cnf}7`;
}

function buildNFeXml(spec) {
  const vProd = spec.itens.reduce((acc, item) => acc + item.qCom * item.vUnCom, 0);
  const vDesc = spec.vDesc || 0;
  const vFrete = spec.vFrete || 0;
  const vICMS = Number((vProd * (spec.aliqICMS ?? 0.12)).toFixed(2));
  const vST = Number((vProd * (spec.aliqST ?? 0)).toFixed(2));
  const vIPI = Number((vProd * (spec.aliqIPI ?? 0)).toFixed(2));
  const vPIS = Number((vProd * 0.0165).toFixed(2));
  const vCOFINS = Number((vProd * 0.076).toFixed(2));
  const vNF = Number((vProd - vDesc + vFrete + vIPI + vST).toFixed(2));
  const vTotTrib = Number((vICMS + vST + vIPI + vPIS + vCOFINS).toFixed(2));

  const detXml = spec.itens
    .map((item, idx) => {
      const itemVProd = Number((item.qCom * item.vUnCom).toFixed(2));
      return `      <det nItem="${idx + 1}">
        <prod>
          <cProd>${escapeXml(item.cProd)}</cProd>
          <cEAN>${escapeXml(item.cEAN)}</cEAN>
          <xProd>${escapeXml(item.xProd)}</xProd>
          <NCM>${escapeXml(item.ncm)}</NCM>
          <CFOP>${escapeXml(item.cfop || '5102')}</CFOP>
          <uCom>${escapeXml(item.uCom)}</uCom>
          <qCom>${fmt(item.qCom, 4)}</qCom>
          <vUnCom>${fmt(item.vUnCom, 2)}</vUnCom>
          <vProd>${fmt(itemVProd, 2)}</vProd>
        </prod>
      </det>`;
    })
    .join('\n');

  const cobrXml =
    spec.duplicatas && spec.duplicatas.length > 0
      ? `      <cobr>
        <fat>
          <nFat>${escapeXml(spec.numero)}</nFat>
          <vOrig>${fmt(vNF, 2)}</vOrig>
          <vDesc>${fmt(vDesc, 2)}</vDesc>
          <vLiq>${fmt(vNF, 2)}</vLiq>
        </fat>
${spec.duplicatas
  .map(
    (dup) => `        <dup>
          <nDup>${escapeXml(dup.nDup)}</nDup>
          <dVenc>${escapeXml(dup.dVenc)}</dVenc>
          <vDup>${fmt(dup.vDup, 2)}</vDup>
        </dup>`
  )
  .join('\n')}
      </cobr>`
      : '';

  // Ajusta valores das duplicatas automaticamente se spec usar ratio
  let finalCobrXml = cobrXml;
  if (spec.parcelas && spec.parcelas.length > 0) {
    const count = spec.parcelas.length;
    const baseVal = Number((vNF / count).toFixed(2));
    const lastVal = Number((vNF - baseVal * (count - 1)).toFixed(2));
    finalCobrXml = `      <cobr>
        <fat>
          <nFat>${escapeXml(spec.numero)}</nFat>
          <vOrig>${fmt(vNF, 2)}</vOrig>
          <vDesc>${fmt(vDesc, 2)}</vDesc>
          <vLiq>${fmt(vNF, 2)}</vLiq>
        </fat>
${spec.parcelas
  .map((dVenc, i) => {
    const val = i === count - 1 ? lastVal : baseVal;
    const nDup = String(i + 1).padStart(3, '0');
    return `        <dup>
          <nDup>${nDup}</nDup>
          <dVenc>${dVenc}</dVenc>
          <vDup>${fmt(val, 2)}</vDup>
        </dup>`;
  })
  .join('\n')}
      </cobr>`;
  }

  const pagXml = `      <pag>
        <detPag>
          <tPag>${escapeXml(spec.tPag)}</tPag>
          <vPag>${fmt(vNF, 2)}</vPag>
        </detPag>
      </pag>`;

  const chave = buildChave(spec.ufCode, spec.aamm, spec.fornecedor.cnpj, spec.numero);

  const nfeInner = `  <NFe xmlns="http://www.portalfiscal.inf.br/nfe">
    <infNFe Id="NFe${chave}" versao="4.00">
      <ide>
        <cUF>${spec.ufCode}</cUF>
        <natOp>${escapeXml(spec.natOp || 'Venda de mercadoria adquirida ou recebida de terceiros')}</natOp>
        <mod>55</mod>
        <serie>1</serie>
        <nNF>${escapeXml(spec.numero)}</nNF>
        <dhEmi>${spec.dataEmissao}T10:15:00-03:00</dhEmi>
      </ide>
      <emit>
        <CNPJ>${spec.fornecedor.cnpj}</CNPJ>
        <xNome>${escapeXml(spec.fornecedor.nome)}</xNome>
        <xFant>${escapeXml(spec.fornecedor.fantasia)}</xFant>
        <enderEmit>
          <UF>${spec.fornecedor.uf}</UF>
        </enderEmit>
      </emit>
${detXml}
      <total>
        <ICMSTot>
          <vProd>${fmt(vProd, 2)}</vProd>
          <vNF>${fmt(vNF, 2)}</vNF>
          <vDesc>${fmt(vDesc, 2)}</vDesc>
          <vFrete>${fmt(vFrete, 2)}</vFrete>
          <vICMS>${fmt(vICMS, 2)}</vICMS>
          <vST>${fmt(vST, 2)}</vST>
          <vIPI>${fmt(vIPI, 2)}</vIPI>
          <vPIS>${fmt(vPIS, 2)}</vPIS>
          <vCOFINS>${fmt(vCOFINS, 2)}</vCOFINS>
          <vTotTrib>${fmt(vTotTrib, 2)}</vTotTrib>
        </ICMSTot>
      </total>
${finalCobrXml}
${pagXml}
    </infNFe>
  </NFe>`;

  if (spec.directNFe) {
    return {
      name: `NFe_${spec.numero}_${spec.fornecedor.uf}.xml`,
      content: `<?xml version="1.0" encoding="UTF-8"?>\n${nfeInner}`,
    };
  }

  return {
    name: `NFe_${spec.numero}_${spec.fornecedor.uf}.xml`,
    content: `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
${nfeInner}
  <protNFe versao="4.00">
    <infProt>
      <chNFe>${chave}</chNFe>
      <cStat>100</cStat>
      <xMotivo>Autorizado o uso da NF-e</xMotivo>
    </infProt>
  </protNFe>
</nfeProc>`,
  };
}

const FORNECEDORES = {
  alfa: {
    cnpj: '11111111000111',
    nome: 'Alfa Suprimentos Corporativos Ltda (Demo)',
    fantasia: 'Alfa Suprimentos',
    uf: 'SP',
  },
  beta: {
    cnpj: '22222222000122',
    nome: 'Beta Tecnologia e Informatica S.A. (Demo)',
    fantasia: 'Beta Tech',
    uf: 'PR',
  },
  gama: {
    cnpj: '33333333000133',
    nome: 'Gama Alimentos e Copa Empresarial Ltda (Demo)',
    fantasia: 'Gama Alimentos',
    uf: 'MG',
  },
  delta: {
    cnpj: '44444444000144',
    nome: 'Delta Higiene e Limpeza Industrial Ltda (Demo)',
    fantasia: 'Delta Higiene',
    uf: 'SC',
  },
};

const SAMPLE_SPECS = [
  // === MES 1: JANEIRO 2025 ===
  {
    numero: '10101',
    aamm: '2501',
    ufCode: '35',
    dataEmissao: '2025-01-08',
    fornecedor: FORNECEDORES.alfa,
    vFrete: 85.0,
    aliqICMS: 0.18,
    tPag: '15',
    parcelas: ['2025-02-07', '2025-03-09'],
    itens: [
      {
        cProd: 'PAP-A4',
        cEAN: '7891000100011',
        xProd: 'Papel Sulfite A4 75g Resma 500fls',
        ncm: '48025610',
        uCom: 'UN',
        qCom: 60,
        vUnCom: 24.0,
      },
      {
        cProd: 'CAN-AZ',
        cEAN: '7891000100099',
        xProd: 'Caneta Esferografica Azul Caixa 50un',
        ncm: '96081000',
        uCom: 'CX',
        qCom: 10,
        vUnCom: 42.0,
      },
    ],
  },
  {
    numero: '20102',
    aamm: '2501',
    ufCode: '41',
    dataEmissao: '2025-01-14',
    fornecedor: FORNECEDORES.beta,
    vFrete: 120.0,
    aliqICMS: 0.12,
    aliqIPI: 0.05,
    tPag: '15',
    parcelas: ['2025-02-13', '2025-03-15', '2025-04-14'],
    itens: [
      {
        cProd: 'TON-26A',
        cEAN: '7892000200022',
        xProd: 'Toner Laser Preto 26A Compativel',
        ncm: '84439933',
        uCom: 'UN',
        qCom: 12,
        vUnCom: 180.0,
      },
      {
        cProd: 'MOU-PRO',
        cEAN: '7892000200088',
        xProd: 'Mouse Optico Sem Fio Ergonomico',
        ncm: '84716053',
        uCom: 'UN',
        qCom: 15,
        vUnCom: 89.0,
      },
    ],
  },
  {
    numero: '30103',
    aamm: '2501',
    ufCode: '31',
    dataEmissao: '2025-01-19',
    fornecedor: FORNECEDORES.gama,
    vDesc: 30.0,
    aliqICMS: 0.12,
    tPag: '17', // PIX sem duplicata
    parcelas: [],
    itens: [
      {
        cProd: 'CAF-500',
        cEAN: '7893000300033',
        xProd: 'Cafe Torrado e Moido Superior 500g',
        ncm: '09012100',
        uCom: 'UN',
        qCom: 40,
        vUnCom: 18.5,
      },
      {
        cProd: 'ACU-1K',
        cEAN: '7893000300077',
        xProd: 'Acucar Cristal Refinado Pacote 1kg',
        ncm: '17019900',
        uCom: 'UN',
        qCom: 30,
        vUnCom: 5.4,
      },
    ],
  },
  {
    numero: '40104',
    aamm: '2501',
    ufCode: '42',
    dataEmissao: '2025-01-25',
    fornecedor: FORNECEDORES.delta,
    vFrete: 65.0,
    aliqICMS: 0.12,
    aliqST: 0.04,
    tPag: '15',
    parcelas: ['2025-02-24', '2025-03-26'],
    itens: [
      {
        cProd: 'LIMP-04',
        cEAN: 'SEM GTIN',
        xProd: 'Alcool Gel 70% Galao 5L',
        ncm: '38089429',
        uCom: 'GL',
        qCom: 20,
        vUnCom: 55.0,
      },
      {
        cProd: 'DET-NEU',
        cEAN: '7894000400044',
        xProd: 'Detergente Neutro Concentrado',
        ncm: '34022000',
        uCom: 'UN', // Divergencia proposital: UN aqui vs CX em Marco
        qCom: 30,
        vUnCom: 15.0,
      },
    ],
  },

  // === MES 2: FEVEREIRO 2025 ===
  {
    numero: '10205',
    aamm: '2502',
    ufCode: '35',
    dataEmissao: '2025-02-06',
    fornecedor: FORNECEDORES.alfa,
    vFrete: 90.0,
    aliqICMS: 0.18,
    tPag: '15',
    parcelas: ['2025-03-08', '2025-04-07'],
    itens: [
      {
        cProd: 'PAP-A4',
        cEAN: '7891000100011',
        xProd: 'Papel Sulfite A4 75g Resma 500fls',
        ncm: '48025610',
        uCom: 'UN',
        qCom: 70,
        vUnCom: 26.0,
      },
      {
        cProd: 'ETQ-TER',
        cEAN: '7891000100066',
        xProd: 'Etiqueta Termica 100x50mm Rolo 1000un',
        ncm: '48211000',
        uCom: 'RL',
        qCom: 25,
        vUnCom: 32.0,
      },
    ],
  },
  {
    numero: '20206',
    aamm: '2502',
    ufCode: '41',
    dataEmissao: '2025-02-12',
    fornecedor: FORNECEDORES.beta,
    vFrete: 110.0,
    aliqICMS: 0.12,
    aliqIPI: 0.05,
    tPag: '15',
    parcelas: ['2025-03-14', '2025-04-13'],
    itens: [
      {
        cProd: 'TON-26A',
        cEAN: '7892000200022',
        xProd: 'Toner Laser Preto 26A Compativel',
        ncm: '84439933',
        uCom: 'UN',
        qCom: 10,
        vUnCom: 192.0,
      },
      {
        cProd: 'CAB-HDMI',
        cEAN: '7892000200055',
        xProd: 'Cabo HDMI 2.1 Ultra HD 2m',
        ncm: '85444200',
        uCom: 'UN',
        qCom: 20,
        vUnCom: 38.0,
      },
    ],
  },
  {
    numero: '30207',
    aamm: '2502',
    ufCode: '31',
    dataEmissao: '2025-02-18',
    fornecedor: FORNECEDORES.gama,
    aliqICMS: 0.12,
    tPag: '03', // Cartao de Credito sem duplicata
    parcelas: [],
    directNFe: true,
    itens: [
      {
        cProd: 'CAF-500',
        cEAN: '7893000300033',
        xProd: 'Cafe Torrado e Moido Superior 500g',
        ncm: '09012100',
        uCom: 'UN',
        qCom: 45,
        vUnCom: 19.4,
      },
      {
        cProd: 'COP-200',
        cEAN: '7893000300099',
        xProd: 'Copo Descartavel 200ml Caixa 2500un',
        ncm: '39241000',
        uCom: 'CX',
        qCom: 6,
        vUnCom: 115.0,
      },
    ],
  },
  {
    numero: '40208',
    aamm: '2502',
    ufCode: '42',
    dataEmissao: '2025-02-24',
    fornecedor: FORNECEDORES.delta,
    vFrete: 55.0,
    aliqICMS: 0.12,
    aliqST: 0.04,
    tPag: '15',
    parcelas: ['2025-03-26', '2025-04-25'],
    itens: [
      {
        cProd: 'LIMP-04',
        cEAN: 'SEM GTIN',
        xProd: 'Alcool Gel 70% Galao 5L',
        ncm: '38089429',
        uCom: 'GL',
        qCom: 25,
        vUnCom: 52.0,
      },
      {
        cProd: 'PAP-TOA',
        cEAN: '7894000400088',
        xProd: 'Papel Toalha Interfolha Fardo 1000fls',
        ncm: '48182000',
        uCom: 'FD',
        qCom: 35,
        vUnCom: 22.0,
      },
    ],
  },

  // === MES 3: MARCO 2025 ===
  {
    numero: '10309',
    aamm: '2503',
    ufCode: '35',
    dataEmissao: '2025-03-07',
    fornecedor: FORNECEDORES.alfa,
    vFrete: 95.0,
    aliqICMS: 0.18,
    tPag: '15',
    parcelas: ['2025-04-06', '2025-05-06'],
    itens: [
      {
        cProd: 'PAP-A4',
        cEAN: '7891000100011',
        xProd: 'Papel Sulfite A4 75g Resma 500fls',
        ncm: '48025610',
        uCom: 'UN',
        qCom: 65,
        vUnCom: 28.8, // +20.00% vs 24.00
      },
      {
        cProd: 'ETQ-TER',
        cEAN: '7891000100066',
        xProd: 'Etiqueta Termica 100x50mm Rolo 1000un',
        ncm: '48211000',
        uCom: 'RL',
        qCom: 30,
        vUnCom: 36.8, // +15.00% vs 32.00
      },
    ],
  },
  {
    numero: '20310',
    aamm: '2503',
    ufCode: '41',
    dataEmissao: '2025-03-13',
    fornecedor: FORNECEDORES.beta,
    vFrete: 130.0,
    aliqICMS: 0.12,
    aliqIPI: 0.05,
    tPag: '15',
    parcelas: ['2025-04-12', '2025-05-12', '2025-06-11'],
    itens: [
      {
        cProd: 'TON-26A',
        cEAN: '7892000200022',
        xProd: 'Toner Laser Preto 26A Compativel',
        ncm: '84439933',
        uCom: 'UN',
        qCom: 14,
        vUnCom: 201.6, // +12.00% vs 180.00
      },
      {
        cProd: 'SSD-1TB',
        cEAN: '7892000200099',
        xProd: 'SSD NVMe M.2 1TB Leitura 3500MB/s',
        ncm: '84717040',
        uCom: 'UN',
        qCom: 6,
        vUnCom: 390.0,
      },
    ],
  },
  {
    numero: '30311',
    aamm: '2503',
    ufCode: '31',
    dataEmissao: '2025-03-18',
    fornecedor: FORNECEDORES.gama,
    vDesc: 25.0,
    aliqICMS: 0.12,
    tPag: '17', // PIX sem duplicata
    parcelas: [],
    itens: [
      {
        cProd: 'CAF-500',
        cEAN: '7893000300033',
        xProd: 'Cafe Torrado e Moido Superior 500g',
        ncm: '09012100',
        uCom: 'UN',
        qCom: 50,
        vUnCom: 20.35, // +10.00% vs 18.50
      },
      {
        cProd: 'AGU-500',
        cEAN: '7893000300044',
        xProd: 'Agua Mineral Sem Gas Fardo 12x500ml',
        ncm: '22011000',
        uCom: 'FD',
        qCom: 40,
        vUnCom: 16.0,
      },
    ],
  },
  {
    numero: '40312',
    aamm: '2503',
    ufCode: '42',
    dataEmissao: '2025-03-24',
    fornecedor: FORNECEDORES.delta,
    vFrete: 70.0,
    aliqICMS: 0.12,
    aliqST: 0.04,
    tPag: '15',
    parcelas: ['2025-04-23', '2025-05-23'],
    itens: [
      {
        cProd: 'LIMP-04',
        cEAN: 'SEM GTIN',
        xProd: 'Alcool Gel 70% Galao 5L',
        ncm: '38089429',
        uCom: 'GL',
        qCom: 30,
        vUnCom: 49.5, // -10.00% vs 55.00 (queda de preco)
      },
      {
        cProd: 'DET-NEU',
        cEAN: '7894000400044',
        xProd: 'Detergente Neutro Concentrado',
        ncm: '34022000',
        uCom: 'CX', // Divergencia proposital: CX aqui vs UN em Janeiro
        qCom: 5,
        vUnCom: 168.0,
      },
    ],
  },
];

/**
 * Gera o lote de 12 XMLs de exemplo SEFAZ 4.00 em memoria.
 * @returns {Array<{ name: string, content: string }>}
 */
export function generateSampleNfeBatch() {
  return SAMPLE_SPECS.map((spec) => buildNFeXml(spec));
}
