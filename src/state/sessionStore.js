/**
 * Armazenamento efemero 100% em memoria RAM da sessao atual.
 * Nenhuma persistencia em navegador e utilizada (zero storage, zero cookies).
 * Ao recarregar ou fechar a pagina, todos os dados sao descartados.
 */

export const VALID_TABS = Object.freeze([
  'visao-geral',
  'radar-precos',
  'vencimentos',
  'notas-itens',
]);

function createInitialFilters() {
  return {
    fornecedor: '',
    mes: '',
    radarQuery: '',
    radarFilter: 'todos',
    vencimentosOrigem: 'todos',
    notasQuery: '',
  };
}

function createInitialState() {
  return {
    nfes: [],
    keys: new Set(),
    lastBatchReport: null,
    activeTab: 'visao-geral',
    selectedNFeKey: null,
    filters: createInitialFilters(),
  };
}

export function createSessionStore() {
  let state = createInitialState();
  const listeners = new Set();

  function notify() {
    for (const listener of listeners) {
      listener(state);
    }
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function getState() {
    return state;
  }

  function getExistingKeys() {
    return new Set(state.keys);
  }

  function addBatchResult({ nfes = [], report = null }) {
    for (const nfe of nfes) {
      if (nfe && nfe.chave && !state.keys.has(nfe.chave)) {
        state.keys.add(nfe.chave);
        state.nfes.push(nfe);
      }
    }

    state.nfes.sort((a, b) => {
      const dateCmp = String(b.dataEmissao || '').localeCompare(String(a.dataEmissao || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(b.numero || '').localeCompare(String(a.numero || ''), undefined, {
        numeric: true,
      });
    });

    state.lastBatchReport = report;
    notify();
  }

  function setActiveTab(tab) {
    if (!VALID_TABS.includes(tab)) return;
    if (state.activeTab === tab) return;
    state.activeTab = tab;
    notify();
  }

  function setFilter(key, value) {
    if (!(key in state.filters)) return;
    if (state.filters[key] === value) return;
    state.filters = {
      ...state.filters,
      [key]: value,
    };
    notify();
  }

  function resetFilters() {
    state.filters = createInitialFilters();
    notify();
  }

  function selectNFe(chave) {
    state.selectedNFeKey = chave || null;
    notify();
  }

  function closeDrawer() {
    if (state.selectedNFeKey === null) return;
    state.selectedNFeKey = null;
    notify();
  }

  function getSelectedNFe() {
    if (!state.selectedNFeKey) return null;
    return state.nfes.find((n) => n.chave === state.selectedNFeKey) || null;
  }

  function getFilteredNfes() {
    const { fornecedor, mes } = state.filters;
    return state.nfes.filter((nfe) => {
      if (fornecedor && nfe.emitente?.documento !== fornecedor) {
        return false;
      }
      if (mes && !String(nfe.dataEmissao || '').startsWith(mes)) {
        return false;
      }
      return true;
    });
  }

  function getAvailableMonths() {
    const months = new Set(
      state.nfes.map((n) => String(n.dataEmissao || '').slice(0, 7)).filter((m) => m.length === 7)
    );
    return Array.from(months).sort();
  }

  function getAvailableSuppliers() {
    const map = new Map();
    for (const nfe of state.nfes) {
      const doc = nfe.emitente?.documento || '';
      if (!doc || map.has(doc)) continue;
      map.set(doc, {
        documento: doc,
        nome: nfe.emitente?.fantasia || nfe.emitente?.nome || doc,
      });
    }
    return Array.from(map.values()).sort((a, b) => a.nome.localeCompare(b.nome));
  }

  function resetSession() {
    state = createInitialState();
    notify();
  }

  return {
    subscribe,
    getState,
    getExistingKeys,
    addBatchResult,
    setActiveTab,
    setFilter,
    resetFilters,
    selectNFe,
    closeDrawer,
    getSelectedNFe,
    getFilteredNfes,
    getAvailableMonths,
    getAvailableSuppliers,
    resetSession,
  };
}

export const sessionStore = createSessionStore();
