import { describe, it, expect } from 'vitest';
import {
  buildPaymentSchedule,
  ORIGEM_DUPLICATA,
  ORIGEM_PAGAMENTO_SEM_DUPLICATA,
} from '../src/analytics/paymentSchedule.js';
import { generateSampleNfeBatch } from '../src/data/sampleNfeBatch.js';
import { processXmlEntries } from '../src/parsers/batchLoader.js';

describe('paymentSchedule.js', () => {
  it('lanca duplicatas como DUPLICATA e pagamentos sem duplicata na dataEmissao como PAGAMENTO_SEM_DUPLICATA', () => {
    const nfes = [
      {
        chave: '1'.repeat(44),
        numero: '100',
        dataEmissao: '2025-01-10',
        emitente: { nome: 'Fornecedor A', fantasia: 'Forn A' },
        totais: { vNF: 1000 },
        duplicatas: [
          { nDup: '001', dVenc: '2025-02-10', vDup: 500 },
          { nDup: '002', dVenc: '2025-03-10', vDup: 500 },
        ],
        pagamentos: [{ tPag: '15', descricaoPagamento: 'Boleto Bancário', vPag: 1000 }],
      },
      {
        chave: '2'.repeat(44),
        numero: '101',
        dataEmissao: '2025-01-15',
        emitente: { nome: 'Fornecedor B', fantasia: null },
        totais: { vNF: 350 },
        duplicatas: [],
        pagamentos: [{ tPag: '17', descricaoPagamento: 'PIX', vPag: 350 }],
      },
    ];

    const schedule = buildPaymentSchedule(nfes);

    expect(schedule.lancamentos).toHaveLength(3);
    // Ordenado por dataVencimento: 2025-01-15 (PIX), 2025-02-10 (dup 001), 2025-03-10 (dup 002)
    expect(schedule.lancamentos[0]).toMatchObject({
      dataVencimento: '2025-01-15',
      numeroNf: '101',
      fornecedor: 'Fornecedor B',
      parcela: 'PIX',
      valor: 350,
      tipoOrigem: ORIGEM_PAGAMENTO_SEM_DUPLICATA,
    });
    expect(schedule.lancamentos[1]).toMatchObject({
      dataVencimento: '2025-02-10',
      numeroNf: '100',
      fornecedor: 'Forn A',
      parcela: '001',
      valor: 500,
      tipoOrigem: ORIGEM_DUPLICATA,
    });
    expect(schedule.lancamentos[2]).toMatchObject({
      dataVencimento: '2025-03-10',
      numeroNf: '100',
      parcela: '002',
      valor: 500,
      tipoOrigem: ORIGEM_DUPLICATA,
    });

    expect(schedule.totais).toEqual({
      geral: 1350,
      totalDuplicatas: 1000,
      totalPagamentosSemDuplicata: 350,
      quantidadeLancamentos: 3,
      quantidadeDuplicatas: 2,
      quantidadePagamentosSemDuplicata: 1,
    });
  });

  it('consolida corretamente valores na mesma data de vencimento em porData e porMes', () => {
    const nfes = [
      {
        chave: '1'.repeat(44),
        numero: '10',
        dataEmissao: '2025-02-01',
        emitente: { nome: 'A' },
        totais: { vNF: 200 },
        duplicatas: [{ nDup: '001', dVenc: '2025-03-01', vDup: 200 }],
        pagamentos: [],
      },
      {
        chave: '2'.repeat(44),
        numero: '11',
        dataEmissao: '2025-03-01',
        emitente: { nome: 'B' },
        totais: { vNF: 100 },
        duplicatas: [],
        pagamentos: [{ tPag: '03', descricaoPagamento: 'Cartão de Crédito', vPag: 100 }],
      },
    ];

    const schedule = buildPaymentSchedule(nfes);
    expect(schedule.porData).toEqual([
      {
        data: '2025-03-01',
        total: 300,
        duplicatas: 200,
        pagamentosSemDuplicata: 100,
        quantidade: 2,
      },
    ]);
    expect(schedule.porMes).toEqual([
      {
        mes: '2025-03',
        total: 300,
        duplicatas: 200,
        pagamentosSemDuplicata: 100,
        quantidade: 2,
      },
    ]);
  });

  it('garante que nenhuma nota do lote de exemplo desapareca da agenda financeira', () => {
    const { nfes } = processXmlEntries(generateSampleNfeBatch());
    const schedule = buildPaymentSchedule(nfes);

    const chavesNaAgenda = new Set(schedule.lancamentos.map((l) => l.chaveNf));
    expect(chavesNaAgenda.size).toBe(12);
    expect(schedule.totais.quantidadeDuplicatas).toBeGreaterThan(0);
    expect(schedule.totais.quantidadePagamentosSemDuplicata).toBeGreaterThanOrEqual(2);

    const totalNotas = Number(nfes.reduce((acc, n) => acc + n.totais.vNF, 0).toFixed(2));
    expect(Math.abs(schedule.totais.geral - totalNotas)).toBeLessThanOrEqual(0.05);
  });
});
