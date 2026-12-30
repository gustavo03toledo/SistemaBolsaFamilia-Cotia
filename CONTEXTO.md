# CONTEXTO.md — Diário Vivo (SistemaBolsaFamilia-Cotia)

## Estado atual (2026-12-30)
- **Branch**: `main` (sincronizada com `origin/main`).
- **Extrator PDF SED (`web/src/services/sedExtractor.ts`) e testes (`web/src/services/sedExtractor.test.ts`)**: unificados byte-a-byte com o projeto `gestaoescolarjardimpanorama` (SHA-256 idênticos).
- **Backend GAS (`backend-clasp/BACK_ListaPiloto.js`, local fora do Git)**: igualado byte-a-byte com `apps-script/BACK_ListaPiloto.js` no projeto `gestaoescolarjardimpanorama`.
- **Testes unitários (`web/src/services/sedExtractor.test.ts`)**: 16/16 passando (incluindo testes de MS opcional em lote/individual, datas divergentes, siglas canônicas, AEE, cruzamento por identidade e paridade do `BACK_ListaPiloto.js`), `tsc --noEmit` limpo e `vite build` verde.
- **Validação com PDF oficial SED (16 turmas / 402 alunos, somente local)**: 402/402 alunos extraídos sem nomes incompletos ou sem RA (0 logs de descarte), reimportação limpa 16/16 salas `OK_SEM_ALTERACAO`, simulação de 20 nomes sem primeiro nome 20/20 detectados como `DIVERGENCIA_DADOS` sem duplicar, e MS opcional validada (0 `MS:` automáticos; 0 `MS:` sem suplementar; 402/402 com `MS:` quando escolhida).

## Histórico de entregas

### 2026-12-30 (Rodada 2) — Matrícula Suplementar opcional e resolução das pendências da auditoria
- **O que foi feito**:
  - **Matrícula Suplementar (MS) opcional**: removida a inserção automática de `MS: DD/MM` e data de chegada em alunos novos. Adicionado modal único de confirmação ao aplicar **todos de uma sala**, **todas as salas pendentes** ou **um aluno específico** (novo botão `"Aplicar"` por linha no desktop e no mobile), oferecendo `"Aplicar somente as correções"` ou `"Aplicar com matrícula suplementar"` (com data pré-preenchida com hoje e editável). No lote `"aplicar todos"`, a escolha vale para o lote inteiro sem perguntar aluno por aluno e aplica MS somente aos novos alunos ativos, sem sobrescrever `Data Mov.` / `MS:` de alunos já existentes. `RM`, `IM` e `Observações` são sempre preservados via `prepararMudancasParaGravacaoPiloto`.
  - **Data de movimentação divergente**: para alunos movimentados, se a planilha já tiver data e o SED trouxer outra, gera `DIVERGENCIA_DADOS` visível e selecionada propondo a data do SED (sem gerar falso positivo para data de MS de aluno ativo).
  - **Data de nascimento divergente**: quando o RA coincide mas a data de nascimento difere do SED, mantém o pareamento sem duplicar e gera `DIVERGENCIA_DADOS` visível e selecionada exibindo `Planilha → SED` na tela.
  - **Mapeamento canônico único de siglas de situação**: consolidado `MAPA_SITUACOES_CANONICAS` cobrindo `NC`/`NCOM`/`NCON`, `DESI`/`CEDE`, `OBITO`/`OBIT`, `TR`/`TRAN`, `BXTR`, `REMA`, `ABAN`, `CONC`, `PROM`, `RETI` e `RECL`, idêntico no frontend e no Apps Script.
  - **Códigos canônicos estáveis para `AEE MANHA` / `AEE TARDE`**: `extrairCodigoCanonicoTurma` e `extrairCodigoCanonicoTurmaPiloto_` geram `AEE_MANHA`, `AEE_TARDE`, `AEE_INTEGRAL`, `AEE_NOITE` e `AEE_<letra>` mesmo sem letra única e com `"ANUAL"` ou `"À TARDE"`, pareando sem depender do fallback por sobreposição.
  - **Tabela `"Ver Todos os Alunos"` por identidade**: exportada `mapearPareamentoTurmaPiloto` e aplicada na visão expandida (desktop e mobile) para cruzar por RA/pareamento em vez de `p.nr === alSed.nr`, exibindo `(Piloto: N° X)` quando o aluno apenas trocou de número.
  - **Paridade de `BACK_ListaPiloto.js`**: igualados `backend-clasp/BACK_ListaPiloto.js` (Geral) e `apps-script/BACK_ListaPiloto.js` (Panorama) byte-a-byte, incluindo sanitização de `\r\n\t` na leitura/escrita/reorganização, variações do título da coluna RA, strip defensivo de RA embutido na escrita, `extrairRaBaseLimpoPiloto_` com `-`/`–`/`/`/espaço e qualquer UF, siglas canônicas, AEE estável e `mesclarRegistrosDuplicadosPiloto_` priorizando o nome mais completo quando uma duplicata estiver cortada.
  - **Testes unitários**: ampliada `web/src/services/sedExtractor.test.ts` de 8 para 16 testes (idênticos nos dois repositórios).
- **Decisões**:
  - Em lotes `"aplicar todos"` com matrícula suplementar selecionada, `prepararMudancasParaGravacaoPiloto` aplica `MS: DD/MM` apenas aos `NOVO_ALUNO` ativos (`aplicarEmExistentesAtivos: false`), evitando sobrescrever `Data Mov.` ou `MS:` pré-existentes de alunos que só tiveram correção de nome/Nº/RA; na aplicação de um aluno específico (`aplicarEmExistentesAtivos: true`), aplica também se o operador explicitamente selecionar MS para aquele aluno ativo.
  - `backend-clasp/BACK_ListaPiloto.js` permanece fora do Git neste repositório conforme `.gitignore`, porém testado automaticamente pelo teste #16 quando presente localmente.

### 2026-12-30 (Rodada 1) — Unificação do extrator SED e correção de perda de primeiro nome / cabeçalho 2 linhas
- **O que foi feito**:
  - Unificado `web/src/services/sedExtractor.ts` entre os dois repositórios, corrigindo absorção de cabeçalho de 2 linhas, datas fragmentadas, itens fundidos (`Nº+Nome` e `Série+Nº+Nome`), classificação por intervalo `[x, right]`, continuações seguras em 2ª passagem e flag `DEBUG_SED_EXTRACTION`.
  - Ajustada a ordem de pareamento (`RA -> Nº+sufixo/variação -> Nome completo exato`), exibição de `Planilha → SED` na revisão, suíte inicial de 8 testes unitários, `AGENTS.md` e `CONTEXTO.md`.

## Pendências
1. **Publicar o backend Apps Script via `clasp`**: como `backend-clasp/BACK_ListaPiloto.js` foi atualizado localmente (fora do Git), rodar `npm run clasp:push` e `npm run clasp:deploy` para publicar as melhorias do backend no Google Apps Script em produção.
2. **Validação humana em produção (Listas Piloto 2027)**: conferir a tela de revisão com o modal de Matrícula Suplementar opcional tanto no fluxo de sala inteira quanto no botão `"Aplicar"` por aluno.

## Próximo passo
- Executar `npm run clasp:push` e `npm run clasp:deploy` para atualizar o Web App do Google Apps Script com o novo `BACK_ListaPiloto.js` e validar na prática a conferência das Listas Piloto 2027.
