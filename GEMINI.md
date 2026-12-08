# GEMINI.md — Leitor e Analisador de XML de NF-e (Demo de Portfólio)

## 1. Objetivo e Escopo do Projeto
Construir uma aplicação web estática (100% client-side) de demonstração para portfólio que recebe lotes de arquivos XML de Nota Fiscal Eletrônica (NF-e padrão SEFAZ 4.00) — individuais ou compactados em `.zip` — e gera um painel executivo interativo com análise de fornecedores, variação de preços de itens, composição tributária e agenda de vencimentos.

### Requisitos de Demonstração e Privacidade (Obrigatórios)
- A interface deve exibir de forma clara e permanente (no topo da página e na área de upload) o aviso:
  **"Modo Demonstração — Processamento 100% local no navegador. Nenhum arquivo é enviado a servidores e nenhum dado fica salvo após fechar ou atualizar a página."**
- Todos os dados carregados existem exclusivamente na memória RAM da sessão atual (`state` em JavaScript). Ao fechar ou recarregar a aba, tudo é descartado.

### Fora de Escopo
- Backend, banco de dados, autenticação, login ou persistência em `localStorage`, `sessionStorage`, `IndexedDB` ou cookies.
- Consulta online na SEFAZ, emissão/assinatura de notas ou leitura de PDF/DANFE.
- Qualquer chamada de API externa para envio ou processamento de dados fiscais do usuário.

### Critério Objetivo de Sucesso
1. O usuário consegue testar o painel completo com 1 clique via botão **"Carregar Lote de Exemplo"** (12 NF-es fictícias no padrão SEFAZ 4.00 real).
2. O usuário consegue arrastar múltiplos `.xml` e/ou `.zip` simultaneamente, ignorando arquivos inválidos/eventos sem quebrar a aplicação.
3. Todos os 4 KPIs, os gráficos, o Radar de Variação de Preços, a Agenda de Vencimentos, o Drawer de detalhes da nota e a exportação `.xlsx`/`.csv` funcionam de forma responsiva e passam em 100% dos testes unitários.

---

## 2. Ambiente, Agente e Stack Técnica
- **Sistema Operacional / Terminal:** Windows (PowerShell).
- **Agente Executor:** O próprio **Antigravity** atua como agente executor de desenvolvimento, testes e Git. **Não utilizar API do Gemini, SDK `google-genai` nem exigir `GEMINI_API_KEY`.**
- **Frontend (Deploy estático direto no GitHub Pages, sem build obrigatório):**
  - HTML5 + CSS3 + JavaScript ES Modules (`type="module"`).
  - Tailwind CSS (via CDN oficial v3/v4 ou CSS utilitário compilado estático).
  - Chart.js (v4.x via CDN) para gráficos interativos.
  - JSZip (v3.x via CDN) para descompactação de arquivos `.zip` no navegador.
  - SheetJS / `xlsx` (v0.18.x via CDN) para exportação de planilhas `.xlsx` e `.csv`.
- **Testes Automatizados (Ambiente de desenvolvimento local):**
  - Node.js (v20+) + `vitest` + `jsdom` (exclusivamente em `devDependencies` para rodar `npm test` no PowerShell).
- **Bibliotecas Proibidas:**
  - Proibido instalar frameworks pesados ou backends (Express, Next.js, Django, FastAPI, Firebase, Supabase).
  - Proibido usar `localStorage`, `sessionStorage`, `IndexedDB` ou qualquer SDK de telemetria que capture conteúdo dos XMLs.

---

## 3. Arquitetura de Pastas e Módulos

