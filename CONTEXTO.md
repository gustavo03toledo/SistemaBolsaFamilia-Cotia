# CONTEXTO.md — Diário Vivo (SistemaBolsaFamilia-Cotia)

## Estado atual (2026-12-30)
- **Branch**: `main` (sincronizada com `origin/main`).
- **Escopo de evolução**: o repositório `gestaoescolarjardimpanorama` está **congelado** para a EM Jardim Panorama; todas as evoluções a partir da Rodada 3 ocorrem **exclusivamente neste repositório** (`SistemaBolsaFamilia-Cotia`).
- **Extrator PDF SED (`web/src/services/sedExtractor.ts`)**: mantido intocado na Rodada 3 (já unificado e validado contra o PDF oficial SED).
- **Testes unitários (`web/src/services/sedExtractor.test.ts` + `web/src/services/rodada3.test.ts`)**: **21/21 passando**, `tsc --noEmit` limpo, `vite build` verde e auditoria de privacidade com `0` vazamentos.
- **Backend GAS (`backend-clasp/`, fora do Git)**: atualizado localmente com a nova action `CRIAR_LISTA_PILOTO_SED` e leitura de `nrClasse` no topo da planilha (aguardando próximo `clasp push` + `clasp deploy -i ...` para subir para `@81`).

## Histórico de entregas

### 2026-12-30 (Rodada 3) — Port do Panorama, Criação e Impressão A4 da Lista Piloto, e Cruzamento Informativo de Atestados × Bolsa Família
- **O que foi feito**:
  - **1a. `GlobalLoadingOverlay` portado e integrado**: criado `web/src/components/GlobalLoadingOverlay.tsx`, adicionado keyframe `animate-sbf-indeterminate` em `web/src/index.css`, implementado rastreamento global em `web/src/services/gasApi.ts` (`subscribeGasActivity`, `withGlobalLoading`, `ACTION_LABELS` cobrindo Bolsa Família, Lista Piloto, Quadro Escolar, Chamada Escolar e Configurações Unificadas) e montado em `web/src/App.tsx` removendo o banner duplicado de `busyMessage`. Todas as operações (incluindo leitura de PDF e chamadas GAS) liberam o bloqueio garantidamente em `finally`.
  - **1b. `AjudaConfigFlutuante` portado e adaptado**: criado `web/src/components/AjudaConfigFlutuante.tsx` e integrado em todos os cards de `ConfiguracoesUnificadasView.tsx` (Pastas do Drive unificadas, IDs manuais, Escolas, Ano Letivo/Virada, Peruas & Tags, Parâmetros do Bolsa Família e Conexão API), em `chamada/pages/SettingsPage.tsx`, em `ConferenciaBolsaView.tsx` e em `ListaPilotoSedView.tsx`, com textos próprios para este sistema (incluindo Chamada e Conferência Bolsa).
  - **2. Criar Lista Piloto a partir do PDF SED**: criado `web/src/services/listaPilotoBuilder.ts`, adicionado endpoint `CRIAR_LISTA_PILOTO_SED` em `backend-clasp/BACK_Code.js` e `criarListaPilotoDeSedParaInterface` em `backend-clasp/BACK_ListaPiloto.js`, e adicionados o botão `"Criar Lista Piloto do SED"` + botão `"Criar Lista Piloto no Drive"` em turmas sem planilha + modal de prévia completa em `ListaPilotoSedView.tsx`. A planilha nasce com dados do SED (`N°`, nome completo, RA, situação e datas) e `RM`, `IM` e `Observações` vazios para a escola; se a turma já existir no Drive, o sistema bloqueia a sobrescrita (no frontend e no backend) e direciona para o fluxo normal de comparação/atualização.
  - **3. Impressão A4 fiel da Lista Piloto**: criado `web/src/services/listaPilotoPrint.ts` e adicionados botões de impressão na aba **Turmas**, nos cards da **Conferência SED** e dentro do modal de criação. Replica fielmente a especificação das planilhas oficiais: título Arial 20 negrito centralizado, linhas de cabeçalho Arial 12 negrito (`SALA`, `CLASSE`, `HORARIOS`, `ANO LETIVO`, `PROFESSORA`, `NR CLASSE`), 9 colunas proporcionais (`RM 59, N° 35, NOME 366, SIT. 78, DATA MOV. 78, NASC. 106, RA 180, IM 68, OBSERVAÇÕES 200`) em Roboto 12, cabeçalho azul `#6D9EEB` (Manhã) ou verde `#6AA84F` (Tarde), zebra suave `#F6F8F9`, linha inteira amarela `#FFE599` quando `SIT.` preenchida, destaque apenas na célula `OBSERVAÇÕES` com `@` (`#00FFFF` Manhã / `#D9EAD3` Tarde), repetição de cabeçalho por página (`thead { display: table-header-group; }`) e `print-color-adjust: exact`.
  - **4. Cruzamento informativo de Atestados Médicos (Chamada) × Bolsa Família**: criado `web/src/services/atestadosBolsaMatcher.ts`, carregados atestados da Chamada em background em `web/src/App.tsx` e exibido aviso claro + modal `"Ver detalhes"` junto a cada aluno abaixo do limite em `web/src/components/ConferenciaBolsaView.tsx` (desktop e mobile). Usa RA quando disponível (resolvido via Lista Piloto) e pareamento seguro (nome completo exato + turma/nascimento), nunca nome parecido solto, sinalizando ambiguidades para conferência manual. Apenas informa — nunca abate faltas nem altera percentual/status.
  - **Testes unitários**: criada suíte `web/src/services/rodada3.test.ts` (5 blocos de testes cobrindo criação sintética, bloqueio quando já existe no frontend e no GAS, impressão Manhã/Tarde com cores/amarelo/`@`, todos os cenários de atestado no Bolsa Família e liberação de `withGlobalLoading` após erro) e integrada ao `npm run test` (21/21 passando).
