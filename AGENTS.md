# AGENTS.md — SistemaBolsaFamilia-Cotia (Projeto Geral)

## O que é o sistema
Aplicação web de secretaria escolar (multi-escola e multi-ano) para:
- Conferência bimestral do **Bolsa Família** (PDF oficial × Diários no Google Drive), com cruzamento **puramente informativo** de atestados médicos cadastrados na Chamada Escolar para alunos abaixo do limite;
- Conferência, criação (a partir do PDF SED), atualização e impressão A4 de **Listas Piloto** (PDF "Alunos por Classe" da SED × Google Sheets no Drive), incluindo cruzamento opcional de RM do ano anterior pelo RA;
- **Quadro Escolar (QE)**, **Declarações Escolares / Faltas** em A4 timbrado e módulo de **Chamada Escolar**.

## Escopo e relação com o projeto Panorama
- O repositório irmão `gestaoescolarjardimpanorama` está **congelado** para a escola EM Jardim Panorama e **NÃO** deve ser alterado nas próximas evoluções.
- Todas as novas funcionalidades e melhorias seguem **exclusivamente neste repositório** (`SistemaBolsaFamilia-Cotia`).

## Arquitetura
- **Frontend (`web/`)**: React 18 + TypeScript + Vite 6 + Tailwind CSS 4 + `pdfjs-dist` (extração de PDFs 100% client-side).
  - Roteamento direto por URL + memória do último módulo + lazy loading por módulo em `web/src/services/appRouter.ts` (rotas `/bolsa-familia/*`, `/lista-piloto/turmas`, `/lista-piloto/conferencia-sed`, `/chamada/*`, `/declaracoes/*`, `/configuracoes`), com esqueletos não bloqueantes em `web/src/components/ScreenSkeleton.tsx`.
  - Carregamento global para ações explícitas em `web/src/components/GlobalLoadingOverlay.tsx` + `subscribeGasActivity`/`withGlobalLoading` e timeout explícito (`AbortController`) em `web/src/services/gasApi.ts`.
  - Ajuda contextual em `web/src/components/AjudaConfigFlutuante.tsx`.
  - Regras puras e testáveis da Chamada Escolar em `web/src/services/chamadaHelpers.ts` (normalização de turmas sem acento/hífen, tradução de erros para linguagem da escola, selos diários, mês atual na grade, mês histórico somente leitura, validação de chamada zerada/incompleta e cálculo de atestados).
  - Serviços dedicados fora do extrator SED: `listaPilotoBuilder.ts` (criação a partir do SED), `listaPilotoMetadados.ts` (cadastro/sanitização de `NR CLASSE`, sala, professora, período, horários e ano letivo sem misturar `SALA` e `NR CLASSE`), `listaPilotoPrint.ts` (impressão A4 vertical 100% largura útil em 20pt/12pt reais sem caixas nos metadados) e `atestadosBolsaMatcher.ts` (cruzamento informativo de atestados).
- **Proxy Serverless (`api/gas.ts`, `web/api/gas.ts`)**: encaminha requisições JSON do frontend para o Google Apps Script na Vercel (`vercel.json`).
- **Backend Google Apps Script (`backend-clasp/`, fora do Git via `.gitignore`)**: lê e grava planilhas Google Sheets e pastas do Google Drive (publicado via `clasp` no deployment de produção `AKfycbwhvdZVG6PtPi1G-F7bWWn2z8bzoHgdZIfpQiBx-dk0NwN8EkCwwxcNMN4x_qSrWQxO7Q`).
- **Extrator unificado (`web/src/services/sedExtractor.ts`)**: estável e testado; não alterar salvo bug comprovado com teste.

## Regras de negócio que NUNCA podem quebrar
1. **Privacidade**: nunca commitar PDFs reais, planilhas `.xlsx`/`.csv` ou dados reais de alunos (nem em testes ou relatórios).
2. **Campos da escola intocáveis**: `RM`, `Direito de Imagem (IM)` e `Observações` pertencem à escola e **nunca** podem ser apagados ou sobrescritos por importação da SED. Ao criar Lista Piloto a partir do SED, esses três campos nascem vazios; se já existir Lista Piloto da turma, nunca sobrescrever.
3. **Sem correção silenciosa e sem duplicação**: divergência de nome ou número de chamada entre PDF SED e Lista Piloto deve aparecer visível e selecionada na revisão humana antes de gravar.
4. **Pareamento da Lista Piloto (ordem obrigatória)**:
   1. RA equivalente (independente de zeros à esquerda, separador ou dígito colado);
   2. Nº de chamada igual + nome da planilha sendo sufixo do nome do SED ou variação leve (sem conflito de RA ou data de nascimento);
   3. Nome completo exato (sem conflito de RA ou nascimento).
5. **Extração SED segura**: classificar colunas pelo intervalo `[x, right]`, expandir itens fundidos (`Nº+Nome` e `Série+Nº+Nome`), não anexar continuação ao aluno anterior quando puder pertencer ao próximo e nunca descartar texto alfabético da zona do nome sem log sob `DEBUG_SED_EXTRACTION`.
6. **Matrícula Suplementar (MS) opcional**: nunca inserir `MS: DD/MM` ou data de chegada automaticamente; ao aplicar todos de uma sala (ou todas as salas) e ao aplicar um aluno específico, perguntar entre `"Aplicar somente as correções"` e `"Aplicar com matrícula suplementar"` (com data editável pré-preenchida com hoje), preservando sempre `RM`, `IM` e `Observações`.
7. **Atestados no Bolsa Família (apenas informativo)**: o cruzamento com atestados da Chamada apenas **informa** em alunos abaixo do limite (60% Infantil / 75% Fundamental) quando há vínculo confiável (RA ou pareamento seguro; nunca só nome solto); **nunca** abate faltas, **nunca** recalcula frequência e **nunca** altera percentual ou status automaticamente.

## Como testar e publicar
```powershell
# Testes unitários (Node 24+)
npm run test

# Verificação de tipos (lint/typecheck)
npm run lint

# Build de produção do frontend
npm --prefix web run build
```
- **Publicação do Frontend**: `git push origin main` dispara deploy automático na Vercel (`vercel.json`).
- **Publicação do Backend GAS (quando houver alteração em `backend-clasp/`)**: `npx clasp push` e `npx clasp deploy -i AKfycbwhvdZVG6PtPi1G-F7bWWn2z8bzoHgdZIfpQiBx-dk0NwN8EkCwwxcNMN4x_qSrWQxO7Q -d "..."` (atualizando o mesmo deployment de produção sem mudar a URL do Web App).

## Regra permanente de encerramento de tarefa
Ao terminar **qualquer** tarefa neste repositório:
1. Atualizar `CONTEXTO.md` com data, o que foi feito, decisões, pendências e próximo passo;
2. Rodar `npm run test`, `npm run lint` e `npm --prefix web run build`;
3. Commitar todas as alterações permitidas (sem dados reais de alunos) e fazer `git push`.
