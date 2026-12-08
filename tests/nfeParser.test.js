import { describe, it, expect } from 'vitest';
import {
  parseNFeXml,
  getPaymentMethodLabel,
  PAYMENT_METHOD_MAP,
  EVENT_ROOT_TAGS,
} from '../src/parsers/nfeParser.js';

const VALID_NFE_PROC_XML = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe xmlns="http://www.portalfiscal.inf.br/nfe">
    <infNFe Id="NFe35250111111111000111550010000010011000001001" versao="4.00">
      <ide>
        <nNF>1001</nNF>
        <serie>1</serie>
        <dhEmi>2025-01-15T10:30:00-03:00</dhEmi>
        <natOp>Venda de mercadoria adquirida ou recebida de terceiros</natOp>
      </ide>
      <emit>
        <CNPJ>11.111.111/0001-11</CNPJ>
        <xNome>Distribuidora Alfa Ltda</xNome>
        <xFant>Alfa Suprimentos</xFant>
        <enderEmit>
          <UF>sp</UF>
        </enderEmit>
      </emit>
      <det nItem="1">
        <prod>
          <cProd>SKU-001</cProd>
          <cEAN>7891234567890</cEAN>
          <xProd>Papel Sulfite A4 500fls</xProd>
          <NCM>48025610</NCM>
          <CFOP>5102</CFOP>
          <uCom>cx</uCom>
          <qCom>10.0000</qCom>
          <vUnCom>120.00</vUnCom>
          <vProd>1200.00</vProd>
        </prod>
      </det>
      <det nItem="2">
        <prod>
          <cProd>SKU-002</cProd>
          <cEAN>SEM GTIN</cEAN>
          <xProd>Toner Preto 26A</xProd>
          <NCM>84439933</NCM>
          <CFOP>5102</CFOP>
          <uCom>un</uCom>
          <qCom>2.0000</qCom>
          <vUnCom>250.00</vUnCom>
          <vProd>500.00</vProd>
        </prod>
      </det>
      <total>
        <ICMSTot>
          <vProd>1700.00</vProd>
          <vNF>1750.00</vNF>
          <vDesc>20.00</vDesc>
          <vFrete>70.00</vFrete>
          <vICMS>204.00</vICMS>
          <vST>15.00</vST>
          <vIPI>30.00</vIPI>
          <vPIS>28.05</vPIS>
          <vCOFINS>129.20</vCOFINS>
          <vTotTrib>406.25</vTotTrib>
        </ICMSTot>
      </total>
      <cobr>
        <dup>
          <nDup>001</nDup>
          <dVenc>2025-02-15</dVenc>
          <vDup>875.00</vDup>
        </dup>
        <dup>
          <nDup>002</nDup>
          <dVenc>2025-03-15</dVenc>
          <vDup>875.00</vDup>
        </dup>
      </cobr>
      <pag>
        <detPag>
          <tPag>15</tPag>
          <vPag>1750.00</vPag>
        </detPag>
      </pag>
    </infNFe>
  </NFe>
  <protNFe versao="4.00">
    <infProt>
      <chNFe>35250111111111000111550010000010011000001001</chNFe>
    </infProt>
  </protNFe>
</nfeProc>`;

const VALID_DIRECT_NFE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<NFe xmlns="http://www.portalfiscal.inf.br/nfe">
  <infNFe Id="NFe35250122222222000122550010000020021000002002" versao="4.00">
    <ide>
      <nNF>2002</nNF>
      <serie>2</serie>
      <dEmi>2025-01-20</dEmi>
      <natOp>Venda direta</natOp>
    </ide>
    <emit>
      <CPF>123.456.789-01</CPF>
      <xNome>Produtor Rural Beta</xNome>
      <enderEmit>
        <UF>MG</UF>
      </enderEmit>
    </emit>
    <det nItem="1">
      <prod>
        <cProd>P-10</cProd>
        <cEAN></cEAN>
        <xProd>Cafe Torrado 1kg</xProd>
        <NCM>09012100</NCM>
        <CFOP>5101</CFOP>
        <uCom>kg</uCom>
        <qCom>5</qCom>
        <vUnCom>40.00</vUnCom>
        <vProd>200.00</vProd>
      </prod>
    </det>
    <total>
      <ICMSTot>
        <vProd>200.00</vProd>
        <vNF>200.00</vNF>
        <vDesc>0.00</vDesc>
        <vFrete>0.00</vFrete>
        <vICMS>24.00</vICMS>
        <vST>0.00</vST>
        <vIPI>0.00</vIPI>
        <vPIS>3.30</vPIS>
        <vCOFINS>15.20</vCOFINS>
      </ICMSTot>
    </total>
    <pag>
      <detPag>
        <tPag>17</tPag>
        <vPag>200.00</vPag>
      </detPag>
    </pag>
  </infNFe>
</NFe>`;

