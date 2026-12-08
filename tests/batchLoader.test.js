import { describe, it, expect } from 'vitest';
import {
  loadBatchFiles,
  processXmlEntries,
  formatBatchSummary,
} from '../src/parsers/batchLoader.js';

function makeXml(chave, numero = '100', nome = 'Fornecedor Teste Ltda') {
  return `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe Id="NFe${chave}" versao="4.00">
      <ide>
        <nNF>${numero}</nNF>
        <serie>1</serie>
        <dhEmi>2025-02-10T09:00:00-03:00</dhEmi>
        <natOp>Venda</natOp>
      </ide>
      <emit>
        <CNPJ>11111111000111</CNPJ>
        <xNome>${nome}</xNome>
        <enderEmit><UF>SP</UF></enderEmit>
      </emit>
      <det nItem="1">
        <prod>
          <cProd>P1</cProd>
          <cEAN>7890000000011</cEAN>
          <xProd>Produto A</xProd>
          <NCM>12345678</NCM>
          <CFOP>5102</CFOP>
          <uCom>UN</uCom>
          <qCom>1</qCom>
          <vUnCom>100.00</vUnCom>
          <vProd>100.00</vProd>
        </prod>
      </det>
      <total>
        <ICMSTot>
          <vProd>100.00</vProd>
          <vNF>100.00</vNF>
          <vDesc>0</vDesc>
          <vFrete>0</vFrete>
          <vICMS>18.00</vICMS>
          <vST>0</vST>
          <vIPI>0</vIPI>
          <vPIS>1.65</vPIS>
          <vCOFINS>7.60</vCOFINS>
        </ICMSTot>
      </total>
      <pag>
        <detPag><tPag>17</tPag><vPag>100.00</vPag></detPag>
      </pag>
    </infNFe>
  </NFe>
</nfeProc>`;
}

const CHAVE_1 = '35250211111111000111550010000001001000000100';
const CHAVE_2 = '35250211111111000111550010000001011000000101';

function createMockFile(name, content) {
  return {
    name,
    async text() {
      return content;
    },
    async arrayBuffer() {
      return new TextEncoder().encode(content).buffer;
    },
  };
}

describe('batchLoader.js', () => {
  it('processa lote misto deduplicando chaves repetidas, ignorando eventos e listando invalidos', () => {
    const eventoXml = '<?xml version="1.0"?><procEventoNFe xmlns="http://www.portalfiscal.inf.br/nfe"><evento/></procEventoNFe>';
    const invalidoXml = '<NFe><quebrado>';

    const result = processXmlEntries(
      [
        { name: 'nfe1.xml', content: makeXml(CHAVE_1, '100') },
        { name: 'nfe1_duplicada.xml', content: makeXml(CHAVE_1, '100') },
        { name: 'nfe2.xml', content: makeXml(CHAVE_2, '101') },
        { name: 'cancelamento.xml', content: eventoXml },
        { name: 'corrompido.xml', content: invalidoXml },
      ],
      new Set()
    );

    expect(result.nfes).toHaveLength(2);
    expect(result.report.carregadas).toBe(2);
    expect(result.report.duplicadasIgnoradas).toBe(1);
    expect(result.report.eventosIgnorados).toBe(1);
    expect(result.report.arquivosInvalidos).toHaveLength(1);
    expect(result.report.arquivosInvalidos[0].nome).toBe('corrompido.xml');
    expect(result.report.resumoTexto).toBe(
      '2 NF-es carregadas | 1 duplicadas ignoradas | 1 eventos ignorados | 1 inválidos'
    );
  });

  it('deduplica tambem contra chaves ja existentes na sessao', () => {
    const result = processXmlEntries(
      [{ name: 'nfe1.xml', content: makeXml(CHAVE_1, '100') }],
      new Set([CHAVE_1])
    );

    expect(result.nfes).toHaveLength(0);
    expect(result.report.duplicadasIgnoradas).toBe(1);
  });

  it('descompacta arquivos .zip via JSZip, ignora metadados __MACOSX e continua diante de arquivos invalidos ou zip corrompido', async () => {
    const mockZipLib = {
      async loadAsync(buffer) {
        const text = new TextDecoder().decode(buffer);
        if (text === 'CORRUPT_ZIP') {
          throw new Error('Zip corrompido');
        }
        return {
          files: {
            'pasta/': { name: 'pasta/', dir: true },
            '__MACOSX/._nfe1.xml': { name: '__MACOSX/._nfe1.xml', dir: false },
            'pasta/nfe1.xml': {
              name: 'pasta/nfe1.xml',
              dir: false,
              async: async () => makeXml(CHAVE_1, '100'),
            },
            'pasta/evento.xml': {
              name: 'pasta/evento.xml',
              dir: false,
              async: async () => '<procInutNFe/>',
            },
            'pasta/leia-me.txt': {
              name: 'pasta/leia-me.txt',
              dir: false,
              async: async () => 'texto qualquer',
            },
          },
        };
      },
    };

    const files = [
      createMockFile('lote.zip', 'VALID_ZIP'),
      createMockFile('quebrado.zip', 'CORRUPT_ZIP'),
      createMockFile('nota2.xml', makeXml(CHAVE_2, '101')),
      createMockFile('imagem.png', 'bin'),
    ];

    const result = await loadBatchFiles(files, { zipLib: mockZipLib });

    expect(result.nfes).toHaveLength(2);
    expect(result.report.carregadas).toBe(2);
    expect(result.report.eventosIgnorados).toBe(1);
    expect(result.report.arquivosInvalidos.map((i) => i.nome)).toEqual([
      'lote.zip/pasta/leia-me.txt',
      'quebrado.zip',
      'imagem.png',
    ]);
    expect(result.report.resumoTexto).toBe(
      '2 NF-es carregadas | 0 duplicadas ignoradas | 1 eventos ignorados | 3 inválidos'
    );
  });

  it('formata resumo do lote exatamente no padrao especificado', () => {
    expect(
      formatBatchSummary({
        carregadas: 12,
        duplicadasIgnoradas: 2,
        eventosIgnorados: 3,
        arquivosInvalidos: [{ nome: 'x.txt', motivo: 'invalido' }],
      })
    ).toBe('12 NF-es carregadas | 2 duplicadas ignoradas | 3 eventos ignorados | 1 inválidos');
  });
});
