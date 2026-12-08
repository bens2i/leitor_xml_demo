import { describe, it, expect } from 'vitest';
import { generateSampleNfeBatch } from '../src/data/sampleNfeBatch.js';
import { processXmlEntries } from '../src/parsers/batchLoader.js';

describe('sampleNfeBatch.js', () => {
  it('gera exatamente 12 XMLs SEFAZ 4.00 validos, sem duplicatas, eventos ou erros', () => {
    const entries = generateSampleNfeBatch();
    expect(entries).toHaveLength(12);

    const { nfes, report } = processXmlEntries(entries);
    expect(nfes).toHaveLength(12);
    expect(report.carregadas).toBe(12);
    expect(report.duplicadasIgnoradas).toBe(0);
    expect(report.eventosIgnorados).toBe(0);
    expect(report.arquivosInvalidos).toEqual([]);
  });

  it('distribui as 12 notas em 3 meses consecutivos e 4 fornecedores ficticios distintos', () => {
    const { nfes } = processXmlEntries(generateSampleNfeBatch());
    const meses = new Set(nfes.map((n) => n.dataEmissao.slice(0, 7)));
    const fornecedores = new Set(nfes.map((n) => n.emitente.documento));

    expect(Array.from(meses).sort()).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(fornecedores.size).toBe(4);
  });

  it('contem notas com multiplas duplicatas e pelo menos 2 notas pagas via PIX/Cartao sem duplicatas', () => {
    const { nfes } = processXmlEntries(generateSampleNfeBatch());

    const comMultiplasDup = nfes.filter((n) => n.duplicatas.length >= 2);
    const semDupPixOuCartao = nfes.filter(
      (n) =>
        n.duplicatas.length === 0 &&
        n.pagamentos.some((p) => p.tPag === '17' || p.tPag === '03' || p.tPag === '04')
    );

    expect(comMultiplasDup.length).toBeGreaterThanOrEqual(6);
    expect(semDupPixOuCartao.length).toBeGreaterThanOrEqual(2);
  });

  it('inclui produto com divergencia de unidade (UN vs CX) e produtos recorrentes sem avisos matematicos', () => {
    const { nfes } = processXmlEntries(generateSampleNfeBatch());

    for (const nfe of nfes) {
      expect(nfe.avisos).toEqual([]);
    }

    const detergenteUnits = new Set(
      nfes
        .flatMap((n) => n.itens)
        .filter((i) => i.cEAN === '7894000400044')
        .map((i) => i.uCom)
    );
    expect(detergenteUnits.has('UN')).toBe(true);
    expect(detergenteUnits.has('CX')).toBe(true);
  });
});