describe('nfeParser.js', () => {
  it('faz parse completo de XML <nfeProc><NFe><infNFe> com namespace SEFAZ 4.00', () => {
    const result = parseNFeXml(VALID_NFE_PROC_XML, 'nota_1001.xml');

    expect(result.status).toBe('OK');
    const { nfe } = result;
    expect(nfe.chave).toBe('35250111111111000111550010000010011000001001');
    expect(nfe.numero).toBe('1001');
    expect(nfe.serie).toBe('1');
    expect(nfe.dataEmissao).toBe('2025-01-15');
    expect(nfe.naturezaOperacao).toBe('Venda de mercadoria adquirida ou recebida de terceiros');
    expect(nfe.arquivoOrigem).toBe('nota_1001.xml');

    expect(nfe.emitente).toEqual({
      documento: '11111111000111',
      nome: 'Distribuidora Alfa Ltda',
      fantasia: 'Alfa Suprimentos',
      uf: 'SP',
    });

    expect(nfe.totais).toEqual({
      vProd: 1700,
      vNF: 1750,
      vDesc: 20,
      vFrete: 70,
      vICMS: 204,
      vST: 15,
      vIPI: 30,
      vPIS: 28.05,
      vCOFINS: 129.2,
      vTotTrib: 406.25,
      totalImpostosDestacados: 406.25,
    });

    expect(nfe.itens).toHaveLength(2);
    expect(nfe.itens[0]).toEqual({
      nItem: 1,
      cProd: 'SKU-001',
      cEAN: '7891234567890',
      xProd: 'Papel Sulfite A4 500fls',
      ncm: '48025610',
      cfop: '5102',
      uCom: 'CX',
      qCom: 10,
      vUnCom: 120,
      vProd: 1200,
    });

    expect(nfe.duplicatas).toEqual([
      { nDup: '001', dVenc: '2025-02-15', vDup: 875 },
      { nDup: '002', dVenc: '2025-03-15', vDup: 875 },
    ]);

    expect(nfe.pagamentos).toEqual([
      { tPag: '15', descricaoPagamento: 'Boleto Bancário', vPag: 1750 },
    ]);

    expect(nfe.avisos).toEqual([]);
  });

  it('suporta XML <NFe><infNFe> diretamente, dEmi legado, CPF e xFant ausente', () => {
    const result = parseNFeXml(VALID_DIRECT_NFE_XML, 'nota_2002.xml');

    expect(result.status).toBe('OK');
    expect(result.nfe.dataEmissao).toBe('2025-01-20');
    expect(result.nfe.emitente).toEqual({
      documento: '12345678901',
      nome: 'Produtor Rural Beta',
      fantasia: null,
      uf: 'MG',
    });
    expect(result.nfe.itens[0].uCom).toBe('KG');
    expect(result.nfe.duplicatas).toEqual([]);
    expect(result.nfe.pagamentos).toEqual([
      { tPag: '17', descricaoPagamento: 'PIX', vPag: 200 },
    ]);
  });

  it('adiciona aviso explicito quando soma dos itens diverge de totais.vProd em mais de 0.05 sem alterar valores', () => {
    const divergentXml = VALID_DIRECT_NFE_XML.replace('<vProd>200.00</vProd>\n        <vNF>', '<vProd>210.00</vProd>\n        <vNF>');
    const result = parseNFeXml(divergentXml, 'divergente.xml');

    expect(result.status).toBe('OK');
    expect(result.nfe.totais.vProd).toBe(210);
    expect(result.nfe.itens[0].vProd).toBe(200);
    expect(result.nfe.avisos).toHaveLength(1);
    expect(result.nfe.avisos[0]).toMatch(/Divergência matemática/i);
  });

  it('nao gera aviso quando diferenca matematica e menor ou igual a 0.05', () => {
    const smallDiffXml = VALID_DIRECT_NFE_XML.replace('<vProd>200.00</vProd>\n        <vNF>', '<vProd>200.05</vProd>\n        <vNF>');
    const result = parseNFeXml(smallDiffXml, 'tolerancia.xml');

    expect(result.status).toBe('OK');
    expect(result.nfe.avisos).toEqual([]);
  });

  it('classifica eventos e inutilizacoes SEFAZ como EVENT sem erro fatal', () => {
    for (const rootTag of EVENT_ROOT_TAGS) {
      const xml = `<?xml version="1.0" encoding="UTF-8"?><${rootTag} xmlns="http://www.portalfiscal.inf.br/nfe"><infEvento/></${rootTag}>`;
      const result = parseNFeXml(xml, `${rootTag}.xml`);
      expect(result.status).toBe('EVENT');
      expect(result.rootTag).toBe(rootTag);
    }
  });

  it('rejeita XML malformado ou vazio como INVALID', () => {
    expect(parseNFeXml('', 'vazio.xml').status).toBe('INVALID');
    expect(parseNFeXml('<nfeProc><NFe>', 'quebrado.xml').status).toBe('INVALID');
    expect(parseNFeXml('<outroDocumento><a/></outroDocumento>', 'outro.xml').status).toBe('INVALID');
  });

  it('rejeita nota com campos obrigatorios ausentes (chave, numero, dataEmissao, emitente.nome)', () => {
    const semNome = VALID_DIRECT_NFE_XML.replace('<xNome>Produtor Rural Beta</xNome>', '<xNome></xNome>');
    const resNome = parseNFeXml(semNome, 'sem_nome.xml');
    expect(resNome.status).toBe('INVALID');
    expect(resNome.reason).toContain('emitente.nome');

    const semNumero = VALID_DIRECT_NFE_XML.replace('<nNF>2002</nNF>', '');
    const resNum = parseNFeXml(semNumero, 'sem_num.xml');
    expect(resNum.status).toBe('INVALID');
    expect(resNum.reason).toContain('numero');

    const semChave = VALID_DIRECT_NFE_XML.replace(
      'Id="NFe35250122222222000122550010000020021000002002"',
      'Id="NFe123"'
    );
    const resChave = parseNFeXml(semChave, 'sem_chave.xml');
    expect(resChave.status).toBe('INVALID');
    expect(resChave.reason).toContain('chave');
  });

  it('rejeita XML de NFS-e (servicos) como INVALID com mensagem explicita', () => {
    const nfseXml = `<?xml version="1.0" encoding="UTF-8"?>
<CompNfse xmlns="http://www.abrasf.org.br/nfse.xsd">
  <Nfse><InfNfse><Numero>123</Numero></InfNfse></Nfse>
</CompNfse>`;
    const result = parseNFeXml(nfseXml, 'servico_123.xml');
    expect(result.status).toBe('INVALID');
    expect(result.reason).toMatch(/NFS-e.*serviços/i);
  });

  it('mapeia exatamente a tabela oficial fechada de meios de pagamento (tPag) com fallback Outros', () => {
    expect(Object.keys(PAYMENT_METHOD_MAP)).toHaveLength(13);
    expect(getPaymentMethodLabel('01')).toBe('Dinheiro');
    expect(getPaymentMethodLabel('03')).toBe('Cartão de Crédito');
    expect(getPaymentMethodLabel('15')).toBe('Boleto Bancário');
    expect(getPaymentMethodLabel('17')).toBe('PIX');
    expect(getPaymentMethodLabel('90')).toBe('Sem Pagamento');
    expect(getPaymentMethodLabel('99')).toBe('Outros');
    expect(getPaymentMethodLabel('88')).toBe('Outros');
  });
});
