import { parseNFeXml } from './nfeParser.js';

function isXmlFileName(name) {
  return typeof name === 'string' && name.toLowerCase().endsWith('.xml');
}

function isZipFileName(name) {
  return typeof name === 'string' && name.toLowerCase().endsWith('.zip');
}

function isIgnorableZipEntry(entryPath) {
  const normalized = String(entryPath || '').replace(/\\/g, '/');
  if (normalized.startsWith('__MACOSX/') || normalized.includes('/__MACOSX/')) return true;
  const baseName = normalized.split('/').pop() || '';
  return baseName.startsWith('._') || baseName === '.DS_Store' || baseName === 'Thumbs.db';
}

async function readFileAsText(file) {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo como texto.'));
    reader.readAsText(file, 'utf-8');
  });
}

async function readFileAsArrayBuffer(file) {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Falha ao ler arquivo binário.'));
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Formata o resumo textual obrigatorio do lote carregado (Secao 6).
 * @param {object} report
 * @returns {string}
 */
export function formatBatchSummary(report) {
  const carregadas = report?.carregadas ?? 0;
  const duplicadas = report?.duplicadasIgnoradas ?? 0;
  const eventos = report?.eventosIgnorados ?? 0;
  const invalidos = Array.isArray(report?.arquivosInvalidos)
    ? report.arquivosInvalidos.length
    : (report?.invalidos ?? 0);

  return `${carregadas} NF-es carregadas | ${duplicadas} duplicadas ignoradas | ${eventos} eventos ignorados | ${invalidos} inválidos`;
}

/**
 * Processa um array de entradas { name, content } ja lidas em memoria.
 * Aplica parse SEFAZ 4.00, deduplicacao por chave e classificacao de eventos/invalidos.
 *
 * @param {Array<{ name: string, content: string }>} xmlEntries
 * @param {Set<string>} [existingKeys=new Set()]
 */
export function processXmlEntries(xmlEntries, existingKeys = new Set()) {
  const seenKeys = new Set(existingKeys);
  const nfes = [];
  let duplicadasIgnoradas = 0;
  let eventosIgnorados = 0;
  const eventosDetalhes = [];
  const arquivosInvalidos = [];

  for (const entry of xmlEntries || []) {
    const fileName = entry?.name || 'arquivo_desconhecido.xml';
    try {
      const parsed = parseNFeXml(entry?.content ?? '', fileName);

      if (parsed.status === 'EVENT') {
        eventosIgnorados += 1;
        eventosDetalhes.push({ nome: fileName, tipo: parsed.rootTag });
        continue;
      }

      if (parsed.status === 'INVALID') {
        arquivosInvalidos.push({ nome: fileName, motivo: parsed.reason });
        continue;
      }

      const { nfe } = parsed;
      if (seenKeys.has(nfe.chave)) {
        duplicadasIgnoradas += 1;
        continue;
      }

      seenKeys.add(nfe.chave);
      nfes.push(nfe);
    } catch (err) {
      arquivosInvalidos.push({
        nome: fileName,
        motivo: err?.message || 'Erro inesperado ao processar XML.',
      });
    }
  }

  const report = {
    carregadas: nfes.length,
    duplicadasIgnoradas,
    eventosIgnorados,
    eventosDetalhes,
    arquivosInvalidos,
  };

  return {
    nfes,
    report: {
      ...report,
      resumoTexto: formatBatchSummary(report),
    },
  };
}

/**
 * Carrega uma FileList ou array de File (.xml e .zip) de forma resiliente.
 * Arquivos invalidos ou ZIPs corrompidos nunca interrompem o lote.
 *
 * @param {FileList | File[]} files
 * @param {object} [options]
 * @param {Set<string>} [options.existingKeys]
 * @param {object} [options.zipLib] - Instancia de JSZip (default globalThis.JSZip)
 */
export async function loadBatchFiles(files, options = {}) {
  const { existingKeys = new Set(), zipLib = globalThis.JSZip } = options;
  const fileArray = Array.from(files || []);
  const xmlEntries = [];
  const preInvalidos = [];

  for (const file of fileArray) {
    const fileName = file?.name || 'arquivo_sem_nome';

    if (isXmlFileName(fileName)) {
      try {
        const content = await readFileAsText(file);
        xmlEntries.push({ name: fileName, content });
      } catch (err) {
        preInvalidos.push({
          nome: fileName,
          motivo: err?.message || 'Falha na leitura do arquivo XML.',
        });
      }
      continue;
    }

    if (isZipFileName(fileName)) {
      if (!zipLib || typeof zipLib.loadAsync !== 'function') {
        preInvalidos.push({
          nome: fileName,
          motivo: 'Biblioteca JSZip indisponível para descompactar arquivo .zip.',
        });
        continue;
      }

      try {
        const buffer = await readFileAsArrayBuffer(file);
        const zip = await zipLib.loadAsync(buffer);
        const zipEntries = Object.values(zip.files || {});

        for (const zipEntry of zipEntries) {
          if (!zipEntry || zipEntry.dir || isIgnorableZipEntry(zipEntry.name)) {
            continue;
          }

          const fullEntryName = `${fileName}/${zipEntry.name}`;
          if (!isXmlFileName(zipEntry.name)) {
            preInvalidos.push({
              nome: fullEntryName,
              motivo: 'Arquivo não-XML ignorado dentro do .zip.',
            });
            continue;
          }

          try {
            const content = await zipEntry.async('string');
            xmlEntries.push({ name: fullEntryName, content });
          } catch (entryErr) {
            preInvalidos.push({
              nome: fullEntryName,
              motivo: entryErr?.message || 'Falha ao extrair XML do .zip.',
            });
          }
        }
      } catch (zipErr) {
        preInvalidos.push({
          nome: fileName,
          motivo: `Arquivo .zip inválido ou corrompido: ${zipErr?.message || 'erro ao abrir ZIP'}.`,
        });
      }
      continue;
    }

    preInvalidos.push({
      nome: fileName,
      motivo: 'Tipo de arquivo não suportado (aceito apenas .xml ou .zip).',
    });
  }

  const processed = processXmlEntries(xmlEntries, existingKeys);
  const allInvalidos = [...preInvalidos, ...processed.report.arquivosInvalidos];
  const mergedReport = {
    ...processed.report,
    arquivosInvalidos: allInvalidos,
  };
  mergedReport.resumoTexto = formatBatchSummary(mergedReport);

  return {
    nfes: processed.nfes,
    report: mergedReport,
  };
}