```text
nfe-xml-analyzer/
├── GEMINI.md
├── .gitignore
├── package.json              # Apenas devDependencies (vitest, jsdom) e script "test"
├── index.html                # Estrutura semântica SPA, banner de demo, área de upload e abas
├── styles/
│   └── custom.css            # Ajustes finos de scrollbar, animações de drawer e print
├── src/
│   ├── main.js               # Bootstrap da aplicação, binding de eventos e controle de estado em memória
│   ├── state/
│   │   └── sessionStore.js   # Armazenamento efêmero em memória, filtros ativos e reset de sessão
│   ├── parsers/
│   │   ├── batchLoader.js    # Leitura de FileList (.xml e .zip via JSZip) e relatório de lote
│   │   └── nfeParser.js      # Parse determinístico de XML SEFAZ 4.00 via DOMParser
│   ├── analytics/
│   │   ├── kpiCalculator.js  # Cálculo de KPIs globais, ranking de fornecedores e composição tributária
│   │   ├── priceRadar.js     # Agrupamento de itens e cálculo de variação de preço unitário
│   │   └── paymentSchedule.js# Consolidação de duplicatas (cobr/dup) e pagamentos à vista (detPag)
│   ├── exporters/
│   │   └── reportExporter.js # Exportação consolidada (Resumo, Itens, Radar de Preços, Vencimentos) em .xlsx e .csv
│   ├── data/
│   │   └── sampleNfeBatch.js # Gerador em memória de 12 XMLs SEFAZ 4.00 realistas (3 meses, 4 fornecedores)
│   └── ui/
│       ├── renderKpis.js     # Renderização dos 4 cards de KPI e badge de status do lote
│       ├── renderCharts.js   # Gráficos Chart.js (Evolução Mensal, Top Fornecedores, Donut Tributário, Vencimentos)
│       ├── renderTables.js   # Tabelas interativas (Radar de Preços, Vencimentos, Notas & Itens)
│       └── renderDrawer.js   # Painel lateral (drawer) com raio-X completo da NF-e selecionada
└── tests/
    ├── nfeParser.test.js
    ├── priceRadar.test.js
    ├── paymentSchedule.test.js
    └── kpiCalculator.test.js
4. Contratos de Entrada e Saída (Schemas)
4.1 Entrada: XML NF-e (SEFAZ 4.00, UTF-8)
O parser deve suportar tanto <nfeProc><NFe><infNFe> quanto <NFe><infNFe> diretamente (ignorando namespaces via getElementsByTagNameNS('*', tag) ou helper equivalente).

Tags obrigatórias extraídas:

Identificação (ide): nNF (número), serie, dhEmi (ou dEmi legado) -> normalizar para YYYY-MM-DD, natOp.

Chave de Acesso: atributo Id de <infNFe> removendo prefixo "NFe" (44 dígitos) ou <protNFe><infProt><chNFe>.

Emitente (emit): CNPJ (ou CPF), xNome, xFant (opcional), enderEmit/UF.

Itens (det): nItem, prod/cProd, prod/cEAN, prod/xProd, prod/NCM, prod/CFOP, prod/uCom, prod/qCom (float), prod/vUnCom (float), prod/vProd (float).

Totais (total/ICMSTot): vProd, vNF, vDesc, vFrete, vICMS, vST, vIPI, vPIS, vCOFINS, vTotTrib (opcional).

Cobrança (cobr/dup): array de { nDup, dVenc (YYYY-MM-DD), vDup (float) }.

Pagamento (pag/detPag): array de { tPag, vPag (float) }.

4.2 Contrato Interno: ParsedNFe
JavaScript
{
  chave: "string (44 digitos)",
  numero: "string",
  serie: "string",
  dataEmissao: "YYYY-MM-DD",
  naturezaOperacao: "string",
  emitente: {
    documento: "string (somente digitos)",
    nome: "string",
    fantasia: "string | null",
    uf: "string (2 chars)"
  },
  totais: {
    vProd: 0.0,
    vNF: 0.0,
    vDesc: 0.0,
    vFrete: 0.0,
    vICMS: 0.0,
    vST: 0.0,
    vIPI: 0.0,
    vPIS: 0.0,
    vCOFINS: 0.0,
    totalImpostosDestacados: 0.0 // vICMS + vST + vIPI + vPIS + vCOFINS
  },
  itens: [
    {
      nItem: 1,
      cProd: "string",
      cEAN: "string",
      xProd: "string",
      ncm: "string",
      cfop: "string",
      uCom: "string (uppercase)",
      qCom: 0.0,
      vUnCom: 0.0,
      vProd: 0.0
    }
  ],
  duplicatas: [
    { nDup: "string", dVenc: "YYYY-MM-DD", vDup: 0.0 }
  ],
  pagamentos: [
    { tPag: "string (2 digitos)", descricaoPagamento: "string", vPag: 0.0 }
  ],
  avisos: ["string"], // Ex: divergencia de soma de itens
  arquivoOrigem: "string"
}
4.3 Contrato de Saída: Exportação .xlsx e .csv (UTF-8 com BOM no CSV)
Planilha .xlsx com 4 abas fixas: Notas, Itens, Radar_Precos, Vencimentos.

Colunas obrigatórias de Radar_Precos: chave_produto, descricao, fornecedor, unidade, ocorrencias, menor_preco, maior_preco, primeiro_preco, ultimo_preco, variacao_pct, alerta_unidade_divergente.

Colunas obrigatórias de Vencimentos: data_vencimento, numero_nf, fornecedor, parcela, valor, tipo_origem (DUPLICATA ou PAGAMENTO_SEM_DUPLICATA).

Formatação visual na UI: Moeda em pt-BR (R$ 1.234,56), datas em DD/MM/YYYY, percentuais com 2 casas decimais (+12,40%). Internamente nos cálculos usar sempre Number puro e datas YYYY-MM-DD.

5. Regras de Negócio e Listas Fechadas
5.1 Deduplicação e Classificação de Lote
Se o usuário subir a mesma NF-e duas vezes na sessão (mesma chave), descartar a duplicata e incrementar o contador duplicadasIgnoradas.

XMLs cuja raiz seja <procEventoNFe>, <evento>, <resEvento>, <inutNFe> ou <procInutNFe> devem ser classificados como eventosIgnorados (nunca erro fatal).

Arquivos não-XML ou XMLs corrompidos devem ser classificados como arquivosInvalidos com nome do arquivo listado no resumo do lote.

5.2 Chave de Agrupamento no Radar de Preços (priceRadar.js)
Se cEAN existir, for numérico (8 a 14 dígitos) e diferente de "SEM GTIN", usar chave: EAN:<cEAN>.

Caso contrário, usar chave composta: FORN:<emitente.documento>|PROD:<cProd.trim().toUpperCase()>.

Só entram no Radar de Preços produtos com ocorrencias >= 2 (apareceram em pelo menos 2 notas distintas ou 2 lançamentos ordenados por dataEmissao).

Fórmula de variação percentual:variacaoPct = ((ultimoPreco - primeiroPreco) / primeiroPreco) * 100 (ordenado cronologicamente por dataEmissao e depois numero).

Trava de Unidade (uCom): Se o mesmo produto tiver mais de uma uCom distinta (ex: UN e CX), marcar alertaUnidadeDivergente = true e exibir selo de atenção na linha para evitar falsos alarmes de preço.

5.3 Agenda de Vencimentos (paymentSchedule.js)
Se duplicatas.length > 0: lançar cada duplicata com tipoOrigem = "DUPLICATA".

Se duplicatas.length === 0: lançar os registros de pagamentos (usando dataEmissao como data de referência) com tipoOrigem = "PAGAMENTO_SEM_DUPLICATA" para que nenhuma nota suma da visão financeira.

5.4 Lista Fechada de Abas da Interface
visao-geral — Visão Geral (Gráfico mensal, Top Fornecedores, Donut Tributário)

radar-precos — Radar de Preços (Tabela com badges de alta/queda e busca)

vencimentos — Vencimentos (Gráfico de barras por data + tabela financeira)

notas-itens — Notas & Itens (Lista pesquisável de NF-es + Drawer lateral ao clicar)

5.5 Lista Fechada de Meios de Pagamento (tPag SEFAZ)
Mapear códigos exatamente conforme tabela oficial (fallback "Outros" apenas para códigos fora da lista):

"01": Dinheiro | "02": Cheque | "03": Cartão de Crédito | "04": Cartão de Débito | "05": Crédito Loja | "10": Vale Alimentação | "11": Vale Refeição | "15": Boleto Bancário | "16": Depósito Bancário | "17": PIX | "18": Transferência Bancária | "90": Sem Pagamento | "99": Outros.

5.6 Lote de Exemplo Embutido (sampleNfeBatch.js)
Deve gerar 12 strings XML válidas no padrão SEFAZ 4.00 distribuídas em 3 meses consecutivos e 4 fornecedores fictícios (com CNPJs fictícios claramente demonstrativos, ex: 11.111.111/0001-11).

Deve conter propositalmente:

Pelo menos 4 produtos recorrentes com variação de preço (altas de +8% a +22% e pelo menos 1 queda de preço).

Pelo menos 1 produto com divergência de unidade (UN vs CX) para demonstrar o alerta.

Notas com múltiplas duplicatas (<dup>) e pelo menos 2 notas pagas via PIX/Cartão sem <dup>.

6. Validações Obrigatórias e Tratamento de Erros
Conferência Matemática da Nota: Após extrair itens e totais, verificar Math.abs(somaItensVProd - totais.vProd) > 0.05. Se divergir, não inventar nem alterar valores; adicionar mensagem explícita em nfe.avisos e exibir ícone de alerta no Drawer da nota.

Campos Obrigatórios: Se chave, numero, dataEmissao ou emitente.nome estiverem ausentes/vazios, rejeitar a nota como arquivoInvalido com motivo explícito no log do lote.

Resiliência de Lote: Um arquivo corrompido dentro de um .zip ou seleção múltipla nunca pode interromper o processamento dos demais arquivos. Exibir banner resumo após cada upload: "X NF-es carregadas | Y duplicadas ignoradas | Z eventos ignorados | W inválidos".

Sanitização XSS: Todo texto vindo do XML (xNome, xProd, natOp, nome do arquivo) deve ser renderizado via textContent ou função de escape HTML — nunca interpolar dados crus de XML em innerHTML.

Verificação de Zero Persistência: Garantir que o projeto não contenha nenhuma chamada a localStorage, sessionStorage ou indexedDB.

7. Guardrails, Git e Proibições para o Agente
Escopo e Segurança: Nunca hardcodar chaves, tokens ou URLs de backend. Manter node_modules/ e arquivos temporários no .gitignore.

Visual de Portfólio: Interface limpa, moderna e responsiva (tema escuro executivo ou claro corporativo de alto contraste, tipografia legível Inter/sistema, espaçamento generoso, estados vazios bem desenhados e aviso permanente de Demo sem salvamento).

Fluxo de Execução Incremental e Commit Obrigatório:

Criar primeiro a estrutura de pastas, .gitignore, package.json e arquivos-esqueleto.

Implementar um módulo por vez, começando pela camada de dados/parsers (nfeParser.js -> batchLoader.js -> sampleNfeBatch.js -> kpiCalculator.js -> priceRadar.js -> paymentSchedule.js -> sessionStore.js -> reportExporter.js -> camada ui/ e index.html).

Após concluir cada módulo de lógica, escrever e executar os testes unitários no PowerShell com npm test.

Regra de Commit: Assim que os testes do módulo passarem com 100% de sucesso, executar imediatamente git add e git commit -m "<tipo>: <descricao clara>" no PowerShell antes de iniciar o próximo módulo.

Nunca pular testes, nunca commitar código quebrado e nunca inventar requisitos fora deste GEMINI.md.