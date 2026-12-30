# CONTEXTO.md — Diário Vivo (SistemaBolsaFamilia-Cotia)

## Estado atual (2026-12-30)
- **Branch**: `main` (sincronizada com `origin/main`).
- **Extrator PDF SED (`web/src/services/sedExtractor.ts`)**: unificado byte-a-byte com o projeto `gestaoescolarjardimpanorama`, corrigindo perda de primeiro nome, poluição de cabeçalho de 2 linhas no aluno #1 e corrupção de deficiência/data de movimentação em datas fragmentadas.
- **Testes unitários (`web/src/services/sedExtractor.test.ts`)**: 8/8 passando, `tsc --noEmit` limpo e `vite build` verde.
- **Validação com PDF oficial SED (16 turmas / 402 alunos, somente local)**: 402/402 alunos extraídos, 1.659/1.659 palavras conferidas contra oráculo independente (0 divergências, 0 nomes incompletos, 0 alunos sem RA, 0 logs de descarte), simulação de reimportação limpa 16/16 salas `OK_SEM_ALTERACAO` e simulação de 20 nomes sem primeiro nome 20/20 detectados como `DIVERGENCIA_DADOS` preservando RM/IM/Observações.

## Histórico de entregas

### 2026-12-30 — Unificação do extrator SED e correção de perda de primeiro nome / cabeçalho 2 linhas
- **O que foi feito**:
  - Auditoria completa comparando `web/src/services/sedExtractor.ts` entre `SistemaBolsaFamilia-Cotia` e `gestaoescolarjardimpanorama`, além de validação com o PDF real da SED (local, fora do Git).
  - Corrigida absorção de cabeçalhos de 2 linhas da tabela SED (`headerY` passa a usar o limite inferior do bloco de cabeçalho, eliminando o bug que anexava `"RA RA "` ao aluno #1 de todas as 16 turmas).
  - Adicionada detecção de datas fragmentadas pelo `pdf.js` (`"04/"` + `"01/"` + `"2021"`), corrigindo a calibração de `xNascMin`/`xMovMin`/`xDefMin` e eliminando truncamento de deficiência larga (`AUTISTA INFANTIL`) sobre `dataMovimentacao`.
  - Implementada expansão de itens fundidos (`Série+Nº+Nome`, `Nº+Nome` com ou sem Série, `Série+Nº`), classificação de colunas por intervalo `[x, right]`, heurística segura de continuação em 2ª passagem (com preservação de ordem visual em `PREPEND`) e flag de depuração `DEBUG_SED_EXTRACTION`.
  - Ajustada a ordem de pareamento da Lista Piloto para `(1) RA equivalente -> (2) Nº igual + sufixo/variação leve sem conflito de RA/nascimento -> (3) Nome completo exato`, garantindo que nome incompleto ou divergente gere `DIVERGENCIA_DADOS` visível e selecionada preservando `RM`, `IM` e `Observações`.
  - Atualizada a interface de revisão (`web/src/components/ListaPilotoSedView.tsx`) para exibir explicitamente `Planilha → SED` em divergências de nome/Nº e renderizar `descricaoMudanca` no desktop e no mobile.
  - Criada suíte de 8 testes unitários sintéticos (`web/src/services/sedExtractor.test.ts`), idêntica nos dois repositórios, e scripts `test` e `lint` em `package.json` e `web/package.json`.
  - Criados `AGENTS.md` e `CONTEXTO.md`.
- **Decisões**:
  - Manter `web/src/services/sedExtractor.ts` e `web/src/services/sedExtractor.test.ts` 100% idênticos entre `SistemaBolsaFamilia-Cotia` e `gestaoescolarjardimpanorama` (inclusive exportando `separarNomeERaEmbutido`, `removerRaEmbutidoDoNome` e helpers de `IndiceRmAnoAnterior`).
  - Usar `node:test` nativo do Node 24+ (sem adicionar dependências extras) e `tsc --noEmit` como `lint`.
  - Não alterar regras de movimentação, situação, datas ou `BACK_ListaPiloto.js` além do necessário para o sintoma; pontos extras da auditoria ficaram documentados abaixo como pendências para decisão.

## Pendências / Pontos de auditoria para decisão
1. **Divergência de data de movimentação já preenchida** (Média): hoje `analisarDiferencasTurmaPiloto` só sugere atualização quando a data de movimentação está ausente na planilha; se o aluno já tem data e o SED mudar a data, não gera divergência.
2. **Divergência de data de nascimento já preenchida** (Média): se o RA coincidir mas a data de nascimento digitada na planilha divergir do SED, hoje não gera alerta.
3. **Normalização de siglas secundárias da SED** (Média): siglas como `NC` vs `NCOM`, `DESI` vs `CEDE`, `OBITO` vs `OBIT` ainda não têm equivalência canônica em `normalizarSituacaoEscolar`.
4. **Código canônico de turmas `AEE MANHA` / `AEE TARDE`** (Baixa): sem letra única (`A..Z`), o match cai no fallback por sobreposição de alunos (>35%) se o PDF trouxer `"ANUAL"` no sufixo.
5. **Visualização "Ver Todos os Alunos" (`turmaExpandidaCompleta`)** (Baixa): busca por `p.nr === alSed.nr`, podendo marcar incorretamente `"NÃO CONSTAVA"` quando o aluno mudou de número de chamada (apesar do pareamento principal estar correto).
6. **Backend `BACK_ListaPiloto.js` (local/clasp)**: em `mesclarRegistrosDuplicadosPiloto_`, priorizar automaticamente o nome mais completo quando uma duplicata estiver sem primeiro nome; e expandir `extrairRaBaseLimpoPiloto_` para aceitar separadores `–`, `/` ou espaço.

## Próximo passo
- Validar na revisão humana em produção (Listas Piloto 2027) a correção dos alunos que tiveram primeiro nome cortado anteriormente e decidir quais itens das pendências acima devem entrar na próxima entrega.
