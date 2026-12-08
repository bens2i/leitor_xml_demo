import { describe, it, expect } from 'vitest';
import { buildProductKey, calculatePriceRadar } from '../src/analytics/priceRadar.js';
import { generateSampleNfeBatch } from '../src/data/sampleNfeBatch.js';
import { processXmlEntries } from '../src/parsers/batchLoader.js';

describe('priceRadar.js', () => {
  it('gera chave EAN:<cEAN> para cEAN numerico de 8 a 14 digitos e FORN|PROD como fallback', () => {
    const emit = { documento: '11111111000111' };

    expect(buildProductKey({ cEAN: '7891234567890', cProd: 'A1' }, emit)).toBe('EAN:7891234567890');
    expect(buildProductKey({ cEAN: '12345678', cProd: 'A1' }, emit)).toBe('EAN:12345678');
    expect(buildProductKey({ cEAN: 'SEM GTIN', cProd: ' sku-01 ' }, emit)).toBe(
      'FORN:11111111000111|PROD:SKU-01'
    );
    expect(buildProductKey({ cEAN: '', cProd: 'abc' }, emit)).toBe('FORN:11111111000111|PROD:ABC');
    expect(buildProductKey({ cEAN: '12345', cProd: 'curto' }, emit)).toBe(
      'FORN:11111111000111|PROD:CURTO'
    );
  });

  it('filtra apenas produtos com ocorrencias >= 2, ordena por dataEmissao e numero e calcula variacaoPct', () => {
    const nfes = [
      {
        chave: 'B'.repeat(44),
        numero: '200',
        dataEmissao: '2025-03-10',
        emitente: { documento: '11111111000111', nome: 'Alfa', fantasia: 'Alfa' },
        itens: [
          { nItem: 1, cProd: 'P1', cEAN: '7890000000001', xProd: 'Item Alta', uCom: 'UN', qCom: 2, vUnCom: 120, vProd: 240 },
          { nItem: 2, cProd: 'UNICO', cEAN: '7890000000999', xProd: 'Item Unico', uCom: 'UN', qCom: 1, vUnCom: 50, vProd: 50 },
        ],
      },
      {
        chave: 'A'.repeat(44),
        numero: '100',
        dataEmissao: '2025-01-10',
        emitente: { documento: '11111111000111', nome: 'Alfa', fantasia: 'Alfa' },
        itens: [
          { nItem: 1, cProd: 'P1', cEAN: '7890000000001', xProd: 'Item Alta', uCom: 'UN', qCom: 5, vUnCom: 100, vProd: 500 },
        ],
      },
      {
        chave: 'C'.repeat(44),
        numero: '150',
        dataEmissao: '2025-02-10',
        emitente: { documento: '11111111000111', nome: 'Alfa', fantasia: 'Alfa' },
        itens: [
          { nItem: 1, cProd: 'P1', cEAN: '7890000000001', xProd: 'Item Alta', uCom: 'UN', qCom: 3, vUnCom: 90, vProd: 270 },
        ],
      },
    ];

    const radar = calculatePriceRadar(nfes);
    expect(radar).toHaveLength(1);
    expect(radar[0]).toMatchObject({
      chaveProduto: 'EAN:7890000000001',
      ocorrencias: 3,
      primeiroPreco: 100,
      ultimoPreco: 120,
      menorPreco: 90,
      maiorPreco: 120,
      variacaoPct: 20,
      alertaUnidadeDivergente: false,
      unidade: 'UN',
    });
    expect(radar[0].historico.map((h) => h.dataEmissao)).toEqual([
      '2025-01-10',
      '2025-02-10',
      '2025-03-10',
    ]);
  });

  it('usa numero da nota como desempate cronologico quando dataEmissao e igual', () => {
    const nfes = [
      {
        chave: '2'.repeat(44),
        numero: '502',
        dataEmissao: '2025-02-01',
        emitente: { documento: '11111111000111', nome: 'Alfa', fantasia: 'Alfa' },
        itens: [
          { nItem: 1, cProd: 'X', cEAN: 'SEM GTIN', xProd: 'Prod X', uCom: 'UN', qCom: 1, vUnCom: 90, vProd: 90 },
        ],
      },
      {
        chave: '1'.repeat(44),
        numero: '501',
        dataEmissao: '2025-02-01',
        emitente: { documento: '11111111000111', nome: 'Alfa', fantasia: 'Alfa' },
        itens: [
          { nItem: 1, cProd: 'X', cEAN: 'SEM GTIN', xProd: 'Prod X', uCom: 'UN', qCom: 1, vUnCom: 100, vProd: 100 },
        ],
      },
    ];

    const radar = calculatePriceRadar(nfes);
    expect(radar).toHaveLength(1);
    expect(radar[0].primeiroPreco).toBe(100);
    expect(radar[0].ultimoPreco).toBe(90);
    expect(radar[0].variacaoPct).toBe(-10);
  });

  it('aciona alertaUnidadeDivergente quando o mesmo produto possui mais de uma uCom distinta', () => {
    const nfes = [
      {
        chave: '1'.repeat(44),
        numero: '1',
        dataEmissao: '2025-01-05',
        emitente: { documento: '44444444000144', nome: 'Delta', fantasia: 'Delta' },
        itens: [
          { nItem: 1, cProd: 'DET', cEAN: '7894000400044', xProd: 'Detergente', uCom: 'UN', qCom: 10, vUnCom: 15, vProd: 150 },
        ],
      },
      {
        chave: '2'.repeat(44),
        numero: '2',
        dataEmissao: '2025-03-05',
        emitente: { documento: '44444444000144', nome: 'Delta', fantasia: 'Delta' },
        itens: [
          { nItem: 1, cProd: 'DET', cEAN: '7894000400044', xProd: 'Detergente', uCom: 'CX', qCom: 2, vUnCom: 168, vProd: 336 },
        ],
      },
    ];

    const radar = calculatePriceRadar(nfes);
    expect(radar).toHaveLength(1);
    expect(radar[0].alertaUnidadeDivergente).toBe(true);
    expect(radar[0].unidades).toEqual(['UN', 'CX']);
  });

  it('valida o lote de exemplo: >= 4 produtos recorrentes, altas de +8% a +22%, >= 1 queda e >= 1 divergencia de unidade', () => {
    const { nfes } = processXmlEntries(generateSampleNfeBatch());
    const radar = calculatePriceRadar(nfes);

    const semDivergencia = radar.filter((r) => !r.alertaUnidadeDivergente);
    const altasNaFaixa = semDivergencia.filter((r) => r.variacaoPct >= 8 && r.variacaoPct <= 22);
    const quedas = semDivergencia.filter((r) => r.variacaoPct < 0);
    const divergentes = radar.filter((r) => r.alertaUnidadeDivergente);

    expect(radar.length).toBeGreaterThanOrEqual(5);
    expect(altasNaFaixa.length).toBeGreaterThanOrEqual(3);
    expect(quedas.length).toBeGreaterThanOrEqual(1);
    expect(divergentes.length).toBeGreaterThanOrEqual(1);
  });
});