- **Decisões**:
  - Manter `web/src/services/sedExtractor.ts` intocado, isolando criação, impressão e cruzamento de atestados em serviços puros próprios.
  - Impressão A4 em orientação paisagem (`@page { size: A4 landscape; margin: 7mm; }`) para acomodar confortavelmente as 9 colunas em Roboto 12 nas proporções exatas da planilha (1170px) sem cortar nenhuma coluna.
  - Atestados da Chamada são carregados em modo não-bloqueante (`CHAMADA_LIST_CERTIFICATES` em `NON_BLOCKING_ACTIONS`) e falham silenciosamente caso a escola ainda não use o módulo Chamada.

### 2026-12-30 (Rodada 2) — Matrícula Suplementar opcional, pendências da auditoria e deploy `clasp` `@80`
- **O que foi feito**:
  - Matrícula Suplementar (MS) opcional em lote e individual; detecção de data de movimentação e nascimento divergentes; mapeamento canônico único de siglas (`NC`/`NCOM`, `DESI`/`CEDE`, `OBITO`/`OBIT` e secundárias); códigos canônicos estáveis para `AEE MANHA`/`AEE TARDE`; tabela `"Ver Todos os Alunos"` cruzada por identidade (`mapearPareamentoTurmaPiloto`); paridade completa de `BACK_ListaPiloto.js` com `mesclarRegistrosDuplicadosPiloto_` priorizando nome completo; publicação no Google Apps Script (`@80`).

### 2026-12-30 (Rodada 1) — Unificação do extrator SED e correção de perda de primeiro nome
- **O que foi feito**:
  - Correção da absorção de cabeçalho de 2 linhas, datas fragmentadas, itens fundidos (`Nº+Nome` e `Série+Nº+Nome`), classificação por intervalo `[x, right]`, continuações seguras em 2ª passagem, flag `DEBUG_SED_EXTRACTION` e criação dos 8 testes iniciais.

## Pendências
1. **Publicar o novo endpoint do backend Apps Script via `clasp`**: rodar `npx clasp push` e `npx clasp deploy -i AKfycbwhvdZVG6PtPi1G-F7bWWn2z8bzoHgdZIfpQiBx-dk0NwN8EkCwwxcNMN4x_qSrWQxO7Q -d "Lista Piloto: criar planilha pelo SED e leitura de nrClasse"` para ativar em produção a criação de novas Listas Piloto no Google Drive (`CRIAR_LISTA_PILOTO_SED`).
2. **Validação humana em produção**: testar na prática a criação de uma turma nova pelo SED, a impressão A4 (papel/PDF) em uma turma da manhã e uma da tarde, e o aviso de atestado na aba "Abaixo do Limite" do Bolsa Família.

## Próximo passo
- Executar `clasp push` e atualizar o deployment de produção (`@81`) no Google Apps Script para habilitar a criação de Listas Piloto no Drive a partir do PDF SED.
