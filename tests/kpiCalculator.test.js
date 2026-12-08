import { describe, it, expect } from 'vitest';
import { calculateKpis } from '../src/analytics/kpiCalculator.js';
import { generateSampleNfeBatch } from '../src/data/sampleNfeBatch.js';
import { processXmlEntries } from '../src/parsers/batchLoader.js';

const MOCK_NFES = [
  {
    chave: '1'.repeat(44),
    numero: '10',
    dataEmissao: '2025-01-10',
    emitente: { documento: '11111111000111', nome: 'Fornecedor Alfa', fantasia: 'Alfa', uf: 'SP' },
    totais: {
      vProd: 1000,
      vNF: 1050,
      vDesc: 50,
      vFrete: 100,
      vICMS: 120,
      vST: 10,
      vIPI: 20,
      vPIS: 16.5,
      vCOFINS: 76,
      totalImpostosDestacados: 242.5,
    },
    itens: [{ nItem: 1 }, { nItem: 2 }],
    avisos: [],
  },
  {
    chave: '2'.repeat(44),
    numero: '20',
    dataEmissao: '2025-02-15',
    emitente: { documento: '22222222000122', nome: 'Fornecedor Beta', fantasia: null, uf: 'MG' },
    totais: {
      vProd: 2000,
      vNF: 2000,
      vDesc: 0,
      vFrete: 0,
      vICMS: 240,
      vST: 0,
      vIPI: 0,
      vPIS: 33,
      vCOFINS: 152,
      totalImpostosDestacados: 425,
    },
    itens: [{ nItem: 1 }],
    avisos: ['Divergencia simulada'],
  },
  {
    chave: '3'.repeat(44),
    numero: '30',
    dataEmissao: '2025-01-22',
    emitente: { documento: '11111111000111', nome: 'Fornecedor Alfa', fantasia: 'Alfa', uf: 'SP' },
    totais: {
      vProd: 500,
      vNF: 500,
      vDesc: 0,
      vFrete: 0,
      vICMS: 60,
      vST: 0,
      vIPI: 0,
      vPIS: 8.25,
      vCOFINS: 38,
      totalImpostosDestacados: 106.25,
    },
    itens: [{ nItem: 1 }],
    avisos: [],
  },
];

describe('kpiCalculator.js', () => {
  it('retorna estrutura zerada e segura quando nao ha NF-es', () => {
    const kpis = calculateKpis([]);
    expect(kpis.resumo.quantidadeNotas).toBe(0);
    expect(kpis.resumo.totalCompras).toBe(0);
    expect(kpis.resumo.ticketMedio).toBe(0);
    expect(kpis.resumo.cargaTributariaPct).toBe(0);
    expect(kpis.resumo.topFornecedor).toBeNull();
    expect(kpis.evolucaoMensal).toEqual([]);
    expect(kpis.rankingFornecedores).toEqual([]);
    expect(kpis.composicaoTributaria.total).toBe(0);
  });

  it('calcula KPIs globais, ticket medio e carga tributaria corretamente', () => {
    const { resumo } = calculateKpis(MOCK_NFES);

    expect(resumo.quantidadeNotas).toBe(3);
    expect(resumo.quantidadeFornecedores).toBe(2);
    expect(resumo.totalItens).toBe(4);
    expect(resumo.notasComAvisos).toBe(1);
    expect(resumo.totalCompras).toBe(3550);
    expect(resumo.totalProdutos).toBe(3500);
    expect(resumo.totalDescontos).toBe(50);
    expect(resumo.totalFrete).toBe(100);
    expect(resumo.ticketMedio).toBe(1183.33);
    expect(resumo.totalImpostosDestacados).toBe(773.75);
    expect(resumo.cargaTributariaPct).toBe(21.8);
    expect(resumo.topFornecedor.nome).toBe('Fornecedor Beta');
  });

  it('ordena evolucao mensal cronologicamente e ranking de fornecedores por valor decrescente', () => {
    const { evolucaoMensal, rankingFornecedores, composicaoTributaria } = calculateKpis(MOCK_NFES);

    expect(evolucaoMensal).toEqual([
      { mes: '2025-01', totalNF: 1550, totalProdutos: 1500, totalImpostos: 348.75, quantidadeNotas: 2 },
      { mes: '2025-02', totalNF: 2000, totalProdutos: 2000, totalImpostos: 425, quantidadeNotas: 1 },
    ]);

    expect(rankingFornecedores).toHaveLength(2);
    expect(rankingFornecedores[0]).toMatchObject({
      documento: '22222222000122',
      totalNF: 2000,
      quantidadeNotas: 1,
      participacaoPct: 56.34,
    });
    expect(rankingFornecedores[1]).toMatchObject({
      documento: '11111111000111',
      totalNF: 1550,
      quantidadeNotas: 2,
      participacaoPct: 43.66,
    });

    expect(composicaoTributaria).toEqual({
      vICMS: 420,
      vST: 10,
      vIPI: 20,
      vPIS: 57.75,
      vCOFINS: 266,
      total: 773.75,
    });
  });

  it('consolida corretamente o lote de exemplo de 12 notas em 3 meses e 4 fornecedores', () => {
    const { nfes } = processXmlEntries(generateSampleNfeBatch());
    const kpis = calculateKpis(nfes);

    expect(kpis.resumo.quantidadeNotas).toBe(12);
    expect(kpis.resumo.quantidadeFornecedores).toBe(4);
    expect(kpis.evolucaoMensal).toHaveLength(3);
    expect(kpis.rankingFornecedores).toHaveLength(4);
    expect(kpis.resumo.totalCompras).toBeGreaterThan(0);
    expect(kpis.composicaoTributaria.total).toBe(kpis.resumo.totalImpostosDestacados);
  });
});
